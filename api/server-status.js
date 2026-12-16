import { sendJson } from './_lib/auth.js';
import { getSiteConfig } from './_lib/db.js';
import { getMinecraftServerStatus, resolveServerTarget } from './_lib/minecraft.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { ok: false, error: 'Method tidak diizinkan.' });
  }

  let defaultIp = 'basic.raehost.com:19209';
  try {
    const cfg = await getSiteConfig();
    if (cfg && cfg.ip) defaultIp = cfg.ip;
  } catch {
    // Tetap gunakan defaultIp jika database belum tersedia
  }

  const { host, port } = resolveServerTarget(defaultIp);
  const url = new URL(req.url, 'http://localhost');
  const forceRefresh = url.searchParams.get('refresh') === '1';

  const result = await getMinecraftServerStatus({ host, port, forceRefresh });
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=20');
  res.end(JSON.stringify(result));
}
