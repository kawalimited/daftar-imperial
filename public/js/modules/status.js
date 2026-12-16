import { $ } from '../utils.js';
import { checkRegistrationStatus } from '../services/api.js';

const CODE_REGEX = /^(IH|KH)-[A-F0-9]{6}$/;

const STATUS_META = {
  Baru: {
    label: 'BARU',
    color: 'var(--gold)',
    textColor: '#000',
    cls: 'is-pending',
    desc: 'Pendaftaran sudah masuk dan sedang menunggu pemeriksaan.'
  },
  Diterima: {
    label: 'DITERIMA',
    color: '#62d24b',
    textColor: '#000',
    cls: 'is-accepted',
    desc: 'Pendaftaran telah diterima oleh pengurus.'
  },
  Ditolak: {
    label: 'DITOLAK',
    color: 'var(--red)',
    textColor: '#fff',
    cls: 'is-rejected',
    desc: 'Pendaftaran tidak diterima oleh pengurus.'
  }
};

export function initStatusCheck() {
  const form = $('status-form');
  if (!form) return;

  const input = $('st_kode');
  const btn = $('st_btn');
  const errEl = $('st_err');
  const resBox = $('st_res');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.textContent = '';
    resBox.hidden = true;

    const kode = String(input.value || '').trim().toUpperCase();
    input.value = kode;

    if (!kode) {
      input.focus();
      errEl.textContent = 'Masukkan kode pendaftaran terlebih dahulu.';
      return;
    }
    if (!CODE_REGEX.test(kode)) {
      input.focus();
      errEl.textContent = 'Format kode tidak valid. Contoh yang benar: IH-A1B2C3.';
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Memeriksa...';

    try {
      const { res, data } = await checkRegistrationStatus(kode);
      if (!res.ok || !data.ok || !data.registration) {
        errEl.textContent = data.error || 'Kode pendaftaran tidak ditemukan.';
        return;
      }

      const reg = data.registration;
      const meta = STATUS_META[reg.status] || STATUS_META.Baru;

      resBox.className = `status-card-res ${meta.cls}`;
      $('st_badge').textContent = meta.label;
      $('st_badge').style.background = meta.color;
      $('st_badge').style.color = meta.textColor;
      $('st_out_kode').textContent = reg.kode || kode;
      $('st_out_mc').textContent = reg.nama_mc || '-';
      $('st_out_time').textContent = reg.updated_at
        ? new Date(reg.updated_at).toLocaleString('id-ID')
        : '-';
      $('st_out_msg').textContent = meta.desc;

      const noteWrap = $('st_out_note_wrap');
      const noteEl = $('st_out_note');
      if (reg.decision_note && reg.decision_note.trim()) {
        noteEl.textContent = reg.decision_note.trim();
        noteWrap.hidden = false;
      } else {
        noteEl.textContent = '';
        noteWrap.hidden = true;
      }

      resBox.hidden = false;
    } catch {
      errEl.textContent = 'Gagal menghubungi server. Periksa koneksi internetmu dan coba lagi.';
    } finally {
      btn.disabled = false;
      btn.textContent = 'Cek Status';
    }
  });
}
