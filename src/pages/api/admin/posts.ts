import type { APIRoute } from 'astro';
import { authJsonResponse, canPublish, isAdmin, requireAuth, type AuthEnv } from '../../../lib/auth';
import { canUserManagePageSlug, listOwnedPages, normalizePagePath } from '../../../lib/cms';
import { recordAudit, toSlug, type PostRecord } from '../../../lib/db';

export const prerender = false;

interface PostPayload {
  slug?: unknown;
  title?: unknown;
  description?: unknown;
  topicSlug?: unknown;
  pageSlug?: unknown;
  category?: unknown;
  coverImage?: unknown;
  readTime?: unknown;
  bodyMd?: unknown;
  callout?: unknown;
  askPrompt?: unknown;
  status?: unknown;
  pubDate?: unknown;
}

function estimateReadTime(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.round(words / 220));
  return `${mins} min read`;
}

function sanitizeImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) return null;
  if (trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

export const GET: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  if (canPublish(auth.user.role)) {
    const res = await env.DB.prepare('SELECT * FROM posts ORDER BY updated_at DESC LIMIT 150').all<PostRecord>();
    return authJsonResponse({ ok: true, posts: res.results || [] });
  }

  const owned = await listOwnedPages(env.DB, auth.user.id);
  if (owned.length === 0) {
    return authJsonResponse({ ok: false, message: 'Publisher, Admin, or Page Owner role required.' }, 403);
  }
  const res = await env.DB.prepare('SELECT * FROM posts WHERE author_id = ? ORDER BY updated_at DESC LIMIT 100')
    .bind(auth.user.id)
    .all<PostRecord>();
  return authJsonResponse({ ok: true, posts: res.results || [] });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const body = (await request.json().catch(() => null)) as PostPayload | null;
  if (!body) return authJsonResponse({ ok: false, message: 'Invalid request body.' }, 400);

  const isStaff = canPublish(auth.user.role);
  const ownedPages = await listOwnedPages(db, auth.user.id);
  const ownedSlugs = new Set(ownedPages.map((p) => p.slug));

  const pageSlug =
    typeof body.pageSlug === 'string' && body.pageSlug.trim()
      ? normalizePagePath(body.pageSlug)
      : null;

  if (!isStaff) {
    if (ownedSlugs.size === 0) {
      return authJsonResponse({ ok: false, message: 'Publisher, Admin, or Page Owner role required.' }, 403);
    }
    if (!pageSlug || !canUserManagePageSlug(auth.user, pageSlug, ownedSlugs)) {
      return authJsonResponse(
        { ok: false, message: 'Page owners must attach blog posts to one of their owned pages.' },
        403
      );
    }
  }

  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 300) : '';
  const rawSlug = typeof body.slug === 'string' && body.slug.trim() ? body.slug.trim() : title;
  const slug = toSlug(rawSlug);
  const topicSlug =
    typeof body.topicSlug === 'string' && body.topicSlug.trim()
      ? toSlug(body.topicSlug)
      : 'field-notes-and-essays';
  const category =
    typeof body.category === 'string' && body.category.trim()
      ? body.category.trim().slice(0, 48)
      : 'Field Note';
  const bodyMd = typeof body.bodyMd === 'string' ? body.bodyMd.trim().slice(0, 80000) : '';
  const readTime =
    typeof body.readTime === 'string' && body.readTime.trim()
      ? body.readTime.trim().slice(0, 32)
      : estimateReadTime(bodyMd);
  const coverImage = sanitizeImageUrl(body.coverImage);
  const callout =
    typeof body.callout === 'string' && body.callout.trim() ? body.callout.trim().slice(0, 500) : null;
  const askPrompt =
    typeof body.askPrompt === 'string' && body.askPrompt.trim() ? body.askPrompt.trim().slice(0, 240) : null;
  const status: 'draft' | 'published' = body.status === 'draft' ? 'draft' : 'published';
  const pubDate =
    typeof body.pubDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.pubDate.trim())
      ? body.pubDate.trim()
      : new Date().toISOString().slice(0, 10);

  if (title.length < 3) {
    return authJsonResponse({ ok: false, message: 'Title must be at least 3 characters.' }, 400);
  }
  if (description.length < 10) {
    return authJsonResponse({ ok: false, message: 'Summary must be at least 10 characters.' }, 400);
  }
  if (slug.length < 2) {
    return authJsonResponse({ ok: false, message: 'Valid slug is required.' }, 400);
  }
  if (bodyMd.length < 20) {
    return authJsonResponse({ ok: false, message: 'Article body must be at least 20 characters.' }, 400);
  }

  const now = new Date().toISOString();
  const existing = await db.prepare('SELECT * FROM posts WHERE slug = ?').bind(slug).first<PostRecord>();

  if (existing) {
    if (!isStaff && existing.author_id !== auth.user.id) {
      return authJsonResponse({ ok: false, message: 'You can only edit posts you authored.' }, 403);
    }
    await db
      .prepare(
        `UPDATE posts
         SET title = ?,
             description = ?,
             topic_slug = ?,
             page_slug = ?,
             category = ?,
             cover_image = ?,
             read_time = ?,
             body_md = ?,
             callout = ?,
             ask_prompt = ?,
             status = ?,
             pub_date = ?,
             updated_at = ?
         WHERE slug = ?`
      )
      .bind(
        title,
        description,
        topicSlug,
        pageSlug,
        category,
        coverImage,
        readTime,
        bodyMd,
        callout,
        askPrompt,
        status,
        pubDate,
        now,
        slug
      )
      .run();

    await recordAudit(db, auth.user, 'post.update', 'post', slug, `Updated "${title}" (${status})`);
    return authJsonResponse({
      ok: true,
      slug,
      url: `/blog/${slug}`,
      message: status === 'published' ? `Updated and published "${title}".` : `Saved draft "${title}".`,
    });
  }

  await db
    .prepare(
      `INSERT INTO posts (
        slug, title, description, topic_slug, page_slug, category, cover_image, read_time,
        body_md, callout, ask_prompt, status, author_id, author_name, pub_date, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      slug,
      title,
      description,
      topicSlug,
      pageSlug,
      category,
      coverImage,
      readTime,
      bodyMd,
      callout,
      askPrompt,
      status,
      auth.user.id,
      auth.user.name,
      pubDate,
      now,
      now
    )
    .run();

  await recordAudit(db, auth.user, 'post.create', 'post', slug, `Published "${title}" (${status})`);
  return authJsonResponse({
    ok: true,
    slug,
    url: `/blog/${slug}`,
    message: status === 'published' ? `Published "${title}".` : `Saved draft "${title}".`,
  });
};

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const slug = (url.searchParams.get('slug') || '').trim().toLowerCase();
  if (!slug) return authJsonResponse({ ok: false, message: 'Missing post slug.' }, 400);

  const existing = await db.prepare('SELECT * FROM posts WHERE slug = ?').bind(slug).first<PostRecord>();
  if (!existing) return authJsonResponse({ ok: false, message: 'Post not found.' }, 404);

  if (!isAdmin(auth.user.role) && !canPublish(auth.user.role) && existing.author_id !== auth.user.id) {
    return authJsonResponse({ ok: false, message: 'You can only delete posts you authored.' }, 403);
  }

  await db.prepare('DELETE FROM posts WHERE slug = ?').bind(slug).run();
  await recordAudit(db, auth.user, 'post.delete', 'post', slug, `Deleted "${existing.title}"`);
  return authJsonResponse({ ok: true, message: `Deleted "${existing.title}".` });
};
