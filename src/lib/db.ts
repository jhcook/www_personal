// Typed Cloudflare D1 helpers for users, topics, posts, games, comments, feedback, and audit logs.

export type UserRole = 'user' | 'moderator' | 'publisher' | 'admin';

export interface UserRecord {
  id: string;
  provider: string;
  provider_sub: string;
  email: string | null;
  name: string;
  avatar_url: string | null;
  role: UserRole;
  banned: number;
  ban_reason: string | null;
  banned_at: string | null;
  banned_by: string | null;
  created_at: string;
  last_login_at: string;
}

export interface TopicRecord {
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  is_builtin: number;
  created_by: string | null;
  created_at: string;
}

export interface PostRecord {
  slug: string;
  title: string;
  description: string;
  topic_slug: string;
  page_slug?: string | null;
  category: string;
  cover_image: string | null;
  read_time: string;
  body_md: string;
  callout: string | null;
  ask_prompt: string | null;
  status: 'draft' | 'published';
  author_id: string;
  author_name: string;
  pub_date: string;
  created_at: string;
  updated_at: string;
}

export interface GameRecord {
  slug: string;
  title: string;
  kicker: string;
  description: string;
  cover_image: string | null;
  html_bundle: string;
  instructions: string | null;
  status: 'draft' | 'published';
  author_id: string;
  author_name: string;
  created_at: string;
  updated_at: string;
}

export interface CommentRecord {
  id: string;
  slug: string;
  user_id: string;
  author_name: string;
  author_avatar: string | null;
  author_role: string;
  message: string;
  created_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
}

export interface FeedbackRecord {
  id: string;
  game: string;
  game_title: string;
  user_id: string;
  author_name: string;
  rating: number;
  tags_json: string;
  message: string;
  created_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
}

export interface AuditLogRecord {
  id: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string;
  details: string | null;
  created_at: string;
}

export const DEFAULT_TOPICS: TopicRecord[] = [
  {
    slug: 'field-notes-and-essays',
    name: 'Field Notes & Essays',
    description: 'Long-form essays and engineering notes from the field.',
    sort_order: 10,
    is_builtin: 1,
    created_by: 'system',
    created_at: '2026-12-26T00:00:00.000Z',
  },
  {
    slug: 'current-events',
    name: 'Current Events',
    description: 'Timely commentary on technology, policy, and industry shifts.',
    sort_order: 20,
    is_builtin: 1,
    created_by: 'system',
    created_at: '2026-12-26T00:00:00.000Z',
  },
  {
    slug: 'random-technical-confrontations',
    name: 'Random Technical Confrontations',
    description: 'Deep-dive debugging notes and battles with real-world systems.',
    sort_order: 30,
    is_builtin: 1,
    created_by: 'system',
    created_at: '2026-12-26T00:00:00.000Z',
  },
];

export const BUILTIN_GAME_SLUGS = new Set([
  'wordle',
  'wordle-solver',
  'hangman',
  'sudoku',
  'math-sprint',
  'world-quiz',
  'word-hive',
  'memory-match',
  'typing-test',
  '2048',
]);

export function toSlug(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

export function generateId(prefix = ''): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return prefix ? `${prefix}_${Date.now().toString(36)}_${hex}` : `${Date.now().toString(36)}-${hex}`;
}

