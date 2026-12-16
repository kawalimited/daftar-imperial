export async function sendDiscordDecisionNotification({
  kode,
  nama_mc,
  status,
  decision_note
}) {
  const webhookUrl = (process.env.DISCORD_WEBHOOK_URL || '').trim();
  if (!webhookUrl) {
    return { skipped: true, sent: false, reason: 'DISCORD_WEBHOOK_URL belum diatur.' };
  }

  const isAccepted = status === 'Diterima';
  const color = isAccepted ? 0x62d24b : 0xff4d5e;
  const statusLabel = isAccepted ? 'DITERIMA' : 'DITOLAK';
  const defaultMsg = isAccepted
    ? 'Selamat! Pendaftaran kamu telah diterima oleh pengurus. Silakan ikuti arahan selanjutnya di server Discord.'
    : 'Mohon maaf, pendaftaran kamu belum dapat diterima saat ini. Kamu dapat memperbaiki jawaban dan mendaftar ulang sesuai ketentuan.';

  const noteText = (decision_note || '').trim() || defaultMsg;

  const embed = {
    title: `Keputusan Pendaftaran — Imperial Hardcore`,
    description: isAccepted
      ? `Selamat bergabung di **Imperial Hardcore | Java Edition**!`
      : `Hasil peninjauan pendaftaran **Imperial Hardcore | Java Edition**.`,
    color,
    fields: [
      { name: 'Username Minecraft', value: String(nama_mc || '-'), inline: true },
      { name: 'Kode Pendaftaran', value: `\`${String(kode || '-')}\``, inline: true },
      { name: 'Status Keputusan', value: `**${statusLabel}**`, inline: true },
      { name: 'Pesan Pengurus', value: noteText.slice(0, 1000), inline: false }
    ],
    footer: {
      text: 'Imperial Hardcore · Java Edition | Cek status pendaftaran di website'
    },
    timestamp: new Date().toISOString()
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Imperial Hardcore',
        embeds: [embed]
      }),
      signal: controller.signal
    });
    clearTimeout(timer);

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        sent: false,
        error: `Discord merespons HTTP ${res.status}${text ? ': ' + text.slice(0, 120) : ''}`
      };
    }
    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err?.name === 'AbortError' ? 'Koneksi ke Discord timeout.' : err?.message || 'Gagal menghubungi Discord.'
    };
  }
}
