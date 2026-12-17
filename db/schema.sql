-- Skema Database PostgreSQL untuk Imperial Hardcore | Java Edition
-- Kompatibel dengan Neon PostgreSQL dan Vercel Postgres

CREATE TABLE IF NOT EXISTS registrations (
  id BIGSERIAL PRIMARY KEY,
  kode VARCHAR(16) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'Baru' CHECK (status IN ('Baru', 'Diterima', 'Ditolak')),
  nama_irl VARCHAR(80) NOT NULL,
  nama_mc VARCHAR(32) NOT NULL,
  versi VARCHAR(40) NOT NULL,
  umur INTEGER NOT NULL CHECK (umur >= 13 AND umur <= 99),
  kontak VARCHAR(100) NOT NULL,
  pengalaman VARCHAR(100) NOT NULL,
  voice VARCHAR(100) NOT NULL,
  arti_rp TEXT NOT NULL,
  arti_ooc TEXT NOT NULL,
  arti_ic TEXT NOT NULL,
  situasi_kalah TEXT NOT NULL,
  situasi_info TEXT NOT NULL,
  karakter TEXT NOT NULL,
  alasan TEXT NOT NULL,
  jadwal VARCHAR(80) NOT NULL,
  siap_ban VARCHAR(40) NOT NULL,
  gk_gila_war VARCHAR(40) NOT NULL,
  decision_note TEXT NOT NULL DEFAULT '',
  decision_source VARCHAR(16),
  decided_at TIMESTAMPTZ,
  last_notified_status VARCHAR(20),
  discord_notified_at TIMESTAMPTZ,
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

-- Migrasi aman untuk database yang sudah ada sebelumnya
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS decision_note TEXT NOT NULL DEFAULT '';
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS decision_source VARCHAR(16);
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS decided_at TIMESTAMPTZ;
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS last_notified_status VARCHAR(20);
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS discord_notified_at TIMESTAMPTZ;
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
