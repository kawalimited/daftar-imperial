-- Skema Database PostgreSQL untuk Imperial Hardcore | Java Edition
-- Kompatibel dengan Neon PostgreSQL dan Vercel Postgres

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
  -- Kolom lama (nullable untuk kompatibilitas data historis)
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
  decision_source VARCHAR(16),
  decided_at TIMESTAMPTZ,
  last_notified_status VARCHAR(20),
  discord_notified_at TIMESTAMPTZ,
  discord_reg_notified_at TIMESTAMPTZ,
  discord_error TEXT,
  whitelist_status VARCHAR(24) CHECK (whitelist_status IN ('pending', 'command_sent', 'success', 'failed')),
  whitelist_method VARCHAR(10) CHECK (whitelist_method IN ('api', 'rcon')),
  whitelist_username VARCHAR(32),
  whitelist_attempts INTEGER NOT NULL DEFAULT 0,
  whitelist_error TEXT,
  whitelist_last_attempt_at TIMESTAMPTZ,
  whitelist_processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Migrasi aman untuk database yang sudah ada sebelumnya (tanpa menghapus data lama)
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS nama_rp VARCHAR(80);
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS username_discord VARCHAR(64);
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
CREATE INDEX IF NOT EXISTS idx_registrations_whitelist_status ON registrations (whitelist_status);

CREATE TABLE IF NOT EXISTS site_config (
  key VARCHAR(40) PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
