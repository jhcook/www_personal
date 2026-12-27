import type { APIRoute } from 'astro';
import { authJsonResponse, canPublish, requireRole, type AuthEnv } from '../../../lib/auth';
import { listTopics, recordAudit, toSlug, type TopicRecord } from '../../../lib/db';

export const prerender = false;

interface TopicPayload {
  name?: unknown;
  slug?: unknown;
  description?: unknown;
  sortOrder?: unknown;
}

export const GET: APIRoute = async ({ locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const topics = await listTopics(env.DB);
  return authJsonResponse({ ok: true, topics });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireRole(request, env, canPublish, 'Publisher or Admin role required.');
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) {
    return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);
  }

  const body = (await request.json().catch(() => null)) as TopicPayload | null;
  if (!body) {
    return authJsonResponse({ ok: false, message: 'Invalid request body.' }, 400);
  }

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 64) : '';
  const rawSlug = typeof body.slug === 'string' && body.slug.trim() ? body.slug.trim() : name;
  const slug = toSlug(rawSlug);
  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 200) : '';
  const sortOrder =
    typeof body.sortOrder === 'number' && Number.isFinite(body.sortOrder)
      ? Math.max(0, Math.min(999, Math.round(body.sortOrder)))
      : 100;

  if (name.length < 2 || slug.length < 2) {
    return authJsonResponse({ ok: false, message: 'Topic name must be at least 2 characters.' }, 400);
  }

  const now = new Date().toISOString();
  const existing = await db.prepare('SELECT * FROM topics WHERE slug = ?').bind(slug).first<TopicRecord>();

  if (existing) {
    await db
      .prepare('UPDATE topics SET name = ?, description = ?, sort_order = ? WHERE slug = ?')
      .bind(name, description, sortOrder, slug)
      .run();
    await recordAudit(db, auth.user, 'topic.update', 'topic', slug, `Updated topic "${name}"`);
    return authJsonResponse({ ok: true, slug, message: `Updated topic "${name}".` });
  }

  await db
    .prepare(
      `INSERT INTO topics (slug, name, description, sort_order, is_builtin, created_by, created_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)`
    )
    .bind(slug, name, description, sortOrder, auth.user.id, now)
    .run();

  await recordAudit(db, auth.user, 'topic.create', 'topic', slug, `Created topic "${name}"`);
  return authJsonResponse({ ok: true, slug, message: `Created topic "${name}".` });
};

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireRole(request, env, canPublish, 'Publisher or Admin role required.');
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) {
    return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);
  }

  const slug = (url.searchParams.get('slug') || '').trim().toLowerCase();
  if (!slug) {
    return authJsonResponse({ ok: false, message: 'Missing topic slug.' }, 400);
  }

  const existing = await db.prepare('SELECT * FROM topics WHERE slug = ?').bind(slug).first<TopicRecord>();
  if (!existing) {
    return authJsonResponse({ ok: false, message: 'Topic not found.' }, 404);
  }
  if (existing.is_builtin) {
    return authJsonResponse({ ok: false, message: 'Built-in topics cannot be deleted.' }, 400);
  }

  await db.prepare('DELETE FROM topics WHERE slug = ?').bind(slug).run();
  await recordAudit(db, auth.user, 'topic.delete', 'topic', slug, `Deleted topic "${existing.name}"`);
  return authJsonResponse({ ok: true, message: `Deleted topic "${existing.name}".` });
};
