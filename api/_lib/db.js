import fs from 'node:fs';
import path from 'node:path';

let poolPromise = null;
let schemaReady = false;

async function getPool() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL environment variable is not configured.');
  }
  if (!poolPromise) {
    poolPromise = (async () => {
      const { default: pg } = await import('pg');
      const { Pool } = pg;
      const useSsl =
        process.env.DATABASE_URL.includes('sslmode=require') ||
        process.env.VERCEL === '1' ||
        process.env.NODE_ENV === 'production';
      return new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
        max: 5
      });
    })();
  }
  const pool = await poolPromise;
  if (!schemaReady) {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS registrations (
        id BIGSERIAL PRIMARY KEY,
        kode VARCHAR(16) NOT NULL UNIQUE,
        status VARCHAR(20) NOT NULL DEFAULT 'Baru' CHECK (status IN ('Baru', 'Diterima', 'Ditolak')),
        nama_rp VARCHAR(80),
        nama_mc VARCHAR(32) NOT NULL,
        username_discord VARCHAR(64),
        umur INTEGER NOT NULL CHECK (umur >= 13 AND umur <= 99),
        kontak VARCHAR(100) NOT NULL,
        alasan TEXT NOT NULL,
        jadwal VARCHAR(80) NOT NULL,
        siap_ban VARCHAR(40) NOT NULL,
        gk_gila_war VARCHAR(40) NOT NULL,
        nama_irl VARCHAR(80),
        versi VARCHAR(40),
        pengalaman VARCHAR(100),
        voice VARCHAR(100),
        arti_rp TEXT,
        arti_ooc TEXT,
        arti_ic TEXT,
        situasi_kalah TEXT,
        situasi_info TEXT,
        karakter TEXT,
        decision_note TEXT NOT NULL DEFAULT '',
        last_notified_status VARCHAR(20),
        discord_notified_at TIMESTAMPTZ,
        discord_error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS nama_rp VARCHAR(80);
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS username_discord VARCHAR(64);
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS nama_irl VARCHAR(80);
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS versi VARCHAR(40);
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS pengalaman VARCHAR(100);
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS voice VARCHAR(100);
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS arti_rp TEXT;
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS arti_ooc TEXT;
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS arti_ic TEXT;
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS situasi_kalah TEXT;
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS situasi_info TEXT;
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS karakter TEXT;
      ALTER TABLE registrations ALTER COLUMN nama_irl DROP NOT NULL;
      ALTER TABLE registrations ALTER COLUMN versi DROP NOT NULL;
      ALTER TABLE registrations ALTER COLUMN pengalaman DROP NOT NULL;
      ALTER TABLE registrations ALTER COLUMN voice DROP NOT NULL;
      ALTER TABLE registrations ALTER COLUMN arti_rp DROP NOT NULL;
      ALTER TABLE registrations ALTER COLUMN arti_ooc DROP NOT NULL;
      ALTER TABLE registrations ALTER COLUMN arti_ic DROP NOT NULL;
      ALTER TABLE registrations ALTER COLUMN situasi_kalah DROP NOT NULL;
      ALTER TABLE registrations ALTER COLUMN situasi_info DROP NOT NULL;
      ALTER TABLE registrations ALTER COLUMN karakter DROP NOT NULL;
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS decision_note TEXT NOT NULL DEFAULT '';
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS decision_source VARCHAR(16);
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS decided_at TIMESTAMPTZ;
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS last_notified_status VARCHAR(20);
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS discord_notified_at TIMESTAMPTZ;
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS discord_reg_notified_at TIMESTAMPTZ;
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS discord_error TEXT;
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS whitelist_status VARCHAR(24);
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS whitelist_method VARCHAR(10);
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS whitelist_username VARCHAR(32);
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS whitelist_attempts INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS whitelist_error TEXT;
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS whitelist_last_attempt_at TIMESTAMPTZ;
      ALTER TABLE registrations ADD COLUMN IF NOT EXISTS whitelist_processed_at TIMESTAMPTZ;
      CREATE INDEX IF NOT EXISTS idx_registrations_created_at ON registrations (created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_registrations_status ON registrations (status);
      CREATE INDEX IF NOT EXISTS idx_registrations_kode ON registrations (kode);
      CREATE TABLE IF NOT EXISTS site_config (
        key VARCHAR(40) PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    schemaReady = true;
  }
  return pool;
}

function isLocalTestDb() {
  return !process.env.DATABASE_URL && Boolean(process.env.LOCAL_DB_PATH);
}

function readLocalDb() {
  const filePath = path.resolve(process.env.LOCAL_DB_PATH);
  if (!fs.existsSync(filePath)) {
    return { nextId: 1, registrations: [], site_config: {} };
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeLocalDb(db) {
  const filePath = path.resolve(process.env.LOCAL_DB_PATH);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(db, null, 2), 'utf8');
}

export async function insertRegistration(record) {
  if (isLocalTestDb()) {
    const db = readLocalDb();
    const now = new Date().toISOString();
    const item = {
      id: String(db.nextId++),
      kode: record.kode,
      status: 'Baru',
      decision_note: '',
      decision_source: null,
      decided_at: null,
      last_notified_status: null,
      discord_notified_at: null,
      discord_reg_notified_at: null,
      discord_error: null,
      whitelist_status: null,
      whitelist_method: null,
      whitelist_username: null,
      whitelist_attempts: 0,
      whitelist_error: null,
      whitelist_last_attempt_at: null,
      whitelist_processed_at: null,
      ...record,
      created_at: now,
      updated_at: now
    };
    db.registrations.unshift(item);
    writeLocalDb(db);
    return item;
  }

  const pool = await getPool();
  const { rows } = await pool.query(
    `INSERT INTO registrations (
      kode, status, nama_rp, nama_mc, username_discord, umur, kontak,
      arti_rp, arti_ic, arti_ooc,
      alasan, jadwal, siap_ban, gk_gila_war
    ) VALUES (
      $1, 'Baru', $2, $3, $4, $5, $6,
      $7, $8, $9,
      $10, $11, $12, $13
    ) RETURNING id, kode, status, created_at`,
    [
      record.kode,
      record.nama_rp,
      record.nama_mc,
      record.username_discord,
      record.umur,
      record.kontak,
      record.arti_rp,
      record.arti_ic,
      record.arti_ooc,
      record.alasan,
      record.jadwal,
      record.siap_ban,
      record.gk_gila_war
    ]
  );
  return rows[0];
}

export async function getRegistrationStatusByCode(kode) {
  const normalized = String(kode || '').trim().toUpperCase();
  if (isLocalTestDb()) {
    const db = readLocalDb();
    const found = db.registrations.find((r) => String(r.kode).toUpperCase() === normalized);
    if (!found) return null;
    return {
      kode: found.kode,
      nama_mc: found.nama_mc,
      status: found.status,
      decision_note: found.decision_note || '',
      created_at: found.created_at,
      updated_at: found.updated_at
    };
  }

  const pool = await getPool();
  const { rows } = await pool.query(
    `SELECT kode, nama_mc, status, COALESCE(decision_note, '') AS decision_note, created_at, updated_at
     FROM registrations
     WHERE UPPER(kode) = $1
     LIMIT 1`,
    [normalized]
  );
  return rows[0] || null;
}

export async function getRegistrationById(id) {
  if (isLocalTestDb()) {
    const db = readLocalDb();
    return db.registrations.find((r) => String(r.id) === String(id)) || null;
  }

  const pool = await getPool();
  const { rows } = await pool.query(
    `SELECT id::text, kode, status, nama_mc, COALESCE(decision_note, '') AS decision_note,
            last_notified_status, discord_notified_at, discord_error,
            decision_source, decided_at,
           whitelist_status, whitelist_method, whitelist_username,
            COALESCE(whitelist_attempts, 0) AS whitelist_attempts,
            whitelist_error, whitelist_last_attempt_at, whitelist_processed_at,
            created_at, updated_at
     FROM registrations
     WHERE id = $1
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

export async function listRegistrations({ status, q } = {}) {
  if (isLocalTestDb()) {
    const db = readLocalDb();
    let list = [...db.registrations];
    if (status && status !== 'Semua') {
      list = list.filter((r) => r.status === status);
    }
    if (q) {
      const needle = q.toLowerCase();
      list = list.filter((r) => JSON.stringify(r).toLowerCase().includes(needle));
    }
    return list;
  }

  const pool = await getPool();
  const where = [];
  const params = [];
  if (status && status !== 'Semua') {
    params.push(status);
    where.push(`status = $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    where.push(`(
      nama_rp ILIKE $${params.length}
      OR nama_irl ILIKE $${params.length}
      OR nama_mc ILIKE $${params.length}
      OR username_discord ILIKE $${params.length}
      OR kontak ILIKE $${params.length}
      OR kode ILIKE $${params.length}
      OR karakter ILIKE $${params.length}
      OR alasan ILIKE $${params.length}
    )`);
  }
  const sql = `
    SELECT id::text, kode, status, nama_rp, nama_mc, username_discord, umur, kontak,
           alasan, jadwal, siap_ban, gk_gila_war,
           nama_irl, versi, pengalaman, voice, arti_rp, arti_ooc, arti_ic,
           situasi_kalah, situasi_info, karakter,
           COALESCE(decision_note, '') AS decision_note,
           last_notified_status, discord_notified_at, discord_error,
           decision_source, decided_at,
           whitelist_status, whitelist_method, whitelist_username,
           COALESCE(whitelist_attempts, 0) AS whitelist_attempts,
           whitelist_error, whitelist_last_attempt_at, whitelist_processed_at,
           created_at, updated_at
    FROM registrations
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY created_at DESC
    LIMIT 500
  `;
  const { rows } = await pool.query(sql, params);
  return rows;
}

export async function updateRegistrationStatus(id, status, decisionNote, decisionSource = 'manual') {
  const hasNote = typeof decisionNote === 'string';
  const cleanNote = hasNote ? decisionNote.trim().slice(0, 500) : null;
  const isDecided = status === 'Diterima' || status === 'Ditolak';
  const sourceVal = isDecided ? (decisionSource === 'auto' ? 'auto' : 'manual') : null;

  if (isLocalTestDb()) {
    const db = readLocalDb();
    const idx = db.registrations.findIndex((r) => String(r.id) === String(id));
    if (idx === -1) return null;
    const now = new Date().toISOString();
    db.registrations[idx].status = status;
    db.registrations[idx].decision_source = sourceVal;
    db.registrations[idx].decided_at = isDecided ? now : null;
    if (hasNote) db.registrations[idx].decision_note = cleanNote;
    db.registrations[idx].updated_at = now;
    writeLocalDb(db);
    return db.registrations[idx];
  }

  const pool = await getPool();
  const { rows } = await pool.query(
    `UPDATE registrations
     SET status = $1,
         decision_note = COALESCE($2, decision_note),
         decision_source = $4,
         decided_at = CASE WHEN $5 THEN NOW() ELSE NULL END,
         updated_at = NOW()
     WHERE id = $3
     RETURNING id::text, kode, status, nama_mc, COALESCE(decision_note, '') AS decision_note,
               last_notified_status, discord_notified_at, discord_error,
               decision_source, decided_at,
           whitelist_status, whitelist_method, whitelist_username,
               COALESCE(whitelist_attempts, 0) AS whitelist_attempts,
               whitelist_error, whitelist_last_attempt_at, whitelist_processed_at,
               updated_at`,
    [status, cleanNote, id, sourceVal, isDecided]
  );
  return rows[0] || null;
}


export async function claimNewRegistrationDiscordNotification(id) {
  if (isLocalTestDb()) {
    const db = readLocalDb();
    const idx = db.registrations.findIndex((r) => String(r.id) === String(id));
    if (idx === -1) return false;
    if (db.registrations[idx].discord_reg_notified_at) return false;
    db.registrations[idx].discord_reg_notified_at = new Date().toISOString();
    writeLocalDb(db);
    return true;
  }

  const pool = await getPool();
  const { rowCount } = await pool.query(
    `UPDATE registrations
     SET discord_reg_notified_at = NOW()
     WHERE id = $1 AND discord_reg_notified_at IS NULL`,
    [id]
  );
  return rowCount > 0;
}

export async function recordDiscordNotificationResult(id, { sent, status, error }) {
  if (isLocalTestDb()) {
    const db = readLocalDb();
    const idx = db.registrations.findIndex((r) => String(r.id) === String(id));
    if (idx === -1) return null;
    if (sent) {
      db.registrations[idx].last_notified_status = status;
      db.registrations[idx].discord_notified_at = new Date().toISOString();
      db.registrations[idx].discord_error = null;
    } else {
      db.registrations[idx].discord_error = error || 'Gagal mengirim notifikasi Discord.';
    }
    writeLocalDb(db);
    return db.registrations[idx];
  }

  const pool = await getPool();
  if (sent) {
    const { rows } = await pool.query(
      `UPDATE registrations
       SET last_notified_status = $1,
           discord_notified_at = NOW(),
           discord_error = NULL
       WHERE id = $2
       RETURNING id::text, kode, status, nama_mc, COALESCE(decision_note, '') AS decision_note,
                 last_notified_status, discord_notified_at, discord_error,
               decision_source, decided_at,
           whitelist_status, whitelist_method, whitelist_username,
               COALESCE(whitelist_attempts, 0) AS whitelist_attempts,
               whitelist_error, whitelist_last_attempt_at, whitelist_processed_at,
               updated_at`,
      [status, id]
    );
    return rows[0] || null;
  }

  const { rows } = await pool.query(
    `UPDATE registrations
     SET discord_error = $1
     WHERE id = $2
     RETURNING id::text, kode, status, nama_mc, COALESCE(decision_note, '') AS decision_note,
               last_notified_status, discord_notified_at, discord_error,
               decision_source, decided_at,
           whitelist_status, whitelist_method, whitelist_username,
               COALESCE(whitelist_attempts, 0) AS whitelist_attempts,
               whitelist_error, whitelist_last_attempt_at, whitelist_processed_at,
               updated_at`,
    [String(error || 'Gagal mengirim notifikasi Discord.').slice(0, 500), id]
  );
  return rows[0] || null;
}

export async function deleteRegistration(id) {
  if (isLocalTestDb()) {
    const db = readLocalDb();
    const idx = db.registrations.findIndex((r) => String(r.id) === String(id));
    if (idx === -1) return false;
    db.registrations.splice(idx, 1);
    writeLocalDb(db);
    return true;
  }

  const pool = await getPool();
  const { rowCount } = await pool.query('DELETE FROM registrations WHERE id = $1', [id]);
  return rowCount > 0;
}

export async function getSiteConfig() {
  if (isLocalTestDb()) {
    const db = readLocalDb();
    return db.site_config?.main || null;
  }

  const pool = await getPool();
  const { rows } = await pool.query("SELECT value FROM site_config WHERE key = 'main'");
  return rows[0]?.value || null;
}

export async function saveSiteConfig(configObj) {
  if (isLocalTestDb()) {
    const db = readLocalDb();
    db.site_config = db.site_config || {};
    db.site_config.main = configObj;
    writeLocalDb(db);
    return configObj;
  }

  const pool = await getPool();
  await pool.query(
    `INSERT INTO site_config (key, value, updated_at)
     VALUES ('main', $1::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [JSON.stringify(configObj)]
  );
  return configObj;
}

export async function markWhitelistPending(id, { method, username }) {
  const now = new Date().toISOString();
  if (isLocalTestDb()) {
    const db = readLocalDb();
    const idx = db.registrations.findIndex((r) => String(r.id) === String(id));
    if (idx === -1) return null;
    const rec = db.registrations[idx];
    rec.whitelist_status = 'pending';
    rec.whitelist_method = method || rec.whitelist_method || null;
    rec.whitelist_username = username || rec.nama_mc || null;
    rec.whitelist_attempts = Number(rec.whitelist_attempts || 0) + 1;
    rec.whitelist_error = null;
    rec.whitelist_last_attempt_at = now;
    writeLocalDb(db);
    return rec;
  }

  const pool = await getPool();
  const { rows } = await pool.query(
    `UPDATE registrations
     SET whitelist_status = 'pending',
         whitelist_method = COALESCE($1, whitelist_method),
         whitelist_username = COALESCE($2, nama_mc),
         whitelist_attempts = COALESCE(whitelist_attempts, 0) + 1,
         whitelist_error = NULL,
         whitelist_last_attempt_at = NOW()
     WHERE id = $3
     RETURNING id::text, kode, status, nama_mc, COALESCE(decision_note, '') AS decision_note,
               last_notified_status, discord_notified_at, discord_error,
               decision_source, decided_at,
           whitelist_status, whitelist_method, whitelist_username,
               COALESCE(whitelist_attempts, 0) AS whitelist_attempts,
               whitelist_error, whitelist_last_attempt_at, whitelist_processed_at,
               updated_at`,
    [method || null, username || null, id]
  );
  return rows[0] || null;
}

export async function recordWhitelistResult(id, { status, method, username, error }) {
  const now = new Date().toISOString();
  const cleanErr = error ? String(error).slice(0, 500) : null;
  if (isLocalTestDb()) {
    const db = readLocalDb();
    const idx = db.registrations.findIndex((r) => String(r.id) === String(id));
    if (idx === -1) return null;
    const rec = db.registrations[idx];
    rec.whitelist_status = status;
    rec.whitelist_method = method || rec.whitelist_method || null;
    rec.whitelist_username = username || rec.whitelist_username || rec.nama_mc || null;
    rec.whitelist_error = cleanErr;
    rec.whitelist_processed_at = now;
    writeLocalDb(db);
    return rec;
  }

  const pool = await getPool();
  const { rows } = await pool.query(
    `UPDATE registrations
     SET whitelist_status = $1,
         whitelist_method = COALESCE($2, whitelist_method),
         whitelist_username = COALESCE($3, whitelist_username, nama_mc),
         whitelist_error = $4,
         whitelist_processed_at = NOW()
     WHERE id = $5
     RETURNING id::text, kode, status, nama_mc, COALESCE(decision_note, '') AS decision_note,
               last_notified_status, discord_notified_at, discord_error,
               decision_source, decided_at,
           whitelist_status, whitelist_method, whitelist_username,
               COALESCE(whitelist_attempts, 0) AS whitelist_attempts,
               whitelist_error, whitelist_last_attempt_at, whitelist_processed_at,
               updated_at`,
    [status, method || null, username || null, cleanErr, id]
  );
  return rows[0] || null;
}

export async function getAutoAccSetting() {
  if (isLocalTestDb()) {
    const db = readLocalDb();
    const val = db.site_config?.auto_acc;
    return {
      enabled: Boolean(val?.enabled),
      updated_at: val?.updated_at || null
    };
  }

  const pool = await getPool();
  const { rows } = await pool.query("SELECT value FROM site_config WHERE key = 'auto_acc'");
  const val = rows[0]?.value;
  return {
    enabled: Boolean(val?.enabled),
    updated_at: val?.updated_at || null
  };
}

export async function saveAutoAccSetting(enabled) {
  const payload = {
    enabled: Boolean(enabled),
    updated_at: new Date().toISOString()
  };
  if (isLocalTestDb()) {
    const db = readLocalDb();
    db.site_config = db.site_config || {};
    db.site_config.auto_acc = payload;
    writeLocalDb(db);
    return payload;
  }

  const pool = await getPool();
  await pool.query(
    `INSERT INTO site_config (key, value, updated_at)
     VALUES ('auto_acc', $1::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [JSON.stringify(payload)]
  );
  return payload;
}

export async function hasDuplicateRegistration({ nama_mc, kontak, excludeId }) {
  const mc = String(nama_mc || '').trim().toLowerCase();
  const kt = String(kontak || '').trim().toLowerCase();
  if (!mc && !kt) return false;

  if (isLocalTestDb()) {
    const db = readLocalDb();
    return db.registrations.some((r) => {
      if (excludeId && String(r.id) === String(excludeId)) return false;
      const sameMc = mc && String(r.nama_mc || '').trim().toLowerCase() === mc;
      const sameKt = kt && String(r.kontak || '').trim().toLowerCase() === kt;
      return sameMc || sameKt;
    });
  }

  const pool = await getPool();
  const { rows } = await pool.query(
    `SELECT 1 FROM registrations
     WHERE id <> $1
       AND (LOWER(TRIM(nama_mc)) = $2 OR LOWER(TRIM(kontak)) = $3)
     LIMIT 1`,
    [excludeId, mc, kt]
  );
  return rows.length > 0;
}
