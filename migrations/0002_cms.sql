-- CMS expansion migration: site_config (Home, CV, Contact), hierarchical pages with owners,
-- photo/media uploads, and page-scoped blog posts.
-- Apply remotely with:
--   npx wrangler d1 execute www-personal-db --remote --file=migrations/0002_cms.sql

CREATE TABLE IF NOT EXISTS site_config (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pages (
  slug TEXT PRIMARY KEY,
  parent_slug TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  nav_label TEXT,
  show_in_nav INTEGER NOT NULL DEFAULT 0,
  nav_order INTEGER NOT NULL DEFAULT 100,
  cover_image TEXT,
  body_md TEXT NOT NULL DEFAULT '',
  gallery_json TEXT NOT NULL DEFAULT '[]',
  owner_id TEXT,
  owner_name TEXT,
  allow_comments INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'published',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pages_parent ON pages(parent_slug);
CREATE INDEX IF NOT EXISTS idx_pages_owner ON pages(owner_id);
CREATE INDEX IF NOT EXISTS idx_pages_nav ON pages(show_in_nav, nav_order);
CREATE INDEX IF NOT EXISTS idx_pages_status ON pages(status);

CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  data_base64 TEXT NOT NULL,
  caption TEXT,
  page_slug TEXT,
  uploaded_by TEXT NOT NULL,
  uploaded_by_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_media_page ON media(page_slug);
CREATE INDEX IF NOT EXISTS idx_media_uploader ON media(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_media_created ON media(created_at DESC);

ALTER TABLE posts ADD COLUMN page_slug TEXT;
CREATE INDEX IF NOT EXISTS idx_posts_page_slug ON posts(page_slug);

CREATE TABLE IF NOT EXISTS login_attempts (
  ip TEXT PRIMARY KEY,
  failed_count INTEGER NOT NULL DEFAULT 0,
  first_failed_at TEXT NOT NULL,
  locked_until TEXT
);

CREATE TABLE IF NOT EXISTS magic_links (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  return_to TEXT NOT NULL DEFAULT '/',
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_magic_links_expires ON magic_links(expires_at);
