import { sendJson } from './_lib/auth.js';
import { getRegistrationStatusByCode } from './_lib/db.js';

const CODE_REGEX = /^(IH|KH)-[A-F0-9]{6}$/;

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { ok: false, error: 'Method tidak diizinkan.' });
  }

  const url = new URL(req.url, 'http://localhost');
  const kode = String(url.searchParams.get('kode') || '').trim().toUpperCase();

  if (!kode) {
    return sendJson(res, 400, { ok: false, error: 'Masukkan kode pendaftaran terlebih dahulu.' });
  }
  if (!CODE_REGEX.test(kode)) {
    return sendJson(res, 400, {
      ok: false,
      error: 'Format kode tidak valid. Gunakan format seperti IH-A1B2C3.'
    });
  }

  try {
    const registration = await getRegistrationStatusByCode(kode);
    if (!registration) {
      return sendJson(res, 404, {
        ok: false,
        error: 'Kode pendaftaran tidak ditemukan. Periksa kembali kode yang kamu masukkan.'
      });
    }
    return sendJson(res, 200, { ok: true, registration });
  } catch (err) {
    console.error('Status lookup error:', err);
    return sendJson(res, 500, {
      ok: false,
      error: 'Gagal memeriksa status pendaftaran. Coba lagi beberapa saat lagi.'
    });
  }
}
