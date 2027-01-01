import crypto from 'node:crypto';
import { readJsonBody, sendJson } from './_lib/auth.js';
import {
  getAutoAccSetting,
  hasDuplicateRegistration,
  claimNewRegistrationDiscordNotification,
  insertRegistration,
  markWhitelistPending,
  recordDiscordNotificationResult,
  recordWhitelistResult,
  updateRegistrationStatus
} from './_lib/db.js';
import { sendDiscordDecisionNotification, sendDiscordNewRegistrationNotification } from './_lib/discord.js';
import { resolveWhitelistConfig, runWhitelistAdd } from './_lib/whitelist.js';

const REQUIRED_FIELDS = [
  'nama_rp',
  'nama_mc',
  'username_discord',
  'umur',
  'kontak',
  'arti_rp',
  'arti_ic',
  'arti_ooc',
  'alasan',
  'jadwal',
  'siap_ban',
  'gk_gila_war'
];

function generateCode() {
  return 'IH-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}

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

  const clean = {};
  for (const field of REQUIRED_FIELDS) {
    const val = String(body[field] ?? '').trim();
    if (!val) {
      return sendJson(res, 400, { ok: false, error: 'Lengkapi semua kolom bertanda *.' });
    }
    clean[field] = val;
  }

  if (clean.nama_rp.length > 80) {
    return sendJson(res, 400, { ok: false, error: 'NAMA RP terlalu panjang.' });
  }
  if (clean.username_discord.length > 64) {
    return sendJson(res, 400, { ok: false, error: 'USERNAME DISCORD terlalu panjang.' });
  }
  if (clean.kontak.length > 100) {
    return sendJson(res, 400, { ok: false, error: 'KONTAK WHATSAPP terlalu panjang.' });
  }
  if (!/^[A-Za-z0-9_]{3,16}$/.test(clean.nama_mc)) {
    return sendJson(res, 400, {
      ok: false,
      error: 'USERNAME MINECRAFT harus 3–16 karakter (huruf, angka, atau underscore).'
    });
  }

  const umur = Number.parseInt(clean.umur, 10);
  if (!Number.isInteger(umur) || umur < 13 || umur > 99) {
    return sendJson(res, 400, { ok: false, error: 'Umur harus antara 13 sampai 99 tahun.' });
  }
  clean.umur = umur;

  if (clean.siap_ban === 'Tidak setuju') {
    return sendJson(res, 400, {
      ok: false,
      error: 'Pendaftaran hanya bisa dilanjutkan kalau kamu siap menerima sanksi sesuai rules.'
    });
  }
  if (clean.gk_gila_war === 'Tidak setuju') {
    return sendJson(res, 400, {
      ok: false,
      error: 'Kamu harus bersedia mengikuti alur roleplay dan aturan konflik server.'
    });
  }
  if (!body.setuju_rules) {
    return sendJson(res, 400, { ok: false, error: 'Centang pernyataan sudah membaca rules.' });
  }

  try {
    const kode = generateCode();
    const created = await insertRegistration({ ...clean, kode });
    let finalStatus = created.status || 'Baru';

    // AUTO ACC processing (backend-only, controlled strictly by DB setting)
    try {
      const autoAcc = await getAutoAccSetting();
      if (autoAcc.enabled) {
        const isDuplicate = await hasDuplicateRegistration({
          nama_mc: clean.nama_mc,
          kontak: clean.kontak,
          excludeId: created.id
        });
        const rulesAgreed =
          clean.siap_ban === 'Setuju, saya bersedia' &&
          clean.gk_gila_war === 'Setuju, saya bersedia' &&
          Boolean(body.setuju_rules);

        if (!isDuplicate && rulesAgreed) {
          await updateRegistrationStatus(created.id, 'Diterima', '', 'auto');
          finalStatus = 'Diterima';

          // Discord notification (failure never rolls back acceptance)
          try {
            const dcRes = await sendDiscordDecisionNotification({
              kode: created.kode,
              nama_mc: clean.nama_mc,
              status: 'Diterima',
              decision_note: ''
            });
            if (!dcRes.skipped) {
              await recordDiscordNotificationResult(created.id, {
                sent: dcRes.sent,
                status: 'Diterima',
                error: dcRes.error
              });
            }
          } catch {}

          // Auto Whitelist (failure never rolls back acceptance; no secrets exposed)
          try {
            const wlCfg = resolveWhitelistConfig();
            await markWhitelistPending(created.id, {
              method: wlCfg.method,
              username: clean.nama_mc
            });
            const wlRes = await runWhitelistAdd(clean.nama_mc);
            await recordWhitelistResult(created.id, {
              status: wlRes.status,
              method: wlRes.method,
              username: wlRes.username,
              error: wlRes.error
            });
          } catch {
            await recordWhitelistResult(created.id, {
              status: 'failed',
              method: null,
              username: clean.nama_mc,
              error: 'Gagal menjalankan proses auto-whitelist.'
            }).catch(() => {});
          }
        }
      }
    } catch (autoErr) {
      console.error('AUTO ACC evaluation error:', autoErr?.message || 'unknown');
    }

    // Kirim notifikasi Discord pendaftaran baru (sekali per pendaftaran, aman jika gagal)
    try {
      const claimed = await claimNewRegistrationDiscordNotification(created.id);
      if (claimed) {
        const regDcRes = await sendDiscordNewRegistrationNotification({
          kode: created.kode,
          nama_rp: clean.nama_rp,
          nama_mc: clean.nama_mc,
          username_discord: clean.username_discord,
          umur: clean.umur,
          kontak: clean.kontak,
          arti_rp: clean.arti_rp,
          arti_ic: clean.arti_ic,
          arti_ooc: clean.arti_ooc,
          status: finalStatus,
          created_at: created.created_at
        });
        if (!regDcRes.skipped && !regDcRes.sent) {
          console.error('Discord new registration webhook failed:', regDcRes.error || 'unknown');
        }
      }
    } catch (dcErr) {
      console.error('Discord new registration webhook error:', dcErr?.message || 'unknown');
    }

    return sendJson(res, 201, {
      ok: true,
      id: String(created.id),
      kode: created.kode,
      status: finalStatus,
      created_at: created.created_at
    });
  } catch (err) {
    console.error('Register error:', err);
    return sendJson(res, 500, {
      ok: false,
      error: 'Terjadi kesalahan saat menyimpan pendaftaran ke database.'
    });
  }
}
