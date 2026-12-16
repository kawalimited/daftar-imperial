import { readJsonBody, requireAdmin, sendJson } from '../_lib/auth.js';
import {
  deleteRegistration,
  getRegistrationById,
  listRegistrations,
  recordDiscordNotificationResult,
  updateRegistrationStatus
} from '../_lib/db.js';
import { sendDiscordDecisionNotification } from '../_lib/discord.js';

const VALID_STATUSES = new Set(['Baru', 'Diterima', 'Ditolak']);

export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;

  if (req.method === 'GET') {
    try {
      const url = new URL(req.url, 'http://localhost');
      const status = url.searchParams.get('status') || 'Semua';
      const q = (url.searchParams.get('q') || '').trim();
      const submissions = await listRegistrations({ status, q });
      return sendJson(res, 200, { ok: true, submissions });
    } catch (err) {
      console.error('List submissions error:', err);
      return sendJson(res, 500, { ok: false, error: 'Gagal memuat data pendaftaran.' });
    }
  }

  if (req.method === 'PATCH') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { ok: false, error: 'Format JSON tidak valid.' });
    }
    const id = String(body.id ?? '').trim();
    const status = String(body.status ?? '').trim();
    const decisionNote = typeof body.decision_note === 'string' ? body.decision_note : undefined;
    const retryDiscord = Boolean(body.retry_discord);

    if (!id || !VALID_STATUSES.has(status)) {
      return sendJson(res, 400, { ok: false, error: 'ID atau status tidak valid.' });
    }

    try {
      const existing = await getRegistrationById(id);
      if (!existing) {
        return sendJson(res, 404, { ok: false, error: 'Pendaftaran tidak ditemukan.' });
      }

      let updated = await updateRegistrationStatus(id, status, decisionNote);
      let discord = { skipped: true, sent: false };

      const isDecision = status === 'Diterima' || status === 'Ditolak';
      const alreadyNotifiedSameStatus = existing.last_notified_status === status;

      if (isDecision && (!alreadyNotifiedSameStatus || retryDiscord)) {
        const result = await sendDiscordDecisionNotification({
          kode: updated.kode,
          nama_mc: updated.nama_mc,
          status: updated.status,
          decision_note: updated.decision_note
        });
        discord = result;
        if (!result.skipped) {
          updated = await recordDiscordNotificationResult(id, {
            sent: result.sent,
            status: updated.status,
            error: result.error
          });
        }
      }

      return sendJson(res, 200, { ok: true, submission: updated, discord });
    } catch (err) {
      console.error('Update status error:', err);
      return sendJson(res, 500, { ok: false, error: 'Gagal memperbarui status pendaftaran.' });
    }
  }

  if (req.method === 'DELETE') {
    let body = {};
    try {
      body = await readJsonBody(req);
    } catch {
      body = {};
    }
    const url = new URL(req.url, 'http://localhost');
    const id = String(body.id ?? url.searchParams.get('id') ?? '').trim();
    if (!id) {
      return sendJson(res, 400, { ok: false, error: 'ID pendaftaran wajib diisi.' });
    }
    try {
      const deleted = await deleteRegistration(id);
      if (!deleted) {
        return sendJson(res, 404, { ok: false, error: 'Pendaftaran tidak ditemukan.' });
      }
      return sendJson(res, 200, { ok: true });
    } catch (err) {
      console.error('Delete submission error:', err);
      return sendJson(res, 500, { ok: false, error: 'Gagal menghapus pendaftaran.' });
    }
  }

  res.setHeader('Allow', 'GET, PATCH, DELETE');
  return sendJson(res, 405, { ok: false, error: 'Method tidak diizinkan.' });
}
