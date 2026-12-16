import {
  createSessionToken,
  readJsonBody,
  sendJson,
  setSessionCookie,
  verifyAdminPassword
} from '../_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { ok: false, error: 'Method tidak diizinkan.' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { ok: false, error: 'Format JSON tidak valid.' });
  }

  try {
    if (!verifyAdminPassword(body.password)) {
      return sendJson(res, 401, { ok: false, error: 'Password salah.' });
    }
    const token = createSessionToken();
    setSessionCookie(req, res, token);
    return sendJson(res, 200, { ok: true });
  } catch (err) {
    console.error('Admin login error:', err);
    return sendJson(res, 500, {
      ok: false,
      error: 'Konfigurasi autentikasi server belum lengkap (ADMIN_PASSWORD / AUTH_SECRET).'
    });
  }
}
