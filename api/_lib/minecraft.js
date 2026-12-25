import dgram from 'node:dgram';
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


const playerCollator = new Intl.Collator('en', {
  sensitivity: 'base',
  numeric: true
});

export function normalizePlayerList(rawNames) {
  if (!Array.isArray(rawNames)) return [];
  const seen = new Set();
  const unique = [];
  for (const entry of rawNames) {
    const raw = typeof entry === 'object' && entry !== null
      ? entry.name_clean || entry.name_raw || entry.name || ''
      : entry;
    const name = String(raw ?? '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(name);
  }
  return unique.sort((a, b) => playerCollator.compare(a, b));
}

// Minecraft GS4/UT3 UDP Query (returns ALL online players when enable-query=true)
function queryMinecraftPlayers(host, port, timeoutMs = 1800) {
  return new Promise((resolve) => {
    let settled = false;
    let socket;
    const sessionId = 0x01020304 & 0x0f0f0f0f;

    const finish = (names) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket?.close(); } catch {}
      resolve(names);
    };

    const timer = setTimeout(() => finish(null), timeoutMs);

    try {
      socket = dgram.createSocket('udp4');
    } catch {
      return finish(null);
    }

    socket.on('error', () => finish(null));

    socket.on('message', (msg) => {
      if (msg.length < 5) return finish(null);
      const type = msg.readUInt8(0);
      if (type === 9) {
        // Challenge token response -> send full stat request
        const tokenStr = msg.subarray(5).toString('utf8').replace(/\0+$/, '').trim();
        const token = Number.parseInt(tokenStr, 10);
        if (!Number.isFinite(token)) return finish(null);
        const req = Buffer.alloc(15);
        req.writeUInt8(0xfe, 0);
        req.writeUInt8(0xfd, 1);
        req.writeUInt8(0x00, 2); // stat
        req.writeInt32BE(sessionId, 3);
        req.writeInt32BE(token, 7);
        req.writeInt32BE(0, 11); // full stat padding
        socket.send(req, port, host);
      } else if (type === 0) {
        // Full stat response -> parse player list after "\x01player_\x00\x00"
        const marker = Buffer.from([0x01, 0x70, 0x6c, 0x61, 0x79, 0x65, 0x72, 0x5f, 0x00, 0x00]);
        const idx = msg.indexOf(marker);
        if (idx === -1) return finish(null);
        const rawPlayers = msg.subarray(idx + marker.length).toString('utf8');
        const names = rawPlayers
          .split('\0')
          .map((n) => n.trim())
          .filter(Boolean);
        return finish(normalizePlayerList(names));
      }
    });

    const handshake = Buffer.alloc(7);
    handshake.writeUInt8(0xfe, 0);
    handshake.writeUInt8(0xfd, 1);
    handshake.writeUInt8(0x09, 2); // handshake
    handshake.writeInt32BE(sessionId, 3);
    socket.send(handshake, port, host, (err) => {
      if (err) finish(null);
    });
  });
}

// Parse output of Minecraft "list" command (e.g. "There are 20 of a max of 99 players online: p1, p2, ...")
export function parseRconListOutput(raw) {
  const clean = String(raw || '').replace(/§[0-9a-fk-or]/gi, '').trim();
  const colonIdx = clean.indexOf(':');
  if (colonIdx === -1) return [];
  const afterColon = clean.slice(colonIdx + 1).trim();
  if (!afterColon) return [];
  return normalizePlayerList(afterColon.split(',').map((s) => s.trim()).filter(Boolean));
}

function queryRconPlayersIfConfigured(timeoutMs = 2200) {
  const method = String(process.env.WHITELIST_METHOD || '').trim().toLowerCase();
  const host = String(process.env.RCON_HOST || '').trim();
  const port = Number.parseInt(String(process.env.RCON_PORT || '').trim(), 10);
  const password = String(process.env.RCON_PASSWORD || '').trim();
  if (method !== 'rcon' || !host || !Number.isInteger(port) || port < 1 || port > 65535 || !password) {
    return Promise.resolve(null);
  }
  const makePkt = (id, type, payload) => {
    const b = Buffer.from(payload, 'utf8');
    const len = 4 + 4 + b.length + 2;
    const out = Buffer.alloc(4 + len);
    out.writeInt32LE(len, 0);
    out.writeInt32LE(id, 4);
    out.writeInt32LE(type, 8);
    b.copy(out, 12);
    out.writeInt16LE(0, 12 + b.length);
    return out;
  };
  return new Promise((resolve) => {
    let settled = false;
    let step = 'auth';
    let buf = Buffer.alloc(0);
    const socket = net.createConnection({ host, port });
    const finish = (names) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(names);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    socket.on('error', () => finish(null));
    socket.on('close', () => finish(null));
    socket.on('connect', () => socket.write(makePkt(1, 3, password)));
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 4) {
        const len = buf.readInt32LE(0);
        if (len < 10 || len > 65536) return finish(null);
        if (buf.length < 4 + len) break;
        const reqId = buf.readInt32LE(4);
        const type = buf.readInt32LE(8);
        const body = buf.subarray(12, 4 + len - 2).toString('utf8');
        buf = buf.subarray(4 + len);
        if (step === 'auth') {
          if (type !== 2) continue;
          if (reqId === -1) return finish(null);
          step = 'list';
          socket.write(makePkt(2, 2, 'list'));
        } else if (step === 'list' && reqId === 2) {
          return finish(parseRconListOutput(body));
        }
      }
    });
  });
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
        const sample = normalizePlayerList(parsed.players?.sample || []);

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
    const list = normalizePlayerList(data.players?.list || []);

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

  if (statusData.online && statusData.players) {
    let list = normalizePlayerList(statusData.players.list || []);
    const reportedOnline = Number(statusData.players.online ?? 0);

    // Minecraft SLP membatasi players.sample (~12 nama). Jika jumlah nama < online,
    // coba ambil daftar lengkap via UDP Query (jika enable-query=true) atau RCON list.
    if (reportedOnline > list.length) {
      const envQueryPort = Number.parseInt(String(process.env.MINECRAFT_QUERY_PORT || '').trim(), 10);
      const queryPort = Number.isInteger(envQueryPort) && envQueryPort >= 1 && envQueryPort <= 65535
        ? envQueryPort
        : port;
      const [udpList, rconList] = await Promise.all([
        queryMinecraftPlayers(host, queryPort).catch(() => null),
        queryRconPlayersIfConfigured().catch(() => null)
      ]);
      const bestFull = [udpList, rconList]
        .filter((arr) => Array.isArray(arr) && arr.length > list.length)
        .sort((a, b) => b.length - a.length)[0];
      if (bestFull) {
        list = bestFull;
      }
    }

    statusData.players = {
      online: reportedOnline,
      max: Number(statusData.players.max ?? 0),
      list,
      list_count: list.length,
      partial: reportedOnline > list.length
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
