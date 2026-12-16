export const $ = (id) => document.getElementById(id);

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]
  ));

export const clone = (obj) => JSON.parse(JSON.stringify(obj));

export function copyText(txt) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(txt).catch(() => fallbackCopy(txt));
  }
  return fallbackCopy(txt);
}

function fallbackCopy(txt) {
  return new Promise((resolve, reject) => {
    try {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error('Copy failed'));
    } catch (err) {
      reject(err);
    }
  });
}

export const STATUS_BADGES = {
  open: ['Dibuka', '#62d24b'],
  pause: ['Jeda', '#ffd24a'],
  closed: ['Ditutup', '#ff4d5e']
};

export const SUBMISSION_LABELS = [
  ['nama_irl', 'Nama IRL'],
  ['nama_mc', 'Username Minecraft Java'],
  ['versi', 'Versi Java'],
  ['umur', 'Umur'],
  ['kontak', 'Discord'],
  ['pengalaman', 'Pengalaman RP'],
  ['voice', 'Voice chat'],
  ['arti_rp', 'Arti RP'],
  ['arti_ooc', 'IC dan OOC'],
  ['arti_ic', 'Metagaming'],
  ['situasi_kalah', 'Respons saat kalah'],
  ['situasi_info', 'Informasi OOC'],
  ['karakter', 'Konsep karakter'],
  ['alasan', 'Alasan bergabung'],
  ['jadwal', 'Jadwal bermain'],
  ['siap_ban', 'Persetujuan rules'],
  ['gk_gila_war', 'Komitmen RP']
];
