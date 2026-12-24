import net from 'node:net';

const MC_USERNAME_RE = /^[A-Za-z0-9_]{1,16}$/;
const DEFAULT_TIMEOUT_MS = 5000;

export function validateMinecraftUsername(raw) {
  const username = String(raw || '').trim();
  if (!MC_USERNAME_RE.test(username)) {
    return {
      ok: false,
      error: 'Username Minecraft tidak valid (harus 1–16 karakter: huruf, angka, atau underscore).'
    };
  }
  return { ok: true, username };
}

function getEnvTrimmed(key) {
  return String(process.env[key] || '').trim();
}

export function resolveWhitelistConfig() {
  const method = getEnvTrimmed('WHITELIST_METHOD').toLowerCase();

  const apiUrl = getEnvTrimmed('PTERODACTYL_URL').replace(/\/+$/, '');
  const apiKey = getEnvTrimmed('PTERODACTYL_API_KEY');
  const apiServerId = getEnvTrimmed('PTERODACTYL_SERVER_ID');
  const hasAnyApi = Boolean(apiUrl || apiKey || apiServerId);

  const rconHost = getEnvTrimmed('RCON_HOST');
  const rconPortRaw = getEnvTrimmed('RCON_PORT');
  const rconPassword = getEnvTrimmed('RCON_PASSWORD');
  const hasAnyRcon = Boolean(rconHost || rconPortRaw || rconPassword);

  if (hasAnyApi && hasAnyRcon) {
    return {
      ok: false,
      configured: true,
      method: method || null,
      error:
        'Konfigurasi konflik: variabel Pterodactyl API dan RCON terisi bersamaan. Kosongkan salah satu metode di Environment Variables Vercel.'
    };
  }

  if (!method) {
    return {
      ok: false,
      configured: false,
      method: null,
      error: 'WHITELIST_METHOD belum diatur. Isi dengan "api" atau "rcon" di Environment Variables Vercel.'
    };
  }

  if (method !== 'api' && method !== 'rcon') {
    return {
      ok: false,
      configured: true,
      method: null,
      error: 'Nilai WHITELIST_METHOD tidak valid. Hanya diperbolehkan "api" atau "rcon".'
    };
  }

  if (method === 'api') {
    if (hasAnyRcon) {
      return {
        ok: false,
        configured: true,
        method: 'api',
        error:
          'WHITELIST_METHOD=api tetapi variabel RCON terisi. Kosongkan RCON_HOST, RCON_PORT, dan RCON_PASSWORD.'
      };
    }
    const missing = [];
    if (!apiUrl) missing.push('PTERODACTYL_URL');
    if (!apiKey) missing.push('PTERODACTYL_API_KEY');
    if (!apiServerId) missing.push('PTERODACTYL_SERVER_ID');
    if (missing.length) {
      return {
        ok: false,
        configured: true,
        method: 'api',
        error: `Konfigurasi Pterodactyl API belum lengkap: ${missing.join(', ')} wajib diisi.`
      };
    }
    try {
      const parsed = new URL(apiUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('Protocol invalid');
      }
    } catch {
      return {
        ok: false,
        configured: true,
        method: 'api',
        error: 'PTERODACTYL_URL tidak valid. Gunakan URL lengkap seperti https://panel.domain.com.'
      };
    }
    return {
      ok: true,
      configured: true,
      method: 'api',
      api: { url: apiUrl, key: apiKey, serverId: apiServerId }
    };
  }

  // method === 'rcon'
  if (hasAnyApi) {
    return {
      ok: false,
      configured: true,
      method: 'rcon',
      error:
        'WHITELIST_METHOD=rcon tetapi variabel Pterodactyl API terisi. Kosongkan PTERODACTYL_URL, PTERODACTYL_API_KEY, dan PTERODACTYL_SERVER_ID.'
    };
  }
  const missing = [];
  if (!rconHost) missing.push('RCON_HOST');
  if (!rconPortRaw) missing.push('RCON_PORT');
  if (!rconPassword) missing.push('RCON_PASSWORD');
  if (missing.length) {
    return {
      ok: false,
      configured: true,
      method: 'rcon',
      error: `Konfigurasi RCON belum lengkap: ${missing.join(', ')} wajib diisi.`
    };
  }
  const rconPort = Number.parseInt(rconPortRaw, 10);
  if (!Number.isInteger(rconPort) || rconPort < 1 || rconPort > 65535) {
    return {
      ok: false,
      configured: true,
      method: 'rcon',
      error: 'RCON_PORT tidak valid (harus angka 1–65535).'
    };
  }
  return {
    ok: true,
    configured: true,
    method: 'rcon',
    rcon: { host: rconHost, port: rconPort, password: rconPassword }
  };
}

