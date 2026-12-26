const env = require('../config/env');
const brand = require('../config/brand');

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

/**
 * Two ways to send, chosen from the environment at call time:
 *   1. SMTP (Gmail app password) — SMTP_HOST + SMTP_USER + SMTP_PASS
 *   2. Brevo's API — BREVO_API_KEY
 * SMTP wins when both are set, so the site keeps working while a provider is down
 * or an account is closed for sending.
 */
function smtpConfig() {
  const host = String(process.env.SMTP_HOST || '').trim();
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').trim();
  if (!host || !user || !pass) return null;
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = String(process.env.SMTP_SECURE || '').trim()
    ? String(process.env.SMTP_SECURE).toLowerCase() === 'true'
    : port === 465;
  return {
    host,
    port: Number.isFinite(port) ? port : 465,
    secure,
    user,
    pass,
    fromEmail: String(process.env.SMTP_FROM || user).trim(),
  };
}

function brevoConfig() {
  if (!env.brevo.apiKey || !env.brevo.senderEmail) return null;
  return { apiKey: env.brevo.apiKey, senderEmail: env.brevo.senderEmail, senderName: env.brevo.senderName };
}

/** 'smtp' | 'brevo' | null — what a send would use right now. */
function provider() {
  if (smtpConfig()) return 'smtp';
  if (brevoConfig()) return 'brevo';
  return null;
}

/** True when some provider is ready to send. */
function isConfigured() {
  return provider() !== null;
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
 * Sends one email through the configured provider.
 * Returns { ok: true, provider } or { ok: false, reason, provider } - never throws,
 * so a mail outage can't turn a password reset into a 500.
 */
async function send({ to, subject, html, text }) {
  const which = provider();
  if (!which) return { ok: false, reason: 'not-configured' };
  if (which === 'smtp') return sendViaSmtp({ to, subject, html, text });
  return sendViaBrevo({ to, subject, html, text });
}

// tests swap this for a fake transport: no SMTP connection, no real email
let transportFactory = null;
function setTransportFactory(factory) {
  transportFactory = factory;
}
function resetTransportFactory() {
  transportFactory = null;
}

async function sendViaSmtp({ to, subject, html, text }) {
  const config = smtpConfig();
  if (!config) return { ok: false, reason: 'not-configured' };
  try {
    const nodemailer = require('nodemailer');
    const transport = transportFactory
      ? transportFactory(config)
      : nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: { user: config.user, pass: config.pass },
        connectionTimeout: 12000,
        greetingTimeout: 12000,
        socketTimeout: 20000,
      });
    await transport.sendMail({
      from: `"${brand.name}" <${config.fromEmail}>`,
      replyTo: config.fromEmail,
      to,
      subject,
      text,
      html,
    });
    return { ok: true, provider: 'smtp' };
  } catch (err) {
    // never log the password or the message body
    console.error(`[mail] smtp send to ${to} failed: ${err && (err.code || err.name)}: ${String(err && err.message).slice(0, 200)}`);
    return { ok: false, reason: 'smtp-failed', provider: 'smtp' };
  }
}

async function sendViaBrevo({ to, subject, html, text }) {
  const config = brevoConfig();
  if (!config) return { ok: false, reason: 'not-configured' };
  try {
    const response = await fetch(BREVO_ENDPOINT, {
      method: 'POST',
      headers: {
        'api-key': config.apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { email: config.senderEmail, name: config.senderName },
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
      console.error(`[mail] brevo rejected the send to ${to} (${response.status}): ${detail.slice(0, 300)}`);
      return { ok: false, reason: `http-${response.status}`, provider: 'brevo' };
    }
    return { ok: true, provider: 'brevo' };
  } catch (err) {
    console.error(`[mail] brevo request to ${to} failed: ${err.name}: ${err.message}`);
    return { ok: false, reason: 'network', provider: 'brevo' };
  }
}

module.exports = { isConfigured, provider, send, resetEmail, escapeHtml, setTransportFactory, resetTransportFactory, smtpConfig };
