import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.mjs';

const tmpDb = path.join(os.tmpdir(), `ih-e2e-${Date.now()}.json`);
process.env.LOCAL_DB_PATH = tmpDb;
process.env.ADMIN_PASSWORD = 'TestPasswordImperial!99';
process.env.AUTH_SECRET = '0123456789abcdef0123456789abcdef';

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

  // 3. Form validation rejects incomplete payload
  const badReg = await fetch(`${base}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nama_irl: 'Budi' })
  });
  assert.equal(badReg.status, 400);

  // 4. Valid registration succeeds & returns IH-XXXXXX code
  const validPayload = {
    nama_irl: 'Budi Santoso',
    nama_mc: 'Budi_RP',
    versi: 'Java 1.21.4',
    umur: '19',
    kontak: 'budi#1234',
    pengalaman: 'Pernah 1 server',
    voice: 'Ya, tersedia dan bersedia',
    arti_rp: 'Memerankan karakter sesuai cerita dunia.',
    arti_ooc: 'IC di dalam karakter, OOC di luar karakter.',
    arti_ic: 'Memakai info OOC untuk keuntungan IC, contoh lihat stream musuh.',
    situasi_kalah: 'Menerima konsekuensi RP dengan sportif.',
    situasi_info: 'Mengabaikan info tersebut karena karakter tidak tahu.',
    karakter: 'Pedagang keliling dari desa utara yang ingin membuka toko.',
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
  assert.equal(stBaru.registration.nama_irl, undefined);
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
  assert.equal(discordRequests.length, 1);
  const embedStr = JSON.stringify(discordRequests[0]);
  assert.ok(embedStr.includes('Budi_RP'));
  assert.ok(embedStr.includes(regData.kode));
  assert.ok(embedStr.includes('DITERIMA'));
  assert.ok(!embedStr.includes('Budi Santoso')); // no nama_irl
  assert.ok(!embedStr.includes('budi#1234')); // no kontak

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
  assert.equal(discordRequests.length, 1);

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
