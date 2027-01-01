import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from './dev-server.mjs';

const tmpDb = path.join(os.tmpdir(), `ih-e2e-${Date.now()}.json`);
process.env.LOCAL_DB_PATH = tmpDb;
process.env.ADMIN_PASSWORD = 'TestPasswordImperial!99';
process.env.AUTH_SECRET = '0123456789abcdef0123456789abcdef';
process.env.DISCORD_OWNER_ROLE_ID = '111111111111111111';
process.env.DISCORD_CO_OWNER_ROLE_ID = '222222222222222222';
process.env.DISCORD_ADMIN_ROLE_ID = '333333333333333333';

// Mock Discord Webhook server to verify real HTTP notifications, deduplication, and error resilience
let discordMode = 'ok'; // 'ok' | 'fail'
const discordRequests = [];
const mockDiscord = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  discordRequests.push(body);
  if (discordMode === 'fail') {
    res.statusCode = 500;
    res.end('Discord outage');
    return;
  }
  res.statusCode = 204;
  res.end();
});

async function startServer() {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return { server, base: `http://127.0.0.1:${addr.port}` };
}

try {
  await new Promise((resolve) => mockDiscord.listen(0, '127.0.0.1', resolve));
  const dcAddr = mockDiscord.address();
  process.env.DISCORD_WEBHOOK_URL = `http://127.0.0.1:${dcAddr.port}/webhook`;

  let { server, base } = await startServer();

  // 1. Frontend page & all modular CSS/JS/assets load cleanly
  const homeRes = await fetch(`${base}/`);
  assert.equal(homeRes.status, 200);
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.includes('Join Imperial Hardcore | Java Edition'));
  assert.ok(homeHtml.includes('Cek Status Pendaftaran'));
  assert.ok(homeHtml.includes('Terhubung dengan Server'));
  assert.ok(homeHtml.includes('srv_live_label'));
  assert.ok(homeHtml.includes('/js/main.js'));
  assert.ok(homeHtml.includes('NAMA RP *'));
  assert.ok(homeHtml.includes('USERNAME MINECRAFT *'));
  assert.ok(homeHtml.includes('USERNAME DISCORD *'));
  assert.ok(homeHtml.includes('Masukkan username Discord kamu.'));
  assert.ok(homeHtml.includes('UMUR *'));
  assert.ok(homeHtml.includes('KONTAK WHATSAPP *'));
  assert.ok(homeHtml.includes('ALASAN INGIN GABUNG IMPERIAL *'));
  assert.ok(homeHtml.includes('KAPAN BIASANYA KAMU BERMAIN *'));
  assert.ok(homeHtml.includes('KESEDIAAN MEMATUHI RULES DAN MENERIMA SANKSI YANG BERLAKU *'));
  assert.ok(homeHtml.includes('KESEDIAAN MENGIKUTI ALUR RP DAN TIDAK MEMAKSAKAN KONFLIK / WAR *'));
  assert.ok(homeHtml.includes('2. Interview'));
  assert.ok(homeHtml.includes('3. Komitmen'));
  assert.ok(homeHtml.includes('APA ARTINYA ROLEPLAY *'));
  assert.ok(homeHtml.includes('APA ARTINYA IC *'));
  assert.ok(homeHtml.includes('APA ARTINYA OOC *'));
  assert.ok(homeHtml.includes('Silahkan join voice Discord untuk interview.'));
  assert.ok(homeHtml.includes('Gabung Discord untuk Interview'));
  assert.ok(!homeHtml.includes('name="pengalaman"'));
  assert.ok(!homeHtml.includes('name="voice"'));
  assert.ok(!homeHtml.includes('name="nama_irl"'));
  assert.ok(!homeHtml.includes('MINECTRAFT'));
  assert.ok(homeHtml.includes('Imperial Server Console'));
  assert.ok(homeHtml.includes('console-empty'));

  const staticAssets = [
    ['/css/variables.css', 'text/css'],
    ['/css/style.css', 'text/css'],
    ['/css/components.css', 'text/css'],
    ['/css/animations.css', 'text/css'],
    ['/css/admin.css', 'text/css'],
    ['/css/responsive.css', 'text/css'],
    ['/js/main.js', 'application/javascript'],
    ['/js/config.js', 'application/javascript'],
    ['/js/utils.js', 'application/javascript'],
    ['/js/services/api.js', 'application/javascript'],
    ['/js/modules/navigation.js', 'application/javascript'],
    ['/js/modules/server-status.js', 'application/javascript'],
    ['/js/modules/animations.js', 'application/javascript'],
    ['/js/modules/registration.js', 'application/javascript'],
    ['/js/modules/status.js', 'application/javascript'],
    ['/js/modules/member-card.js', 'application/javascript'],
    ['/js/modules/rules.js', 'application/javascript'],
    ['/js/modules/faq.js', 'application/javascript'],
    ['/js/modules/admin.js', 'application/javascript'],
    ['/assets/logos/imperial-hardcore-logo.jpg', 'image/jpeg']
  ];
  for (const [assetPath, expectedType] of staticAssets) {
    const r = await fetch(`${base}${assetPath}`);
    assert.equal(r.status, 200, `Expected 200 for ${assetPath}`);
    assert.ok(
      (r.headers.get('content-type') || '').includes(expectedType),
      `Expected ${expectedType} for ${assetPath}`
    );
  }

  // 1b. Live server status endpoint returns structured JSON (works offline/sandboxed too)
  const srvStatusRes = await fetch(`${base}/api/server-status`);
  assert.equal(srvStatusRes.status, 200);
  const srvStatusJson = await srvStatusRes.json();
  assert.equal(typeof srvStatusJson.host, 'string');
  assert.equal(typeof srvStatusJson.port, 'number');
  assert.ok('online' in srvStatusJson);
  assert.ok('players' in srvStatusJson);
  assert.ok(srvStatusJson.checked_at);

  // 2. Protected admin APIs reject unauthenticated requests
  const unauthSubs = await fetch(`${base}/api/admin/submissions`);
  assert.equal(unauthSubs.status, 401);
  assert.equal((await fetch(`${base}/api/admin/console`)).status, 401);
  assert.equal((await fetch(`${base}/api/admin/console`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command: 'list' }) })).status, 401);

  // 3. Form validation rejects incomplete payload
  const badReg = await fetch(`${base}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nama_rp: 'LordArthur' })
  });
  assert.equal(badReg.status, 400);

  // 4. Valid registration succeeds & returns IH-XXXXXX code
  // Reject registration missing interview answers
  const missingIvRes = await fetch(`${base}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nama_rp: 'Arthur Pendragon',
      nama_mc: 'Budi_RP',
      umur: '19',
      kontak: '081234567890',
      alasan: 'Ingin merasakan RP hardcore yang serius.',
      jadwal: 'Hari biasa: malam',
      siap_ban: 'Setuju, saya bersedia',
      gk_gila_war: 'Setuju, saya bersedia',
      setuju_rules: true
    })
  });
  assert.equal(missingIvRes.status, 400);

  const validPayload = {
    nama_rp: 'Arthur Pendragon',
    nama_mc: 'Budi_RP',
    username_discord: 'arthur_dc',
    umur: '19',
    kontak: '081234567890',
    arti_rp: 'Memerankan karakter sesuai alur cerita dunia medieval.',
    arti_ic: 'In Character, tindakan dan ucapan karakter di dalam game.',
    arti_ooc: 'Out Of Character, komunikasi pemain di luar peran karakter.',
    alasan: 'Ingin merasakan RP hardcore yang serius.',
    jadwal: 'Hari biasa: malam',
    siap_ban: 'Setuju, saya bersedia',
    gk_gila_war: 'Setuju, saya bersedia',
    setuju_rules: true
  };
  const regRes = await fetch(`${base}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(validPayload)
  });
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  assert.equal(regData.ok, true);
  assert.match(regData.kode, /^IH-[A-F0-9]{6}$/);
  assert.equal(discordRequests.length, 1);
  const regEmbedStr = JSON.stringify(discordRequests[0]);
  assert.ok(regEmbedStr.includes('PENDAFTARAN MEMBER BARU'));
  assert.ok(regEmbedStr.includes(regData.kode));
  assert.ok(regEmbedStr.includes('Arthur Pendragon'));
  assert.ok(regEmbedStr.includes('Budi_RP'));
  assert.ok(regEmbedStr.includes('081234567890'));
  assert.ok(regEmbedStr.includes('APA ARTINYA ROLEPLAY?'));
  assert.ok(regEmbedStr.includes('APA ARTINYA IC?'));
  assert.ok(regEmbedStr.includes('APA ARTINYA OOC?'));
  assert.ok(regEmbedStr.includes('MENUNGGU SELEKSI'));
  assert.ok(regEmbedStr.includes('Username Discord'));
  assert.ok(regEmbedStr.includes('arthur_dc'));
  assert.ok(regEmbedStr.includes('PRIVATE REGISTRATION SYSTEM'));
  assert.equal(discordRequests[0].content, '<@&111111111111111111> <@&222222222222222222> <@&333333333333333333>');
  assert.deepEqual(discordRequests[0].allowed_mentions, {
    parse: [],
    roles: ['111111111111111111', '222222222222222222', '333333333333333333']
  });
  // Duplicate notification guard check
  const { claimNewRegistrationDiscordNotification } = await import('../api/_lib/db.js');
  assert.equal(await claimNewRegistrationDiscordNotification(regData.id), false);

  // 5. Public status check returns BARU and hides sensitive fields
  const badFmt = await fetch(`${base}/api/status?kode=INVALID`);
  assert.equal(badFmt.status, 400);
  const notFound = await fetch(`${base}/api/status?kode=IH-000000`);
  assert.equal(notFound.status, 404);

  const stBaruRes = await fetch(`${base}/api/status?kode=${regData.kode}`);
  assert.equal(stBaruRes.status, 200);
  const stBaru = await stBaruRes.json();
  assert.equal(stBaru.registration.status, 'Baru');
  assert.equal(stBaru.registration.nama_mc, 'Budi_RP');
  assert.equal(stBaru.registration.nama_rp, undefined);
  assert.equal(stBaru.registration.kontak, undefined);
  assert.equal(stBaru.registration.arti_rp, undefined);

  // 6. Simulate server restart & verify persistence
  await new Promise((resolve) => server.close(resolve));
  ({ server, base } = await startServer());

  // 7. Admin login
  const goodLogin = await fetch(`${base}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: process.env.ADMIN_PASSWORD })
  });
  assert.equal(goodLogin.status, 200);
  const cookieHeader = goodLogin.headers.get('set-cookie').split(';')[0];

  // 8. Admin accepts submission -> Discord webhook called ONCE, status page shows DITERIMA
  const acceptRes = await fetch(`${base}/api/admin/submissions`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({
      id: regData.id,
      status: 'Diterima',
      decision_note: 'Silakan cek channel #verifikasi di Discord.'
    })
  });
  assert.equal(acceptRes.status, 200);
  const acceptJson = await acceptRes.json();
  assert.equal(acceptJson.submission.status, 'Diterima');
  assert.equal(acceptJson.discord.sent, true);
  assert.equal(discordRequests.length, 2);
  const embedStr = JSON.stringify(discordRequests[1]);
  assert.ok(embedStr.includes('Budi_RP'));
  assert.ok(embedStr.includes(regData.kode));
  assert.ok(embedStr.includes('DITERIMA'));
  assert.ok(!embedStr.includes('Arthur Pendragon')); // no nama_rp
  assert.ok(!embedStr.includes('081234567890')); // no kontak

  const stAccept = await (await fetch(`${base}/api/status?kode=${regData.kode}`)).json();
  assert.equal(stAccept.registration.status, 'Diterima');
  assert.equal(stAccept.registration.decision_note, 'Silakan cek channel #verifikasi di Discord.');

  // 9. Updating to the SAME status (Diterima) must NOT send duplicate Discord notification
  const acceptAgainRes = await fetch(`${base}/api/admin/submissions`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ id: regData.id, status: 'Diterima' })
  });
  assert.equal(acceptAgainRes.status, 200);
  assert.equal(discordRequests.length, 2);

  // 10. Discord failure must NOT break saving status Ditolak, and retry succeeds
  discordMode = 'fail';
  const rejectRes = await fetch(`${base}/api/admin/submissions`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({
      id: regData.id,
      status: 'Ditolak',
      decision_note: 'Jawaban metagaming perlu diperjelas.'
    })
  });
  assert.equal(rejectRes.status, 200);
  const rejectJson = await rejectRes.json();
  assert.equal(rejectJson.submission.status, 'Ditolak');
  assert.equal(rejectJson.discord.sent, false);
  assert.ok(rejectJson.submission.discord_error);

  const stReject = await (await fetch(`${base}/api/status?kode=${regData.kode}`)).json();
  assert.equal(stReject.registration.status, 'Ditolak');

  discordMode = 'ok';
  const retryRes = await fetch(`${base}/api/admin/submissions`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ id: regData.id, status: 'Ditolak', retry_discord: true })
  });
  assert.equal(retryRes.status, 200);
  const retryJson = await retryRes.json();
  assert.equal(retryJson.discord.sent, true);
  assert.equal(retryJson.submission.discord_error, null);

  // 10b. Admin enables AUTO ACC -> new submission auto-accepted & whitelist uses nama_mc (NOT nama_rp)
  const mockWlCommands = [];
  const mockPtero = http.createServer(async (req, res) => {
    if (req.url.endsWith('/resources')) {
      res.setHeader('Content-Type', 'application/json');
      res.statusCode = 200;
      res.end(JSON.stringify({ attributes: { current_state: 'running' } }));
      return;
    }
    if (req.url.endsWith('/command') && req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      mockWlCommands.push(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      res.statusCode = 204;
      res.end();
      return;
    }
    if (req.url.includes('/files/contents')) {
      res.setHeader('Content-Type', 'application/json');
      res.statusCode = 200;
      res.end(JSON.stringify([{ uuid: 'test', name: 'Raka_MC' }]));
      return;
    }
    res.statusCode = 404;
    res.end();
  });
  await new Promise((resolve) => mockPtero.listen(0, '127.0.0.1', resolve));
  const pteroAddr = mockPtero.address();
  process.env.WHITELIST_METHOD = 'api';
  process.env.PTERODACTYL_URL = `http://127.0.0.1:${pteroAddr.port}`;
  process.env.PTERODACTYL_API_KEY = 'ptlc_test_key';
  process.env.PTERODACTYL_SERVER_ID = 'srv12345';

  const enableAa = await fetch(`${base}/api/admin/auto-acc`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ enabled: true })
  });
  assert.equal(enableAa.status, 200);
  const enableAaJson = await enableAa.json();
  assert.equal(enableAaJson.enabled, true);
  assert.equal(enableAaJson.whitelist_method, 'api');

  const autoPayload = {
    nama_rp: 'Ksatria Raka',
    nama_mc: 'Raka_MC',
    username_discord: 'raka_dc',
    umur: '21',
    kontak: '089876543210',
    arti_rp: 'Bermain peran sesuai karakter.',
    arti_ic: 'Segala hal di dalam karakter.',
    arti_ooc: 'Segala hal di luar karakter.',
    alasan: 'Mau bangun kerajaan bersama teman.',
    jadwal: 'Siang dan malam',
    siap_ban: 'Setuju, saya bersedia',
    gk_gila_war: 'Setuju, saya bersedia',
    setuju_rules: true
  };
  const autoRegRes = await fetch(`${base}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(autoPayload)
  });
  assert.equal(autoRegRes.status, 201);
  const autoRegJson = await autoRegRes.json();
  assert.equal(autoRegJson.status, 'Diterima');
  assert.equal(mockWlCommands.length, 1);
  assert.equal(mockWlCommands[0].command, 'whitelist add Raka_MC');
  assert.ok(!mockWlCommands[0].command.includes('Ksatria'));

  // Disable AUTO ACC again so test DB stays clean
  const disableAa = await fetch(`${base}/api/admin/auto-acc`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ enabled: false })
  });
  assert.equal(disableAa.status, 200);
  assert.equal((await disableAa.json()).enabled, false);

  await new Promise((resolve) => mockPtero.close(resolve));
  await fetch(`${base}/api/admin/submissions`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ id: autoRegJson.id })
  });

  // 10c. Server Console tests (API mode & RCON mode, no secrets/logs leaked)
  const consoleCmds = [];
  const mockConsoleApi = http.createServer(async (req, res) => {
    if (req.url.endsWith('/resources')) {
      res.setHeader('Content-Type', 'application/json');
      res.statusCode = 200;
      res.end(JSON.stringify({ attributes: { current_state: 'running' } }));
      return;
    }
    if (req.url.endsWith('/command') && req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      consoleCmds.push(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      res.statusCode = 204;
      res.end();
      return;
    }
    res.statusCode = 404;
    res.end();
  });
  await new Promise((resolve) => mockConsoleApi.listen(0, '127.0.0.1', resolve));
  const cApiAddr = mockConsoleApi.address();
  process.env.WHITELIST_METHOD = 'api';
  process.env.PTERODACTYL_URL = `http://127.0.0.1:${cApiAddr.port}`;
  process.env.PTERODACTYL_API_KEY = 'ptlc_secret_console_test';
  process.env.PTERODACTYL_SERVER_ID = 'srv999';
  delete process.env.RCON_HOST;
  delete process.env.RCON_PORT;
  delete process.env.RCON_PASSWORD;

  const conStatusApi = await fetch(`${base}/api/admin/console`, { headers: { Cookie: cookieHeader } });
  assert.equal(conStatusApi.status, 200);
  const conStatusApiText = await conStatusApi.text();
  assert.ok(!conStatusApiText.includes('ptlc_secret_console_test'));
  const conStatusApiJson = JSON.parse(conStatusApiText);
  assert.equal(conStatusApiJson.connected, true);
  assert.equal(conStatusApiJson.method, 'api');

  // Reject empty & injection command
  const badCmd1 = await fetch(`${base}/api/admin/console`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ command: '   ' })
  });
  assert.equal(badCmd1.status, 400);
  await new Promise((r) => setTimeout(r, 650));
  const badCmd2 = await fetch(`${base}/api/admin/console`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ command: 'say hi\nstop' })
  });
  assert.equal(badCmd2.status, 400);

  await new Promise((r) => setTimeout(r, 650));
  // Valid API command (leading slash stripped cleanly)
  const okCmdApi = await fetch(`${base}/api/admin/console`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ command: '/say Halo Imperial' })
  });
  assert.equal(okCmdApi.status, 200);
  const okCmdApiText = await okCmdApi.text();
  assert.ok(!okCmdApiText.includes('ptlc_secret_console_test'));
  const okCmdApiJson = JSON.parse(okCmdApiText);
  assert.equal(okCmdApiJson.status, 'command_sent');
  assert.equal(okCmdApiJson.message, 'Command berhasil dikirim.');
  assert.equal(consoleCmds.length, 1);
  assert.equal(consoleCmds[0].command, 'say Halo Imperial');
  await new Promise((resolve) => mockConsoleApi.close(resolve));

  // Mock RCON TCP server test
  const rconReceived = [];
  const makeRconPkt = (id, type, body) => {
    const b = Buffer.from(body, 'utf8');
    const len = 4 + 4 + b.length + 2;
    const out = Buffer.alloc(4 + len);
    out.writeInt32LE(len, 0);
    out.writeInt32LE(id, 4);
    out.writeInt32LE(type, 8);
    b.copy(out, 12);
    out.writeInt16LE(0, 12 + b.length);
    return out;
  };
  const mockRcon = net.createServer((sock) => {
    let buf = Buffer.alloc(0);
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 4) {
        const len = buf.readInt32LE(0);
        if (buf.length < 4 + len) break;
        const reqId = buf.readInt32LE(4);
        const type = buf.readInt32LE(8);
        const payload = buf.subarray(12, 4 + len - 2).toString('utf8');
        buf = buf.subarray(4 + len);
        if (type === 3) {
          sock.write(makeRconPkt(payload === 'rcon_secret_pw' ? reqId : -1, 2, ''));
        } else if (type === 2) {
          rconReceived.push(payload);
          sock.write(makeRconPkt(reqId, 0, 'RAW_SECRET_SERVER_OUTPUT'));
        }
      }
    });
  });
  await new Promise((resolve) => mockRcon.listen(0, '127.0.0.1', resolve));
  const rconAddr = mockRcon.address();
  delete process.env.PTERODACTYL_URL;
  delete process.env.PTERODACTYL_API_KEY;
  delete process.env.PTERODACTYL_SERVER_ID;
  process.env.WHITELIST_METHOD = 'rcon';
  process.env.RCON_HOST = '127.0.0.1';
  process.env.RCON_PORT = String(rconAddr.port);
  process.env.RCON_PASSWORD = 'rcon_secret_pw';

  await new Promise((r) => setTimeout(r, 700)); // respect min interval rate limit
  const conStatusRcon = await fetch(`${base}/api/admin/console`, { headers: { Cookie: cookieHeader } });
  const conStatusRconJson = await conStatusRcon.json();
  assert.equal(conStatusRconJson.connected, true);
  assert.equal(conStatusRconJson.method, 'rcon');

  const okCmdRcon = await fetch(`${base}/api/admin/console`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ command: 'time set day' })
  });
  assert.equal(okCmdRcon.status, 200);
  const okCmdRconText = await okCmdRcon.text();
  assert.ok(!okCmdRconText.includes('rcon_secret_pw'));
  assert.ok(!okCmdRconText.includes('RAW_SECRET_SERVER_OUTPUT'));
  const okCmdRconJson = JSON.parse(okCmdRconText);
  assert.equal(okCmdRconJson.status, 'command_sent');
  assert.equal(okCmdRconJson.method, 'rcon');
  assert.deepEqual(rconReceived, ['time set day']);
  await new Promise((resolve) => mockRcon.close(resolve));

  // 11. Delete & logout
  const delRes = await fetch(`${base}/api/admin/submissions`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ id: regData.id })
  });
  assert.equal(delRes.status, 200);

  const logoutRes = await fetch(`${base}/api/admin/logout`, {
    method: 'POST',
    headers: { Cookie: cookieHeader }
  });
  assert.equal(logoutRes.status, 200);

  await new Promise((resolve) => server.close(resolve));
  await new Promise((resolve) => mockDiscord.close(resolve));
  console.log('ALL MODULAR, LIVE SERVER STATUS, STATUS CHECK, DISCORD WEBHOOK & E2E TESTS PASSED!');
} finally {
  if (fs.existsSync(tmpDb)) fs.unlinkSync(tmpDb);
}
