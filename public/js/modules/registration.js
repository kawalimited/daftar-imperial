import { $, copyText } from '../utils.js';
import { submitRegistration } from '../services/api.js';
import { updateMemberCard } from './member-card.js';

const FKEY = 'kh_form';
const STEP_FIELDS = [
  ['f_irl', 'f_mc', 'f_ver', 'f_umur', 'f_kontak', 'f_pengalaman', 'f_voice'],
  ['f_rp', 'f_ooc', 'f_ic', 'f_kalah', 'f_info', 'f_karakter'],
  ['f_alasan', 'f_jadwal', 'f_ban', 'f_war']
];
const FIDS = STEP_FIELDS.flat();

function buildSummaryText(state, kode) {
  const v = (id) => $(id).value.trim() || '-';
  return `*PENDAFTARAN ${state.name.toUpperCase()} — JAVA EDITION*\nKode: ${kode}\n\nNama IRL: ${v('f_irl')}\nUsername Java: ${v('f_mc')}\nVersi Java: ${v('f_ver')}\nUmur: ${v('f_umur')}\nDiscord: ${v('f_kontak')}\nPengalaman RP: ${v('f_pengalaman')}\nVoice chat: ${v('f_voice')}\n\nArti RP: ${v('f_rp')}\nIC dan OOC: ${v('f_ooc')}\nMetagaming: ${v('f_ic')}\nRespons saat kalah: ${v('f_kalah')}\nInformasi OOC: ${v('f_info')}\nKonsep karakter: ${v('f_karakter')}\nAlasan bergabung: ${v('f_alasan')}\nJadwal bermain: ${v('f_jadwal')}\n\nPersetujuan rules: ${v('f_ban')}\nKomitmen RP: ${v('f_war')}`;
}

function showResultModal(state, kode, okSend) {
  const msg = buildSummaryText(state, kode);
  $('kd').textContent = kode;
  $('msg').textContent = msg;
  $('okt').textContent = okSend ? 'Formulir terkirim' : 'Pengiriman otomatis gagal';
  $('okp').textContent = okSend
    ? 'Simpan kode pendaftaranmu untuk mengecek status seleksi nanti.'
    : 'Formulirmu belum masuk ke database. Kirim lewat WhatsApp atau salin pesannya dan kirim lewat kanal komunitas.';
  $('wa2').hidden = !state.wa;
  if (state.wa) {
    $('wa2').href = `https://wa.me/${state.wa}?text=${encodeURIComponent(msg)}`;
  }
  if ($('cpk')) {
    $('cpk').hidden = !okSend;
    $('cpk').textContent = 'Salin kode';
  }
  if ($('st_jump')) $('st_jump').hidden = !okSend;
  if (okSend && $('st_kode')) $('st_kode').value = kode;
  $('cp').textContent = 'Salin pesan';
  $('ok').showModal();
}

