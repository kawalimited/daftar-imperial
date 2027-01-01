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

export const DATA_DIRI_LABELS = [
  ['nama_rp', 'NAMA RP'],
  ['nama_mc', 'USERNAME MINECRAFT'],
  ['username_discord', 'USERNAME DISCORD'],
  ['umur', 'UMUR'],
  ['kontak', 'KONTAK WHATSAPP']
];

export const KOMITMEN_LABELS = [
  ['alasan', 'ALASAN INGIN GABUNG IMPERIAL'],
  ['jadwal', 'KAPAN BIASANYA KAMU BERMAIN'],
  ['siap_ban', 'KESEDIAAN MEMATUHI RULES DAN MENERIMA SANKSI YANG BERLAKU'],
  ['gk_gila_war', 'KESEDIAAN MENGIKUTI ALUR RP DAN TIDAK MEMAKSAKAN KONFLIK / WAR']
];

export const INTERVIEW_LABELS = [
  ['arti_rp', 'APA ARTINYA ROLEPLAY'],
  ['arti_ic', 'APA ARTINYA IC'],
  ['arti_ooc', 'APA ARTINYA OOC']
];

export const SUBMISSION_LABELS = [...DATA_DIRI_LABELS, ...INTERVIEW_LABELS, ...KOMITMEN_LABELS];

export const LEGACY_SUBMISSION_LABELS = [
  ['nama_irl', 'Nama IRL (Lama)'],
  ['versi', 'Versi Minecraft Java (Lama)'],
  ['pengalaman', 'Pengalaman Roleplay (Lama)'],
  ['voice', 'Voice Chat (Lama)'],
  ['situasi_kalah', 'Respons saat kalah (Lama)'],
  ['situasi_info', 'Informasi OOC (Lama)'],
  ['karakter', 'Konsep karakter (Lama)']
];