export function parseAdminLists(env: { ADMIN_EMAILS?: string; ADMIN_USER_IDS?: string }) {
  const emails = new Set(
    (env.ADMIN_EMAILS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  const ids = new Set(
    (env.ADMIN_USER_IDS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  return { emails, ids };
}

export function isBootstrappedAdmin(
  env: { ADMIN_EMAILS?: string; ADMIN_USER_IDS?: string },
  userId: string,
  email: string | null | undefined
): boolean {
  const { emails, ids } = parseAdminLists(env);
  if (ids.has(userId)) return true;
  if (email && emails.has(email.trim().toLowerCase())) return true;
  return false;
}

export async function getUserById(db: D1Database | undefined, id: string): Promise<UserRecord | null> {
  if (!db) return null;
  try {
    const row = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRecord>();
    return row || null;
  } catch {
    return null;
  }
}

export async function upsertUser(
  db: D1Database | undefined,
  env: { ADMIN_EMAILS?: string; ADMIN_USER_IDS?: string },
  profile: {
    id: string;
    provider: string;
    providerSub: string;
    email: string | null;
    name: string;
    avatarUrl: string | null;
  }
): Promise<UserRecord> {
  const now = new Date().toISOString();
  const forceAdmin = isBootstrappedAdmin(env, profile.id, profile.email);

  if (!db) {
    return {
      id: profile.id,
      provider: profile.provider,
      provider_sub: profile.providerSub,
      email: profile.email,
      name: profile.name,
      avatar_url: profile.avatarUrl,
      role: forceAdmin ? 'admin' : 'user',
      banned: 0,
      ban_reason: null,
      banned_at: null,
      banned_by: null,
      created_at: now,
      last_login_at: now,
    };
  }

  const existing = await getUserById(db, profile.id);
  if (existing) {
    const nextRole: UserRole = forceAdmin ? 'admin' : existing.role;
    await db
      .prepare(
        `UPDATE users
         SET email = COALESCE(?, email),
             name = ?,
             avatar_url = COALESCE(?, avatar_url),
             role = ?,
             last_login_at = ?
         WHERE id = ?`
      )
      .bind(profile.email, profile.name, profile.avatarUrl, nextRole, now, profile.id)
      .run();
    return (await getUserById(db, profile.id)) || { ...existing, role: nextRole, last_login_at: now };
  }

  const initialRole: UserRole = forceAdmin ? 'admin' : 'user';
  await db
    .prepare(
      `INSERT INTO users (id, provider, provider_sub, email, name, avatar_url, role, banned, created_at, last_login_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    )
    .bind(
      profile.id,
      profile.provider,
      profile.providerSub,
      profile.email,
      profile.name,
      profile.avatarUrl,
      initialRole,
      now,
      now
    )
    .run();

  return (
    (await getUserById(db, profile.id)) || {
      id: profile.id,
      provider: profile.provider,
      provider_sub: profile.providerSub,
      email: profile.email,
      name: profile.name,
      avatar_url: profile.avatarUrl,
      role: initialRole,
      banned: 0,
      ban_reason: null,
      banned_at: null,
      banned_by: null,
      created_at: now,
      last_login_at: now,
    }
  );
}

export async function recordAudit(
  db: D1Database | undefined,
  actor: { id: string; name: string; role: UserRole },
  action: string,
  targetType: string,
  targetId: string,
  details?: string
): Promise<void> {
  if (!db) return;
  try {
    await db
      .prepare(
        `INSERT INTO audit_log (id, actor_id, actor_name, actor_role, action, target_type, target_id, details, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        generateId('aud'),
        actor.id,
        actor.name,
        actor.role,
        action,
        targetType,
        targetId,
        details || null,
        new Date().toISOString()
      )
      .run();
  } catch {
    // Do not fail primary action if audit table is unavailable
  }
}

export async function listTopics(db: D1Database | undefined): Promise<TopicRecord[]> {
  if (!db) return [...DEFAULT_TOPICS];
  try {
    const res = await db
      .prepare('SELECT * FROM topics ORDER BY sort_order ASC, name ASC')
      .all<TopicRecord>();
    const rows = res.results || [];
    if (rows.length === 0) return [...DEFAULT_TOPICS];

    // Ensure built-in defaults are always present even before seed
    const seen = new Set(rows.map((r) => r.slug));
    const merged = [...rows];
    for (const def of DEFAULT_TOPICS) {
      if (!seen.has(def.slug)) merged.push(def);
    }
    return merged.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  } catch {
    return [...DEFAULT_TOPICS];
  }
}

export async function listPublishedPosts(db: D1Database | undefined): Promise<PostRecord[]> {
  if (!db) return [];
  try {
    const res = await db
      .prepare("SELECT * FROM posts WHERE status = 'published' ORDER BY pub_date DESC, created_at DESC")
      .all<PostRecord>();
    return res.results || [];
  } catch {
    return [];
  }
}

export async function listPostsForPage(
  db: D1Database | undefined,
  pageSlug: string
): Promise<PostRecord[]> {
  if (!db) return [];
  try {
    const res = await db
      .prepare(
        "SELECT * FROM posts WHERE status = 'published' AND page_slug = ? ORDER BY pub_date DESC, created_at DESC"
      )
      .bind(pageSlug)
      .all<PostRecord>();
    return res.results || [];
  } catch {
    return [];
  }
}

export async function getPostBySlug(db: D1Database | undefined, slug: string): Promise<PostRecord | null> {
  if (!db) return null;
  try {
    const row = await db.prepare('SELECT * FROM posts WHERE slug = ?').bind(slug).first<PostRecord>();
    return row || null;
  } catch {
    return null;
  }
}

export async function listPublishedGames(db: D1Database | undefined): Promise<GameRecord[]> {
  if (!db) return [];
  try {
    const res = await db
      .prepare("SELECT * FROM games WHERE status = 'published' ORDER BY created_at DESC")
      .all<GameRecord>();
    return res.results || [];
  } catch {
    return [];
  }
}

export async function getGameBySlug(db: D1Database | undefined, slug: string): Promise<GameRecord | null> {
  if (!db) return null;
  try {
    const row = await db.prepare('SELECT * FROM games WHERE slug = ?').bind(slug).first<GameRecord>();
    return row || null;
  } catch {
    return null;
  }
}
