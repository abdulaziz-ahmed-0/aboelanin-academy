const env = require('../config/env');
const brand = require('../config/brand');

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

/** True when the API key and a sender address are both set. */
function isConfigured() {
  return Boolean(env.brevo.apiKey && env.brevo.senderEmail);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** The reset email: right-to-left Arabic HTML plus a plain-text fallback. */
function resetEmail({ name, link, minutes }) {
  const safeName = escapeHtml(name || '');
  const safeLink = escapeHtml(link);
  const subject = `إعادة تعيين كلمة السر - ${brand.name}`;

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background:#0f1220;font-family:'Segoe UI',Tahoma,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0f1220;padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#171b2e;border:1px solid #262c47;border-radius:18px;padding:28px;">
            <tr>
              <td style="text-align:right;">
                <img
                  src="${escapeHtml(env.appUrl)}/email-logo.png"
                  alt="${escapeHtml(brand.name)}"
                  width="64"
                  height="64"
                  style="display:block;width:64px;height:64px;border:0;border-radius:18px;margin:0 0 12px auto;color:#9aa3c7;font-size:12px;line-height:1.4;"
                />
                <div style="font-size:20px;font-weight:700;color:#f4f6ff;">${escapeHtml(brand.name)}</div>
                <div style="font-size:13px;color:#9aa3c7;margin-top:2px;">${escapeHtml(brand.subtitle)}</div>
              </td>
            </tr>
            <tr>
              <td style="text-align:right;padding-top:22px;">
                <p style="margin:0 0 10px;font-size:16px;color:#e8ecff;">أهلاً ${safeName || 'بيك'}،</p>
                <p style="margin:0 0 18px;font-size:15px;line-height:1.9;color:#c3caea;">
                  وصلنا طلب إنك تغيّر كلمة السر بتاعتك. دوس على الزرار اللي تحت واختار كلمة سر جديدة.
                </p>
                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto;">
                  <tr>
                    <td style="border-radius:12px;background:#4f7cff;">
                      <a href="${safeLink}" style="display:inline-block;padding:14px 30px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px;">
                        اختار كلمة سر جديدة
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="margin:18px 0 0;font-size:13px;line-height:1.9;color:#9aa3c7;">
                  اللينك ده شغال لمدة <strong dir="ltr" style="color:#e8ecff;">${minutes}</strong> دقيقة وبعدها بيوقف،
                  وبيشتغل مرة واحدة بس.
                </p>
                <p style="margin:12px 0 0;font-size:13px;line-height:1.9;color:#9aa3c7;">
                  لو مش انت اللي طلبت التغيير، متعملش حاجة والرسالة دي تتجاهلها. كلمة السر بتاعتك زي ما هي.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding-top:22px;border-top:1px solid #262c47;text-align:right;">
                <p style="margin:14px 0 0;font-size:12px;line-height:1.8;color:#7d86a8;">
                  لو الزرار مش شغال، انسخ اللينك ده في المتصفح:<br />
                  <span dir="ltr" style="color:#9fb4ff;word-break:break-all;">${safeLink}</span>
                </p>
                <p style="margin:12px 0 0;font-size:12px;color:#7d86a8;">
                  ${escapeHtml(brand.teacher)} - ${escapeHtml(brand.name)}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `أهلاً ${name || 'بيك'}،`,
    '',
    'وصلنا طلب إنك تغيّر كلمة السر بتاعتك على ' + brand.name + '.',
    'افتح اللينك ده واختار كلمة سر جديدة:',
    link,
    '',
    `اللينك شغال لمدة ${minutes} دقيقة وبعدها بيوقف، وبيشتغل مرة واحدة بس.`,
    'لو مش انت اللي طلبت التغيير، متعملش حاجة وتجاهل الرسالة دي.',
    '',
    `${brand.teacher} - ${brand.name}`,
  ].join('\n');

  return { subject, html, text };
}

/**
 * Sends one email through Brevo's transactional API.
 * Returns { ok: true } or { ok: false, reason } - never throws, so a mail outage
 * can't turn a password reset into a 500.
 */
async function send({ to, subject, html, text }) {
  if (!isConfigured()) return { ok: false, reason: 'not-configured' };

  try {
    const response = await fetch(BREVO_ENDPOINT, {
      method: 'POST',
      headers: {
        'api-key': env.brevo.apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { email: env.brevo.senderEmail, name: env.brevo.senderName },
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      // never log the message body or the key
      console.error(`[mail] brevo rejected the send (${response.status}): ${detail.slice(0, 300)}`);
      return { ok: false, reason: `http-${response.status}` };
    }
    return { ok: true };
  } catch (err) {
    console.error(`[mail] brevo request failed: ${err.name}: ${err.message}`);
    return { ok: false, reason: 'network' };
  }
}

module.exports = { isConfigured, send, resetEmail, escapeHtml };
