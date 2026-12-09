import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE_NAME = 'circulink_session';
const SESSION_SECONDS = 60 * 60 * 12;

function secret() {
  return process.env.AUTH_SECRET || '';
}

function signature(value) {
  return createHmac('sha256', secret()).update(value).digest('base64url');
}

export function createSessionToken(username) {
  const payload = Buffer.from(JSON.stringify({
    sub: username,
    exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS
  })).toString('base64url');
  return `${payload}.${signature(payload)}`;
}

export function requireAuth(req) {
  if (!secret()) return false;
  const cookieHeader = req.headers.cookie || '';
  const cookie = cookieHeader.split(';').map(v => v.trim())
    .find(v => v.startsWith(COOKIE_NAME + '='));
  if (!cookie) return false;

  const token = decodeURIComponent(cookie.slice(COOKIE_NAME.length + 1));
  const [payload, suppliedSignature] = token.split('.');
  if (!payload || !suppliedSignature) return false;

  const expected = signature(payload);
  const a = Buffer.from(suppliedSignature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof data.sub === 'string' &&
      data.sub === process.env.DASHBOARD_USERNAME &&
      Number(data.exp) > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export function setSessionCookie(res, token) {
  res.setHeader('Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_SECONDS}`);
}

export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie',
    `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`);
}

export function sessionSeconds() {
  return SESSION_SECONDS;
}