function pterodactylErrorMessage(status) {
  switch (status) {
    case 401:
      return 'Autentikasi Pterodactyl gagal (401). Periksa PTERODACTYL_API_KEY.';
    case 403:
      return 'Akses Pterodactyl ditolak (403). Pastikan memakai Client API Key dengan izin command.';
    case 404:
      return 'Server Pterodactyl tidak ditemukan (404). Periksa PTERODACTYL_SERVER_ID.';
    case 422:
      return 'Perintah ditolak oleh Pterodactyl (422).';
    case 502:
    case 503:
    case 504:
      return `Node/panel Pterodactyl tidak dapat dijangkau (${status}).`;
    default:
      return `Pterodactyl API mengembalikan status HTTP ${status}.`;
  }
}

async function fetchWithTimeout(url, options, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function buildPterodactylError(res, stepLabel) {
  const baseMsg = pterodactylErrorMessage(res.status);
  const contentType = String(res.headers.get('content-type') || '').toLowerCase();
  const cfRay = res.headers.get('cf-ray');
  const rawBody = await res.text().catch(() => '');
  const lowerBody = rawBody.toLowerCase();

  if (
    res.status === 403 &&
    (contentType.includes('text/html') ||
      Boolean(cfRay) ||
      lowerBody.includes('cloudflare') ||
      lowerBody.includes('attention required') ||
      lowerBody.includes('just a moment'))
  ) {
    return `Request ke ${stepLabel} diblokir oleh firewall/Cloudflare (403). Hubungi host untuk mengizinkan akses API dari Vercel atau aktifkan port RCON.`;
  }

  let detail = '';
  try {
    const parsed = JSON.parse(rawBody);
    const first = parsed?.errors?.[0];
    if (first?.detail) detail = String(first.detail).slice(0, 140);
    else if (first?.code) detail = String(first.code).slice(0, 80);
  } catch {}

  if (detail) {
    return `${baseMsg} [${stepLabel}: ${detail}]`;
  }
  return `${baseMsg} [${stepLabel}]`;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function verifyUsernameInWhitelistFile(url, encodedId, baseHeaders, username) {
  const target = username.toLowerCase();
  const attempts = [1200, 1200];

  for (const waitMs of attempts) {
    await delay(waitMs);
    try {
      const resFile = await fetchWithTimeout(
        `${url}/api/client/servers/${encodedId}/files/contents?file=${encodeURIComponent('/whitelist.json')}`,
        {
          method: 'GET',
          headers: {
            Authorization: baseHeaders.Authorization,
            Accept: 'application/json, text/plain',
            'User-Agent': baseHeaders['User-Agent']
          }
        },
        4000
      );
      if (!resFile.ok) return false;
      const text = await resFile.text();
      const entries = JSON.parse(text);
      if (!Array.isArray(entries)) return false;
      const found = entries.some(
        (entry) => String(entry?.name || '').trim().toLowerCase() === target
      );
      if (found) return true;
    } catch {
      return false;
    }
  }
  return false;
}

async function executeViaPterodactyl(config, command, username) {
  const { url, key, serverId } = config.api;
  const baseHeaders = {
    Authorization: `Bearer ${key}`,
    Accept: 'Application/vnd.pterodactyl.v1+json',
    'Content-Type': 'application/json',
    'User-Agent': 'ImperialHardcore-Whitelist/1.0'
  };
  const encodedId = encodeURIComponent(serverId);

  try {
    // 1. Check server power state before sending command
    const resState = await fetchWithTimeout(
      `${url}/api/client/servers/${encodedId}/resources`,
      { method: 'GET', headers: baseHeaders }
    );
    if (!resState.ok) {
      return {
        status: 'failed',
        method: 'api',
        error: await buildPterodactylError(resState, '/resources')
      };
    }
    const stateJson = await resState.json().catch(() => null);
    const currentState = String(stateJson?.attributes?.current_state || '').toLowerCase();
    if (currentState && currentState !== 'running') {
      return {
        status: 'failed',
        method: 'api',
        error: `Server Minecraft sedang tidak online (status: ${currentState}). Nyalakan server lalu coba ulang whitelist.`
      };
    }

    // 2. Send command via Pterodactyl Client API
    const resCmd = await fetchWithTimeout(
      `${url}/api/client/servers/${encodedId}/command`,
      {
        method: 'POST',
        headers: baseHeaders,
        body: JSON.stringify({ command })
      }
    );

    if (resCmd.status === 204) {
      // Verify whitelist.json via Pterodactyl Client API before marking success
      const verified = await verifyUsernameInWhitelistFile(url, encodedId, baseHeaders, username);
      return {
        status: verified ? 'success' : 'command_sent',
        method: 'api',
        error: null
      };
    }

    return {
      status: 'failed',
      method: 'api',
      error: await buildPterodactylError(resCmd, '/command')
    };
  } catch (err) {
    const isAbort = err?.name === 'AbortError';
    return {
      status: 'failed',
      method: 'api',
      error: isAbort
        ? 'Koneksi ke Pterodactyl API timeout.'
        : 'Gagal terhubung ke panel Pterodactyl.'
    };
  }
}

// Pure Node.js Source RCON Protocol (one-shot connection, Vercel serverless-safe)
function buildRconPacket(requestId, type, payload) {
  const payloadBuf = Buffer.from(payload, 'utf8');
  const packetLength = 4 + 4 + payloadBuf.length + 2;
  const buf = Buffer.alloc(4 + packetLength);
  buf.writeInt32LE(packetLength, 0);
  buf.writeInt32LE(requestId, 4);
  buf.writeInt32LE(type, 8);
  payloadBuf.copy(buf, 12);
  buf.writeInt16LE(0, 12 + payloadBuf.length);
  return buf;
}

function parseRconPackets(buffer) {
  const packets = [];
  let offset = 0;
  while (offset + 4 <= buffer.length) {
    const size = buffer.readInt32LE(offset);
    if (size < 10 || size > 65536) {
      throw new Error('Invalid RCON packet length');
    }
    if (offset + 4 + size > buffer.length) break;
    const requestId = buffer.readInt32LE(offset + 4);
    const type = buffer.readInt32LE(offset + 8);
    const body = buffer.subarray(offset + 12, offset + 4 + size - 2).toString('utf8');
    packets.push({ requestId, type, body });
    offset += 4 + size;
  }
  return { packets, remaining: buffer.subarray(offset) };
}

function executeViaRcon(config, command, username, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const { host, port, password } = config.rcon;

  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let buffer = Buffer.alloc(0);
    let step = 'auth'; // 'auth' | 'command'
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      socket.destroy();
      resolve(result);
    };

    const hardTimer = setTimeout(() => {
      finish({
        status: 'failed',
        method: 'rcon',
        error: 'Koneksi atau perintah RCON timeout.'
      });
    }, timeoutMs);

    socket.on('error', (err) => {
      const code = err?.code || '';
      const msg =
        code === 'ECONNREFUSED'
          ? 'RCON menolak koneksi. Pastikan port RCON aktif dan dapat diakses.'
          : code === 'ENOTFOUND'
            ? 'Host RCON tidak ditemukan. Periksa RCON_HOST.'
            : 'Gagal terhubung ke server melalui RCON.';
      finish({ status: 'failed', method: 'rcon', error: msg });
    });

    socket.on('connect', () => {
      socket.write(buildRconPacket(1, 3, password)); // Type 3: SERVERDATA_AUTH
    });

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      let parsed;
      try {
        parsed = parseRconPackets(buffer);
      } catch {
        return finish({
          status: 'failed',
          method: 'rcon',
          error: 'Respons protokol RCON tidak valid.'
        });
      }
      buffer = parsed.remaining;

      for (const pkt of parsed.packets) {
        if (step === 'auth') {
          if (pkt.type !== 2) continue; // Wait for SERVERDATA_AUTH_RESPONSE
          if (pkt.requestId === -1) {
            return finish({
              status: 'failed',
              method: 'rcon',
              error: 'Autentikasi RCON gagal. Periksa RCON_PASSWORD.'
            });
          }
          step = 'command';
          socket.write(buildRconPacket(2, 2, command)); // Type 2: SERVERDATA_EXECCOMMAND
        } else if (step === 'command') {
          if (pkt.requestId !== 2) continue;
          const cleanResp = String(pkt.body || '').replace(/§[0-9a-fk-or]/gi, '').trim();
          const lower = cleanResp.toLowerCase();
          const lowerUser = username.toLowerCase();

          if (
            (lower.includes('added') && lower.includes(lowerUser)) ||
            lower.includes('already whitelisted')
          ) {
            return finish({ status: 'success', method: 'rcon', error: null });
          }

          if (
            lower.includes('unknown command') ||
            lower.includes('does not exist') ||
            lower.includes('could not') ||
            lower.includes('failed') ||
            lower.includes('error')
          ) {
            return finish({
              status: 'failed',
              method: 'rcon',
              error: cleanResp.slice(0, 220) || 'Perintah whitelist ditolak oleh server.'
            });
          }

          return finish({ status: 'command_sent', method: 'rcon', error: null });
        }
      }
    });

    socket.on('close', () => {
      if (!settled) {
        finish({
          status: 'failed',
          method: 'rcon',
          error: 'Koneksi RCON ditutup sebelum server mengirim konfirmasi.'
        });
      }
    });
  });
}

