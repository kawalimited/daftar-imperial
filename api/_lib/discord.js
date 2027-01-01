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

function formatWaktuWib(iso) {
  try {
    return new Date(iso || Date.now()).toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }) + ' WIB';
  } catch {
    return new Date().toISOString();
  }
}

function clampDiscordText(val, max = 300) {
  const s = String(val || '-').trim() || '-';
  return s.length > max ? s.slice(0, max - 3) + '...' : s;
}


const DISCORD_SNOWFLAKE_RE = /^\d{17,22}$/;

function resolveMentionRoleIds() {
  const rawIds = [
    process.env.DISCORD_OWNER_ROLE_ID,
    process.env.DISCORD_CO_OWNER_ROLE_ID,
    process.env.DISCORD_ADMIN_ROLE_ID
  ];
  const unique = [];
  const seen = new Set();
  for (const raw of rawIds) {
    const id = String(raw || '').trim();
    if (!DISCORD_SNOWFLAKE_RE.test(id)) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    unique.push(id);
  }
  return unique;
}

export async function sendDiscordNewRegistrationNotification({
  kode,
  nama_rp,
  nama_mc,
  username_discord,
  umur,
  kontak,
  arti_rp,
  arti_ic,
  arti_ooc,
  status,
  created_at
}) {
  const webhookUrl = (process.env.DISCORD_WEBHOOK_URL || '').trim();
  if (!webhookUrl) {
    return { skipped: true, sent: false, reason: 'DISCORD_WEBHOOK_URL belum diatur.' };
  }

  const statusLabel = status === 'Diterima' ? 'DITERIMA (AUTO ACC)' : 'MENUNGGU SELEKSI';
  const infoBlock = [
    `**Kode Pendaftaran:** \`${String(kode || '-')}\``,
    `**Nama RP:** ${clampDiscordText(nama_rp, 80)}`,
    `**Username Minecraft:** ${clampDiscordText(nama_mc, 32)}`,
    `**Username Discord:** ${clampDiscordText(username_discord, 64)}`,
    `**Umur:** ${String(umur ?? '-')}`,
    `**Kontak WhatsApp:** ${clampDiscordText(kontak, 100)}`
  ].join('\n');

  const interviewBlock = [
    `**1. APA ARTINYA ROLEPLAY?**\n${clampDiscordText(arti_rp, 300)}`,
    `**2. APA ARTINYA IC?**\n${clampDiscordText(arti_ic, 300)}`,
    `**3. APA ARTINYA OOC?**\n${clampDiscordText(arti_ooc, 300)}`
  ].join('\n\n');

  const statusBlock = [
    `**Status:** ${statusLabel}`,
    `**Waktu Pendaftaran:** ${formatWaktuWib(created_at)}`
  ].join('\n');

  const embed = {
    title: '🩸 IMPERIAL HARDCORE — PENDAFTARAN MEMBER BARU',
    color: 0xd9262e,
    fields: [
      { name: '📋 INFORMASI PENDAFTAR', value: infoBlock.slice(0, 1024), inline: false },
      { name: '📝 JAWABAN INTERVIEW', value: interviewBlock.slice(0, 1024), inline: false },
      { name: '📌 STATUS PENDAFTARAN', value: statusBlock.slice(0, 1024), inline: false }
    ],
    footer: {
      text: 'IMPERIAL HARDCORE — PRIVATE REGISTRATION SYSTEM'
    },
    timestamp: new Date(created_at || Date.now()).toISOString()
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify((() => {
        const roleIds = resolveMentionRoleIds();
        const payload = {
          username: 'Imperial Hardcore',
          embeds: [embed],
          allowed_mentions: {
            parse: [],
            roles: roleIds
          }
        };
        if (roleIds.length > 0) {
          payload.content = roleIds.map((id) => `<@&${id}>`).join(' ');
        }
        return payload;
      })()),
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
