-- مخطط قاعدة بيانات ختمتي الشهرية (D1 / SQLite)
-- مستخرج من قاعدة الإنتاج في 2026-12-13. لا يحتوي أي بيانات مستخدمين.
-- الاستخدام: npx wrangler d1 execute khatma-shahriya --remote --file=./schema.sql

CREATE TABLE _cf_KV (
        key TEXT PRIMARY KEY,
        value BLOB
      ) WITHOUT ROWID;

CREATE TABLE achievements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  khatma_id TEXT NOT NULL,
  day_id TEXT,
  kind TEXT NOT NULL,
  pages INTEGER NOT NULL DEFAULT 0,
  day_number INTEGER,
  card_key TEXT,
  created_at TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0, cert_sent_at TEXT,
  UNIQUE(khatma_id, day_id, kind)
);

CREATE TABLE auth_attempts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  ip TEXT,
  ok INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE bot_users (
  chat_id TEXT PRIMARY KEY,
  name TEXT,
  username TEXT,
  mushaf TEXT NOT NULL DEFAULT 'mad',
  rem_time TEXT DEFAULT '20:00',
  rem_enabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_seen_at TEXT
, rem_next INTEGER NOT NULL DEFAULT 0, last_rem_date TEXT, rem_used TEXT, rem_month TEXT);

