import { readJsonBody, requireAdmin, sendJson } from '../_lib/auth.js';
import { getSiteConfig, saveSiteConfig } from '../_lib/db.js';

const ALLOWED_KEYS = [
  'name',
  'tag',
  'logo',
  'status',
  'ip',
  'ver',
  'slot',
  'wa',
  'discord',
  'ann',
  'rulesText'
];

export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;

  if (req.method === 'GET') {
    try {
      const config = await getSiteConfig();
      return sendJson(res, 200, { ok: true, config: config || null });
    } catch (err) {
      console.error('Admin get config error:', err);
      return sendJson(res, 500, { ok: false, error: 'Gagal memuat konfigurasi.' });
    }
  }

  if (req.method === 'PUT') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { ok: false, error: 'Format JSON tidak valid.' });
    }
    const clean = {};
    for (const k of ALLOWED_KEYS) {
      if (body[k] !== undefined) clean[k] = body[k];
    }
    try {
      const saved = await saveSiteConfig(clean);
      return sendJson(res, 200, { ok: true, config: saved });
    } catch (err) {
      console.error('Admin save config error:', err);
      return sendJson(res, 500, { ok: false, error: 'Gagal menyimpan konfigurasi ke database.' });
    }
  }

  res.setHeader('Allow', 'GET, PUT');
  return sendJson(res, 405, { ok: false, error: 'Method tidak diizinkan.' });
}
