import { sendJson } from './_lib/auth.js';
import { getSiteConfig } from './_lib/db.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { ok: false, error: 'Method tidak diizinkan.' });
  }

  try {
    const config = await getSiteConfig();
    return sendJson(res, 200, { ok: true, config: config || null });
  } catch (err) {
    console.error('Get config error:', err);
    return sendJson(res, 500, { ok: false, error: 'Gagal memuat konfigurasi server.' });
  }
}
