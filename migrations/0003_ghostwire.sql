-- Ghostwire colocated voice-interview and editorial studio tables for www_personal
-- Apply remotely with:
--   npx wrangler d1 execute www-personal-db --remote --file=migrations/0003_ghostwire.sql
-- Apply locally with:
--   npx wrangler d1 execute www-personal-db --local --file=migrations/0003_ghostwire.sql

CREATE TABLE IF NOT EXISTS ghostwire_engagements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  topic TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT '',
  topic_slug TEXT NOT NULL DEFAULT 'field-notes-and-essays',
  category TEXT NOT NULL DEFAULT 'Field Note',
  persona TEXT NOT NULL DEFAULT 'blogger',
  stage TEXT NOT NULL DEFAULT 'idea',
  research_notes TEXT NOT NULL DEFAULT '[]',
  questions_json TEXT NOT NULL DEFAULT '[]',
  transcript_json TEXT NOT NULL DEFAULT '[]',
  latest_draft TEXT NOT NULL DEFAULT '',
  cover_image TEXT,
  cover_prompt TEXT,
  published_slug TEXT,
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_gw_engagements_updated ON ghostwire_engagements(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_gw_engagements_stage ON ghostwire_engagements(stage);
