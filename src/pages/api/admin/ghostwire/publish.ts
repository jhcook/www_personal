import type { APIRoute } from 'astro';
import { authJsonResponse, canPublish, requireAuth, type AuthEnv } from '../../../../lib/auth';
import { recordAudit, toSlug, type PostRecord } from '../../../../lib/db';
import type { GhostwireEngagement } from '../../../../lib/ghostwire';

export const prerender = false;

function estimateReadTime(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.round(words / 220));
  return `${mins} min read`;
}

function deriveSummary(markdown: string, fallback: string): string {
  const lines = markdown
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('>') && !l.startsWith('- '));
  const raw = (lines[0] || fallback || '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`]/g, '');
  return raw.slice(0, 260).trim() || fallback.slice(0, 260);
}

export const POST: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;
  if (!canPublish(auth.user.role)) {
    return authJsonResponse({ ok: false, message: 'Admin or Publisher role required.' }, 403);
  }
  if (!env.DB) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    slug?: string;
    title?: string;
    description?: string;
    topicSlug?: string;
    category?: string;
    coverImage?: string;
    bodyMd?: string;
    status?: 'draft' | 'published';
  } | null;

  const id = String(body?.id ?? '').trim();
  if (!id) return authJsonResponse({ ok: false, message: 'Missing engagement id.' }, 400);

  const row = await env.DB.prepare('SELECT * FROM ghostwire_engagements WHERE id = ?')
    .bind(id)
    .first<GhostwireEngagement>();
  if (!row) return authJsonResponse({ ok: false, message: 'Engagement not found.' }, 404);

  const title = (body?.title?.trim() || row.title).slice(0, 140);
  const bodyMd = (body?.bodyMd ?? row.latest_draft).trim().slice(0, 80000);
  if (bodyMd.length < 20) {
    return authJsonResponse({ ok: false, message: 'Generate or write a draft before publishing.' }, 400);
  }

  const slug = toSlug(body?.slug?.trim() || row.published_slug || title);
  const description = (body?.description?.trim() || deriveSummary(bodyMd, row.topic)).slice(0, 300);
  const topicSlug = toSlug(body?.topicSlug?.trim() || row.topic_slug || 'field-notes-and-essays');
  const category = (body?.category?.trim() || row.category || 'Field Note').slice(0, 48);
  const coverImage = (body?.coverImage?.trim() || row.cover_image || '').trim() || null;
  const status: 'draft' | 'published' = body?.status === 'draft' ? 'draft' : 'published';
  const readTime = estimateReadTime(bodyMd);
  const pubDate = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();

  const existing = await env.DB.prepare('SELECT slug FROM posts WHERE slug = ?')
    .bind(slug)
    .first<PostRecord>();

  if (existing) {
    await env.DB.prepare(
      `UPDATE posts
       SET title = ?, description = ?, topic_slug = ?, category = ?, cover_image = ?,
           read_time = ?, body_md = ?, status = ?, pub_date = ?, updated_at = ?
       WHERE slug = ?`
    )
      .bind(title, description, topicSlug, category, coverImage, readTime, bodyMd, status, pubDate, now, slug)
      .run();
  } else {
    await env.DB.prepare(
      `INSERT INTO posts (
        slug, title, description, topic_slug, page_slug, category, cover_image, read_time,
        body_md, callout, ask_prompt, status, author_id, author_name, pub_date, created_at, updated_at
      ) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        slug,
        title,
        description,
        topicSlug,
        category,
        coverImage,
        readTime,
        bodyMd,
        status,
        auth.user.id,
        auth.user.name,
        pubDate,
        now,
        now
      )
      .run();
  }

  await env.DB.prepare(
    `UPDATE ghostwire_engagements
     SET title = ?, topic_slug = ?, category = ?, cover_image = ?, latest_draft = ?,
         published_slug = ?, stage = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(title, topicSlug, category, coverImage, bodyMd, slug, status === 'published' ? 'published' : 'draft', now, id)
    .run();

  await recordAudit(
    env.DB,
    auth.user,
    'ghostwire.publish',
    'post',
    slug,
    `Published Ghostwire piece "${title}" to /blog/${slug} (${status})`
  );

  return authJsonResponse({
    ok: true,
    slug,
    url: `/blog/${slug}`,
    status,
    message: status === 'published' ? `Published "${title}" live to /blog/${slug}.` : `Saved draft "${title}".`,
  });
};
