import crypto from 'node:crypto';
import { readJsonBody, sendJson } from './_lib/auth.js';
import { insertRegistration } from './_lib/db.js';

const REQUIRED_FIELDS = [
  'nama_irl',
  'nama_mc',
  'versi',
  'umur',
  'kontak',
  'pengalaman',
  'voice',
  'arti_rp',
  'arti_ooc',
  'arti_ic',
  'situasi_kalah',
  'situasi_info',
  'karakter',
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

  if (clean.nama_irl.length > 80) {
    return sendJson(res, 400, { ok: false, error: 'Nama IRL terlalu panjang.' });
  }
  if (!/^[A-Za-z0-9_]{3,16}$/.test(clean.nama_mc)) {
    return sendJson(res, 400, {
      ok: false,
      error: 'Username Minecraft Java harus 3–16 karakter (huruf, angka, atau underscore).'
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
    return sendJson(res, 201, {
      ok: true,
      id: String(created.id),
      kode: created.kode,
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
