import { clearSessionCookie, sendJson } from '../_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { ok: false, error: 'Method tidak diizinkan.' });
  }
  clearSessionCookie(req, res);
  return sendJson(res, 200, { ok: true });
}
