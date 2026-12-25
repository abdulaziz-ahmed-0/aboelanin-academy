/**
 * The API's base URL.
 *
 * `VITE_API_URL` is baked in when the bundle is built, which is how a deployed site knows
 * which API it belongs to. Left empty, requests go to `/api` on the site's own address,
 * which the Vite dev server proxies to the API on :4100.
 *
 * The trailing `/api` is optional, so both `https://aboelanin-api.vercel.app` and
 * `https://aboelanin-api.vercel.app/api` work.
 */
function resolveBase() {
  const configured = String(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (!configured) return '/api';
  return /\/api$/.test(configured) ? configured : `${configured}/api`;
}

const BASE = resolveBase();
const TOKEN_KEY = 'abn.token';

let token = typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) || '' : '';

export function setToken(value) {
  token = value || '';
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getToken() {
  return token;
}

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    throw new ApiError('مش قادرين نوصل للسيرفر، جرّب تاني', 0);
  }

  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = {};
    }
  }

  if (!response.ok) {
    throw new ApiError((data.error && data.error.message) || 'حصلت مشكلة', response.status, data.error && data.error.details);
  }

  return data;
}

/**
 * A request that must survive the page closing: `keepalive` lets the browser
 * finish it after the tab is gone, which is what an autosave on page hide needs.
 */
export function apiKeepalive(path, body) {
  try {
    return fetch(`${BASE}${path}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => null);
  } catch (err) {
    return Promise.resolve(null);
  }
}

/** The full URL of an API path, for things that don't go through `api()` (uploads, downloads). */
export function apiUrl(path) {
  return `${BASE}${path}`;
}

/** Download a protected file (the Excel template) with the admin's token attached. */
export async function downloadFile(path, filename) {
  const response = await fetch(`${BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new ApiError('مش قادرين ننزّل الملف، جرّب تاني', response.status);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