export async function runWhitelistAdd(rawUsername) {
  const userCheck = validateMinecraftUsername(rawUsername);
  if (!userCheck.ok) {
    return {
      skipped: false,
      status: 'failed',
      method: null,
      username: String(rawUsername || '').trim().slice(0, 32),
      error: userCheck.error
    };
  }

  const config = resolveWhitelistConfig();
  if (!config.ok) {
    return {
      skipped: !config.configured,
      status: 'failed',
      method: config.method,
      username: userCheck.username,
      error: config.error
    };
  }

  const command = `whitelist add ${userCheck.username}`;

  if (config.method === 'api') {
    const res = await executeViaPterodactyl(config, command, userCheck.username);
    return { skipped: false, ...res, username: userCheck.username };
  }

  const res = await executeViaRcon(config, command, userCheck.username);
  return { skipped: false, ...res, username: userCheck.username };
}

const MAX_CONSOLE_CMD_LEN = 256;
// Tolak karakter kontrol ASCII (termasuk \r, \n, \0) untuk mencegah command injection
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;

export function validateConsoleCommand(raw) {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Command tidak valid.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Command tidak valid.' };
  }
  if (CONTROL_CHAR_RE.test(trimmed)) {
    return { ok: false, error: 'Command tidak valid.' };
  }
  const normalized = trimmed.startsWith('/') ? trimmed.slice(1).trim() : trimmed;
  if (!normalized || normalized.length > MAX_CONSOLE_CMD_LEN) {
    return { ok: false, error: 'Command tidak valid.' };
  }
  return { ok: true, command: normalized };
}