CREATE TABLE "d1_migrations"(
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		name       TEXT UNIQUE,
		applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE identity_verifications (
  token TEXT PRIMARY KEY,
  user_id TEXT,
  tg_username TEXT NOT NULL,
  chat_id TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE khatma_days (
  id TEXT PRIMARY KEY,
  khatma_id TEXT NOT NULL,
  day_number INTEGER NOT NULL,
  hijri_date TEXT NOT NULL,
  greg_date TEXT NOT NULL,
  page_from INTEGER NOT NULL,
  page_to INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  completed_at TEXT, ayah_from_surah TEXT, ayah_from_num INTEGER, ayah_from_text TEXT, ayah_to_surah TEXT, ayah_to_num INTEGER, ayah_to_text TEXT, cert_issued_at TEXT,
  UNIQUE(khatma_id, day_number)
);

CREATE TABLE khatmas (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  hijri_year INTEGER NOT NULL,
  hijri_month INTEGER NOT NULL,
  month_name TEXT NOT NULL,
  days_count INTEGER NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  start_page INTEGER NOT NULL DEFAULT 1,
  end_page INTEGER NOT NULL DEFAULT 604,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  completed_at TEXT,
  UNIQUE(user_id, hijri_year, hijri_month)
);

CREATE TABLE msg_log (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  kind TEXT NOT NULL,
  dedupe_key TEXT UNIQUE,
  chat_id TEXT,
  message_id TEXT,
  status TEXT NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE password_resets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE push_subs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE reading_positions (user_id TEXT NOT NULL, day_id TEXT NOT NULL, mushaf TEXT NOT NULL, page INTEGER NOT NULL, updated_at TEXT, PRIMARY KEY (user_id, day_id, mushaf));

CREATE TABLE reminder_texts (id TEXT PRIMARY KEY, body TEXT NOT NULL, source TEXT, kind TEXT NOT NULL DEFAULT 'fadl');

CREATE TABLE reminders (
  user_id TEXT PRIMARY KEY,
  time_local TEXT NOT NULL DEFAULT '20:00',
  tz TEXT NOT NULL DEFAULT 'Africa/Cairo',
  enabled INTEGER NOT NULL DEFAULT 0,
  channel TEXT NOT NULL DEFAULT 'push',
  last_sent_date TEXT
, mode TEXT DEFAULT 'evening', skip_if_done INTEGER DEFAULT 1);

CREATE TABLE sanawi (
  user_id TEXT PRIMARY KEY,
  started_on TEXT NOT NULL,
  total_days INTEGER NOT NULL DEFAULT 365,
  tz TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE sanawi_days (user_id TEXT NOT NULL, day_index INTEGER NOT NULL, completed_at TEXT NOT NULL, PRIMARY KEY (user_id, day_index));

CREATE TABLE sanawi_reads (
  user_id TEXT NOT NULL,
  day_index INTEGER NOT NULL,
  pause_id INTEGER NOT NULL,
  read_at TEXT NOT NULL,
  PRIMARY KEY (user_id, pause_id)
);

CREATE TABLE session_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  user_id TEXT,
  reason TEXT NOT NULL,
  source TEXT,
  actor TEXT,
  at TEXT NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  user_agent TEXT
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE tadabbur_used (user_id TEXT NOT NULL, item_id INTEGER NOT NULL, juz INTEGER NOT NULL, used_at TEXT NOT NULL, PRIMARY KEY (user_id, item_id));

CREATE TABLE telegram_links (code TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT, expires_at TEXT);

CREATE TABLE tg_groups (chat_id TEXT PRIMARY KEY, title TEXT, username TEXT, type TEXT, first_seen TEXT, last_seen TEXT);

CREATE TABLE tg_posts (
  user_id TEXT NOT NULL,
  day_date TEXT NOT NULL,
  achievement_id TEXT,
  message_id TEXT,
  at TEXT NOT NULL,
  PRIMARY KEY (user_id, day_date)
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  phone TEXT,
  avatar_url TEXT,
  telegram_username TEXT,
  telegram_chat_id TEXT,
  password_hash TEXT,
  password_salt TEXT,
  google_sub TEXT UNIQUE,
  role TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL,
  last_login_at TEXT
, status TEXT NOT NULL DEFAULT 'active', tg_key TEXT, verified_at TEXT, gender TEXT, tz TEXT);

CREATE INDEX idx_ach_khatma_day ON achievements(khatma_id, day_id);

CREATE INDEX idx_ach_khatma_kind ON achievements(khatma_id, kind);

CREATE INDEX idx_ach_user ON achievements(user_id, created_at);

CREATE INDEX idx_ach_user_created ON achievements(user_id, created_at DESC);

CREATE INDEX idx_attempts_email ON auth_attempts(email, created_at);

CREATE INDEX idx_days_khatma ON khatma_days(khatma_id, day_number);

CREATE INDEX idx_days_khatma_day ON khatma_days(khatma_id, day_number);

CREATE INDEX idx_days_khatma_status ON khatma_days(khatma_id, status);

CREATE INDEX idx_identity_verif_tg ON identity_verifications(tg_username);

CREATE INDEX idx_khatmas_status ON khatmas(status, hijri_year, hijri_month);

CREATE INDEX idx_khatmas_user ON khatmas(user_id, status);

CREATE INDEX idx_msglog_created ON msg_log(created_at);

CREATE INDEX idx_push_user ON push_subs(user_id);

CREATE INDEX idx_resets_user ON password_resets(user_id, used);

CREATE INDEX idx_sanawi_reads_day ON sanawi_reads(user_id, day_index);

CREATE INDEX idx_session_audit_user ON session_audit(user_id, at);

CREATE INDEX idx_sessions_expires ON sessions(expires_at);

CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE INDEX idx_tadabbur_used_item ON tadabbur_used (item_id);

CREATE INDEX idx_users_email ON users(email);

CREATE INDEX idx_users_gender ON users(gender);

CREATE INDEX idx_users_phone ON users(phone);

CREATE INDEX idx_users_tgchat ON users(telegram_chat_id);

CREATE UNIQUE INDEX idx_users_tgkey ON users(tg_key) WHERE tg_key IS NOT NULL;

CREATE INDEX idx_users_tguser ON users(telegram_username);

-- ===== رحلتك مع سورة البقرة (أُضيفت 2026-12-15) =====
CREATE TABLE IF NOT EXISTS baqara (
  user_id TEXT PRIMARY KEY,
  started_on TEXT NOT NULL,
  streak INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  total_days INTEGER NOT NULL DEFAULT 0,
  last_done_date TEXT,
  asked_date TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS baqara_days (
  user_id TEXT NOT NULL,
  day_no INTEGER NOT NULL,
  done_date TEXT NOT NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'daily',
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, done_date)
);

CREATE TABLE IF NOT EXISTS baqara_misses (
  user_id TEXT NOT NULL,
  miss_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, miss_date)
);

CREATE TABLE IF NOT EXISTS baqara_reminders (
  user_id TEXT PRIMARY KEY,
  time_local TEXT NOT NULL DEFAULT '10:00',
  tz TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  last_sent_date TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_baqara_days_user ON baqara_days(user_id, day_no);
CREATE INDEX IF NOT EXISTS idx_baqara_misses_user ON baqara_misses(user_id, miss_date);
