-- Cloudflare D1 initial schema for www_personal
-- Apply remotely with:
--   npx wrangler d1 execute www-personal-db --remote --file=migrations/0001_init.sql
-- Apply locally with:
--   npx wrangler d1 execute www-personal-db --local --file=migrations/0001_init.sql

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  provider_sub TEXT NOT NULL,
  email TEXT,
  name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  banned INTEGER NOT NULL DEFAULT 0,
  ban_reason TEXT,
  banned_at TEXT,
  banned_by TEXT,
  created_at TEXT NOT NULL,
  last_login_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_banned ON users(banned);

CREATE TABLE IF NOT EXISTS topics (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 100,
  is_builtin INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL
);

INSERT OR IGNORE INTO topics (slug, name, description, sort_order, is_builtin, created_by, created_at)
VALUES
  ('field-notes-and-essays', 'Field Notes & Essays', 'Long-form essays and engineering notes from the field.', 10, 1, 'system', '2026-12-26T00:00:00.000Z'),
  ('current-events', 'Current Events', 'Timely commentary on technology, policy, and industry shifts.', 20, 1, 'system', '2026-12-26T00:00:00.000Z'),
  ('random-technical-confrontations', 'Random Technical Confrontations', 'Deep-dive debugging notes and battles with real-world systems.', 30, 1, 'system', '2026-12-26T00:00:00.000Z');

CREATE TABLE IF NOT EXISTS posts (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  topic_slug TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Field Note',
  cover_image TEXT,
  read_time TEXT NOT NULL DEFAULT '5 min read',
  body_md TEXT NOT NULL,
  callout TEXT,
  ask_prompt TEXT,
  status TEXT NOT NULL DEFAULT 'published',
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  pub_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_posts_status_pubdate ON posts(status, pub_date DESC);
CREATE INDEX IF NOT EXISTS idx_posts_topic_slug ON posts(topic_slug);

CREATE TABLE IF NOT EXISTS games (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kicker TEXT NOT NULL DEFAULT 'COMMUNITY ARCADE',
  description TEXT NOT NULL,
  cover_image TEXT,
  html_bundle TEXT NOT NULL,
  instructions TEXT,
  status TEXT NOT NULL DEFAULT 'published',
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_games_status_created ON games(status, created_at DESC);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  user_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_avatar TEXT,
  author_role TEXT NOT NULL DEFAULT 'user',
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  deleted_at TEXT,
  deleted_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_comments_slug_created ON comments(slug, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_comments_user_id ON comments(user_id);

CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  game TEXT NOT NULL,
  game_title TEXT NOT NULL,
  user_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  rating INTEGER NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  deleted_at TEXT,
  deleted_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_feedback_game_created ON feedback(game, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_user_id ON feedback(user_id);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC);