function checkRconConnection(config, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const { host, port, password } = config.rcon;
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let buffer = Buffer.alloc(0);
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      socket.destroy();
      resolve(result);
    };

    const hardTimer = setTimeout(() => {
      finish({ connected: false, method: 'rcon', configured: true, message: 'Koneksi server terputus.' });
    }, timeoutMs);

    socket.on('error', () => {
      finish({ connected: false, method: 'rcon', configured: true, message: 'Koneksi server terputus.' });
    });

    socket.on('connect', () => {
      socket.write(buildRconPacket(1, 3, password));
    });

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      let parsed;
      try {
        parsed = parseRconPackets(buffer);
      } catch {
        return finish({ connected: false, method: 'rcon', configured: true, message: 'Koneksi server terputus.' });
      }
      buffer = parsed.remaining;
      for (const pkt of parsed.packets) {
        if (pkt.type !== 2) continue;
        if (pkt.requestId === -1) {
          return finish({
            connected: false,
            method: 'rcon',
            configured: true,
            message: 'Gagal mengirim command.'
          });
        }
        return finish({ connected: true, method: 'rcon', configured: true, message: null });
      }
    });

    socket.on('close', () => {
      if (!settled) {
        finish({ connected: false, method: 'rcon', configured: true, message: 'Koneksi server terputus.' });
      }
    });
  });
}

