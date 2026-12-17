import { readJsonBody, requireAdmin, sendJson } from '../_lib/auth.js';
import { getAutoAccSetting, saveAutoAccSetting } from '../_lib/db.js';
import { resolveWhitelistConfig } from '../_lib/whitelist.js';

function buildPublicSafeStatus(setting) {
  const wlCfg = resolveWhitelistConfig();
  return {
    enabled: Boolean(setting?.enabled),
    updated_at: setting?.updated_at || null,
    whitelist_method: wlCfg.method || null,
    whitelist_configured: Boolean(wlCfg.ok),
    whitelist_error: wlCfg.ok ? null : wlCfg.error
  };
}

export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;

  if (req.method === 'GET') {
    try {
      const setting = await getAutoAccSetting();
      return sendJson(res, 200, { ok: true, ...buildPublicSafeStatus(setting) });
    } catch (err) {
      console.error('Get AUTO ACC error:', err);
      return sendJson(res, 500, { ok: false, error: 'Gagal memuat pengaturan AUTO ACC.' });
    }
  }

  if (req.method === 'PUT') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { ok: false, error: 'Format JSON tidak valid.' });
    }

    if (typeof body.enabled !== 'boolean') {
      return sendJson(res, 400, { ok: false, error: 'Nilai enabled harus berupa boolean (true/false).' });
    }

    try {
      const saved = await saveAutoAccSetting(body.enabled);
      return sendJson(res, 200, { ok: true, ...buildPublicSafeStatus(saved) });
    } catch (err) {
      console.error('Save AUTO ACC error:', err);
      return sendJson(res, 500, { ok: false, error: 'Gagal menyimpan pengaturan AUTO ACC.' });
    }
  }

  res.setHeader('Allow', 'GET, PUT');
  return sendJson(res, 405, { ok: false, error: 'Method tidak diizinkan.' });
}
