import { isAdminAuthenticated, sendJson } from '../_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { ok: false, error: 'Method tidak diizinkan.' });
  }
  return sendJson(res, 200, { authenticated: isAdminAuthenticated(req) });
}