export async function checkServerConnectionStatus() {
  const config = resolveWhitelistConfig();
  if (!config.ok) {
    return {
      connected: false,
      configured: false,
      method: config.method || null,
      message: 'Konfigurasi koneksi belum lengkap.'
    };
  }

  if (config.method === 'api') {
    const { url, key, serverId } = config.api;
    const encodedId = encodeURIComponent(serverId);
    try {
      const resState = await fetchWithTimeout(
        `${url}/api/client/servers/${encodedId}/resources`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${key}`,
            Accept: 'Application/vnd.pterodactyl.v1+json',
            'User-Agent': 'ImperialHardcore-Console/1.0'
          }
        }
      );
      if (!resState.ok) {
        return {
          connected: false,
          configured: true,
          method: 'api',
          message: 'Koneksi server terputus.'
        };
      }
      const stateJson = await resState.json().catch(() => null);
      const currentState = String(stateJson?.attributes?.current_state || '').toLowerCase();
      if (currentState && currentState !== 'running') {
        return {
          connected: false,
          configured: true,
          method: 'api',
          message: 'Koneksi server terputus.'
        };
      }
      return { connected: true, configured: true, method: 'api', message: null };
    } catch {
      return {
        connected: false,
        configured: true,
        method: 'api',
        message: 'Koneksi server terputus.'
      };
    }
  }

  return checkRconConnection(config);
}

function sendConsoleViaRcon(config, command, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const { host, port, password } = config.rcon;
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let buffer = Buffer.alloc(0);
    let step = 'auth';
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      socket.destroy();
      resolve(result);
    };

    const hardTimer = setTimeout(() => {
      finish({
        ok: false,
        configured: true,
        status: 'failed',
        method: 'rcon',
        error: 'Koneksi server terputus.'
      });
    }, timeoutMs);

    socket.on('error', () => {
      finish({
        ok: false,
        configured: true,
        status: 'failed',
        method: 'rcon',
        error: 'Koneksi server terputus.'
      });
    });

    socket.on('connect', () => {
      socket.write(buildRconPacket(1, 3, password));
    });

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      let parsed;
      try {
        parsed = parseRconPackets(buffer);
      } catch {
        return finish({
          ok: false,
          configured: true,
          status: 'failed',
          method: 'rcon',
          error: 'Gagal mengirim command.'
        });
      }
      buffer = parsed.remaining;
      for (const pkt of parsed.packets) {
        if (step === 'auth') {
          if (pkt.type !== 2) continue;
          if (pkt.requestId === -1) {
            return finish({
              ok: false,
              configured: true,
              status: 'failed',
              method: 'rcon',
              error: 'Gagal mengirim command.'
            });
          }
          step = 'command';
          socket.write(buildRconPacket(2, 2, command));
        } else if (step === 'command') {
          if (pkt.requestId !== 2) continue;
          // Jangan mengembalikan output mentah server; tandai sebagai command_sent
          return finish({
            ok: true,
            configured: true,
            status: 'command_sent',
            method: 'rcon'
          });
        }
      }
    });

    socket.on('close', () => {
      if (!settled) {
        finish({
          ok: false,
          configured: true,
          status: 'failed',
          method: 'rcon',
          error: 'Koneksi server terputus.'
        });
      }
    });
  });
}

export async function sendServerConsoleCommand(rawCommand) {
  const cmdCheck = validateConsoleCommand(rawCommand);
  if (!cmdCheck.ok) {
    return {
      ok: false,
      configured: true,
      status: 'invalid',
      method: null,
      error: cmdCheck.error
    };
  }

  const config = resolveWhitelistConfig();
  if (!config.ok) {
    return {
      ok: false,
      configured: false,
      status: 'not_configured',
      method: config.method || null,
      error: 'Konfigurasi koneksi belum lengkap.'
    };
  }

  if (config.method === 'api') {
    const { url, key, serverId } = config.api;
    const encodedId = encodeURIComponent(serverId);
    const headers = {
      Authorization: `Bearer ${key}`,
      Accept: 'Application/vnd.pterodactyl.v1+json',
      'Content-Type': 'application/json',
      'User-Agent': 'ImperialHardcore-Console/1.0'
    };
    try {
      const resCmd = await fetchWithTimeout(
        `${url}/api/client/servers/${encodedId}/command`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ command: cmdCheck.command })
        }
      );
      if (resCmd.status === 204) {
        // HTTP 204 hanya memastikan perintah diterima API, bukan konfirmasi eksekusi akhir
        return {
          ok: true,
          configured: true,
          status: 'command_sent',
          method: 'api'
        };
      }
      return {
        ok: false,
        configured: true,
        status: 'failed',
        method: 'api',
        error: resCmd.status >= 502 ? 'Koneksi server terputus.' : 'Gagal mengirim command.'
      };
    } catch {
      return {
        ok: false,
        configured: true,
        status: 'failed',
        method: 'api',
        error: 'Koneksi server terputus.'
      };
    }
  }

  return sendConsoleViaRcon(config, cmdCheck.command);
}
