import net from 'node:net';

const CACHE_TTL_MS = 20_000;
let cachedResult = null;
let cachedAt = 0;

function writeVarInt(value) {
  const bytes = [];
  let v = value >>> 0;
  while (true) {
    if ((v & ~0x7f) === 0) {
      bytes.push(v);
      break;
    }
    bytes.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  return Buffer.from(bytes);
}

function readVarInt(buf, offset = 0) {
  let numRead = 0;
  let result = 0;
  let read = 0;
  do {
    if (offset + numRead >= buf.length) return null;
    read = buf[offset + numRead];
    result |= (read & 0x7f) << (7 * numRead);
    numRead++;
    if (numRead > 5) throw new Error('VarInt too big');
  } while ((read & 0x80) !== 0);
  return { value: result, size: numRead };
}

function extractMotd(desc) {
  if (!desc) return '';
  if (typeof desc === 'string') return desc.replace(/§[0-9a-fk-or]/gi, '').trim();
  if (typeof desc === 'object') {
    const parts = [];
    if (typeof desc.text === 'string') parts.push(desc.text);
    if (Array.isArray(desc.extra)) {
      for (const item of desc.extra) parts.push(extractMotd(item));
    }
    return parts.join('').replace(/§[0-9a-fk-or]/gi, '').trim();
  }
  return '';
}

function pingMinecraftTcp(host, port, timeoutMs = 3500) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    const chunks = [];
    let settled = false;

    const finish = (err, data) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else resolve(data);
    };

    socket.setTimeout(timeoutMs, () => finish(new Error('TCP ping timeout')));
    socket.on('error', (err) => finish(err));

    socket.on('connect', () => {
      try {
        const hostBuf = Buffer.from(host, 'utf8');
        const portBuf = Buffer.alloc(2);
        portBuf.writeUInt16BE(port, 0);

        const handshakeData = Buffer.concat([
          writeVarInt(0x00), // Packet ID: Handshake
          writeVarInt(765), // Protocol version
          writeVarInt(hostBuf.length),
          hostBuf,
          portBuf,
          writeVarInt(1) // Next state: Status
        ]);
        const handshakePacket = Buffer.concat([writeVarInt(handshakeData.length), handshakeData]);
        const statusRequest = Buffer.from([0x01, 0x00]); // Length 1, Packet ID 0x00
        socket.write(Buffer.concat([handshakePacket, statusRequest]));
      } catch (err) {
        finish(err);
      }
    });

    socket.on('data', (chunk) => {
      chunks.push(chunk);
      const buf = Buffer.concat(chunks);
      try {
        const lenInfo = readVarInt(buf, 0);
        if (!lenInfo) return;
        const totalLen = lenInfo.size + lenInfo.value;
        if (buf.length < totalLen) return;

        let offset = lenInfo.size;
        const pidInfo = readVarInt(buf, offset);
        if (!pidInfo || pidInfo.value !== 0x00) {
          return finish(new Error('Unexpected packet ID'));
        }
        offset += pidInfo.size;

        const strLenInfo = readVarInt(buf, offset);
        if (!strLenInfo) return;
        offset += strLenInfo.size;

        const jsonStr = buf.subarray(offset, offset + strLenInfo.value).toString('utf8');
        const parsed = JSON.parse(jsonStr);
        const sample = Array.isArray(parsed.players?.sample)
          ? parsed.players.sample.map((p) => String(p.name || '').trim()).filter(Boolean)
          : [];

        finish(null, {
          online: true,
          host,
          port,
          players: {
            online: Number(parsed.players?.online ?? 0),
            max: Number(parsed.players?.max ?? 0),
            list: sample
          },
          version: String(parsed.version?.name || 'Paper 1.20 - 26.3'),
          motd: extractMotd(parsed.description)
        });
      } catch (err) {
        finish(err);
      }
    });
  });
}

async function fetchMcStatusFallback(host, port) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const target = port === 25565 ? host : `${host}:${port}`;
    const res = await fetch(`https://api.mcstatus.io/v2/status/java/${encodeURIComponent(target)}`, {
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`mcstatus HTTP ${res.status}`);
    const data = await res.json();
    const online = Boolean(data.online);
    const list = Array.isArray(data.players?.list)
      ? data.players.list.map((p) => String(p.name_clean || p.name_raw || p.name || '').trim()).filter(Boolean)
      : [];

    return {
      online,
      host,
      port,
      players: online
        ? {
            online: Number(data.players?.online ?? 0),
            max: Number(data.players?.max ?? 0),
            list
          }
        : { online: 0, max: 0, list: [] },
      version: String(data.version?.name_clean || data.version?.name_raw || 'Paper 1.20 - 26.3'),
      motd: String(data.motd?.clean || '')
    };
  } finally {
    clearTimeout(timer);
  }
}

export function resolveServerTarget(defaultIp = 'basic.raehost.com:19209') {
  const rawEnvHost = (process.env.MINECRAFT_SERVER_IP || '').trim();
  const rawEnvPort = (process.env.MINECRAFT_SERVER_PORT || '').trim();

  let host = rawEnvHost;
  let port = rawEnvPort ? Number.parseInt(rawEnvPort, 10) : 0;

  if (!host) {
    const parts = String(defaultIp || '').trim().split(':');
    host = parts[0] || 'basic.raehost.com';
    if (!port && parts[1]) {
      port = Number.parseInt(parts[1], 10);
    }
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    port = 25565;
  }
  return { host, port };
}

export async function getMinecraftServerStatus({ host, port, forceRefresh = false } = {}) {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedResult &&
    cachedResult.host === host &&
    cachedResult.port === port &&
    now - cachedAt < CACHE_TTL_MS
  ) {
    return { ...cachedResult, cached: true };
  }

  let statusData = null;
  let lastError = null;

  try {
    statusData = await pingMinecraftTcp(host, port);
  } catch (err) {
    lastError = err;
    try {
      statusData = await fetchMcStatusFallback(host, port);
    } catch (fallbackErr) {
      lastError = fallbackErr;
    }
  }

  if (!statusData) {
    return {
      ok: false,
      online: null,
      host,
      port,
      players: null,
      version: null,
      motd: '',
      checked_at: new Date().toISOString(),
      cached: false,
      error: lastError?.message || 'Status server sementara tidak tersedia.'
    };
  }

  const result = {
    ok: true,
    ...statusData,
    checked_at: new Date().toISOString(),
    cached: false
  };
  cachedResult = result;
  cachedAt = now;
  return result;
}
