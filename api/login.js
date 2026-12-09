import { timingSafeEqual } from 'node:crypto';
import { createSessionToken, setSessionCookie } from '../lib/auth.js';

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const username = process.env.DASHBOARD_USERNAME || '';
  const password = process.env.DASHBOARD_PASSWORD || '';
  const authSecret = process.env.AUTH_SECRET || '';

  if (!username || !password || authSecret.length < 32) {
    return res.status(503).json({
      error: 'Login is not configured. Set DASHBOARD_USERNAME, DASHBOARD_PASSWORD and a 32+ character AUTH_SECRET in Vercel.'
    });
  }

  const submittedUsername = typeof req.body?.username === 'string' ? req.body.username : '';
  const submittedPassword = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!safeEqual(submittedUsername, username) || !safeEqual(submittedPassword, password)) {
    return res.status(401).json({ error: 'Incorrect username or password.' });
  }

  const token = createSessionToken(username);
  setSessionCookie(res, token);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ authenticated: true });
}
