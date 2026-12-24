import { readJsonBody, requireAdmin, sendJson } from '../_lib/auth.js';
import {
  checkServerConnectionStatus,
  sendServerConsoleCommand,
  validateConsoleCommand
} from '../_lib/whitelist.js';

const RATE_WINDOW_MS = 30_000;
const RATE_MAX_REQUESTS = 20;
const RATE_MIN_INTERVAL_MS = 600;
const requestLog = new Map();

function checkRateLimit(req) {
  const ip =
    String(req.headers['x-forwarded-for'] || '')
      .split(',')[0]
      .trim() ||
    req.socket?.remoteAddress ||
    'admin';
  const now = Date.now();
  const prev = (requestLog.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);

  if (prev.length > 0 && now - prev[prev.length - 1] < RATE_MIN_INTERVAL_MS) {
    return { ok: false, error: 'Terlalu cepat. Tunggu sebentar sebelum mengirim command berikutnya.' };
  }
  if (prev.length >= RATE_MAX_REQUESTS) {
    return { ok: false, error: 'Batas pengiriman command tercapai. Coba lagi beberapa detik lagi.' };
  }

  prev.push(now);
  requestLog.set(ip, prev);
  return { ok: true };
}

export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;

  if (req.method === 'GET') {
    const status = await checkServerConnectionStatus();
    return sendJson(res, 200, {
      ok: true,
      connected: Boolean(status.connected),
      configured: Boolean(status.configured),
      method: status.method || null,
      message: status.message || null
    });
  }

  if (req.method === 'POST') {
    const limit = checkRateLimit(req);
    if (!limit.ok) {
      return sendJson(res, 429, { ok: false, status: 'rate_limited', error: limit.error });
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { ok: false, status: 'invalid', error: 'Format JSON tidak valid.' });
    }

    const cmdCheck = validateConsoleCommand(body?.command);
    if (!cmdCheck.ok) {
      return sendJson(res, 400, { ok: false, status: 'invalid', error: cmdCheck.error });
    }

    const result = await sendServerConsoleCommand(cmdCheck.command);

    // Log pengiriman secara aman di server (tanpa kredensial dan tanpa output server)
    console.info(
      `[CONSOLE] method=${result.method || 'none'} status=${result.status} len=${cmdCheck.command.length}`
    );

    if (!result.ok) {
      const httpStatus = !result.configured ? 400 : 502;
      return sendJson(res, httpStatus, {
        ok: false,
        status: result.status,
        method: result.method || null,
        error: result.error
      });
    }

    return sendJson(res, 200, {
      ok: true,
      status: 'command_sent',
      method: result.method,
      message: 'Command berhasil dikirim.'
    });
  }

  res.setHeader('Allow', 'GET, POST');
  return sendJson(res, 405, { ok: false, error: 'Method tidak diizinkan.' });
}