export function initRegistration(getState) {
  const form = $('f');
  if (!form) return;

  let currentStep = 0;
  const stepPanels = [...form.querySelectorAll('.form-step')];
  const stepPills = [...form.querySelectorAll('.step-pill')];
  const progBars = [...form.querySelectorAll('.prog i')];

  function goToStep(idx) {
    if (!stepPanels.length) return;
    currentStep = Math.max(0, Math.min(stepPanels.length - 1, idx));
    stepPanels.forEach((p, i) => {
      p.hidden = i !== currentStep;
    });
    stepPills.forEach((pill, i) => {
      pill.classList.toggle('is-active', i === currentStep);
      const stepComplete = STEP_FIELDS[i].every((id) => $(id) && $(id).value.trim());
      pill.classList.toggle('is-done', i !== currentStep && stepComplete);
    });
    progBars.forEach((bar, i) => {
      bar.classList.toggle('on', i <= currentStep);
    });
  }

  function validateStep(stepIdx) {
    const fe = $('fe');
    fe.textContent = '';
    for (const id of STEP_FIELDS[stepIdx]) {
      const el = $(id);
      if (!el || !el.value.trim()) {
        if (el) el.focus();
        fe.textContent = 'Lengkapi semua kolom bertanda * pada langkah ini.';
        return false;
      }
    }
    if (stepIdx === 0) {
      const mc = $('f_mc').value.trim();
      if (!/^[A-Za-z0-9_]{3,16}$/.test(mc)) {
        $('f_mc').focus();
        fe.textContent = 'Username Minecraft Java harus 3–16 karakter (huruf, angka, atau underscore).';
        return false;
      }
      const umur = Number.parseInt($('f_umur').value, 10);
      if (!Number.isInteger(umur) || umur < 13 || umur > 99) {
        $('f_umur').focus();
        fe.textContent = 'Umur harus antara 13 sampai 99 tahun.';
        return false;
      }
    }
    return true;
  }

  try {
    const saved = JSON.parse(localStorage.getItem(FKEY) || '{}');
    FIDS.forEach((id) => {
      if (saved[id] && $(id)) $(id).value = saved[id];
    });
  } catch {}

  form.addEventListener('input', () => {
    updateMemberCard();
    try {
      const d = {};
      FIDS.forEach((id) => {
        if ($(id)) d[id] = $(id).value;
      });
      localStorage.setItem(FKEY, JSON.stringify(d));
    } catch {}
  });
  updateMemberCard();
  goToStep(0);

  form.addEventListener('click', (e) => {
    const nextBtn = e.target.closest('[data-step-next]');
    if (nextBtn) {
      if (validateStep(currentStep)) {
        goToStep(currentStep + 1);
        form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      return;
    }
    const prevBtn = e.target.closest('[data-step-prev]');
    if (prevBtn) {
      $('fe').textContent = '';
      goToStep(currentStep - 1);
      return;
    }
    const pill = e.target.closest('.step-pill[data-step-go]');
    if (pill) {
      const targetIdx = Number.parseInt(pill.dataset.stepGo, 10);
      if (targetIdx <= currentStep || validateStep(currentStep)) {
        goToStep(targetIdx);
      }
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fe = $('fe');
    fe.textContent = '';

    for (let sIdx = 0; sIdx < STEP_FIELDS.length; sIdx++) {
      for (const id of STEP_FIELDS[sIdx]) {
        const el = $(id);
        if (!el.value.trim()) {
          goToStep(sIdx);
          el.focus();
          fe.textContent = 'Lengkapi semua kolom bertanda *.';
          return;
        }
      }
    }

    if (!validateStep(0)) {
      goToStep(0);
      return;
    }
    if ($('f_ban').value === 'Tidak setuju') {
      goToStep(2);
      fe.textContent = 'Pendaftaran hanya bisa dilanjutkan kalau kamu siap menerima sanksi sesuai rules.';
      return;
    }
    if ($('f_war').value === 'Tidak setuju') {
      goToStep(2);
      fe.textContent = 'Kamu harus bersedia mengikuti alur roleplay dan aturan konflik server.';
      return;
    }
    if (!$('f_ok').checked) {
      goToStep(2);
      fe.textContent = 'Centang pernyataan sudah membaca rules.';
      return;
    }

    const state = getState();
    const payload = {
      nama_irl: $('f_irl').value.trim(),
      nama_mc: $('f_mc').value.trim(),
      versi: $('f_ver').value.trim(),
      umur: $('f_umur').value.trim(),
      kontak: $('f_kontak').value.trim(),
      pengalaman: $('f_pengalaman').value.trim(),
      voice: $('f_voice').value.trim(),
      arti_rp: $('f_rp').value.trim(),
      arti_ooc: $('f_ooc').value.trim(),
      arti_ic: $('f_ic').value.trim(),
      situasi_kalah: $('f_kalah').value.trim(),
      situasi_info: $('f_info').value.trim(),
      karakter: $('f_karakter').value.trim(),
      alasan: $('f_alasan').value.trim(),
      jadwal: $('f_jadwal').value.trim(),
      siap_ban: $('f_ban').value.trim(),
      gk_gila_war: $('f_war').value.trim(),
      setuju_rules: $('f_ok').checked
    };

    const sb = $('sb');
    sb.disabled = true;
    sb.textContent = 'Mengirim...';

    let ok = false;
    let kode = 'IH-LOCAL';
    try {
      const { res, data } = await submitRegistration(payload);
      if (res.ok && data.ok) {
        ok = true;
        kode = data.kode;
      } else if (res.status === 400 && data.error) {
        fe.textContent = data.error;
        sb.disabled = state.status !== 'open';
        sb.textContent = 'Kirim pendaftaran';
        return;
      }
    } catch {}

    sb.disabled = state.status !== 'open';
    sb.textContent = 'Kirim pendaftaran';
    showResultModal(state, kode, ok);

    if (ok) {
      try {
        localStorage.removeItem(FKEY);
      } catch {}
      form.reset();
      updateMemberCard();
      goToStep(0);
    }
  });

  if ($('cx')) $('cx').addEventListener('click', () => $('ok').close());
  if ($('st_jump')) $('st_jump').addEventListener('click', () => $('ok').close());
  if ($('cpk')) {
    $('cpk').addEventListener('click', () => {
      copyText($('kd').textContent)
        .then(() => {
          $('cpk').textContent = 'Kode tersalin';
        })
        .catch(() => {});
    });
  }
  if ($('cp')) {
    $('cp').addEventListener('click', () => {
      copyText($('msg').textContent)
        .then(() => {
          $('cp').textContent = 'Tersalin';
        })
        .catch(() => {
          $('msg').hidden = false;
          getSelection().selectAllChildren($('msg'));
        });
    });
  }
}
