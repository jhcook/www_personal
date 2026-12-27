import type { APIRoute } from 'astro';
import { authJsonResponse, canPublish, requireRole, type AuthEnv } from '../../../lib/auth';
import { BUILTIN_GAME_SLUGS, recordAudit, toSlug, type GameRecord } from '../../../lib/db';

export const prerender = false;

interface GamePayload {
  slug?: unknown;
  title?: unknown;
  kicker?: unknown;
  description?: unknown;
  coverImage?: unknown;
  htmlBundle?: unknown;
  instructions?: unknown;
  status?: unknown;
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
  const auth = await requireRole(request, env, canPublish, 'Publisher or Admin role required.');
  if (!auth.ok) return auth.response;

  if (!env.DB) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);
  const res = await env.DB.prepare('SELECT * FROM games ORDER BY updated_at DESC LIMIT 100').all<GameRecord>();
  return authJsonResponse({ ok: true, games: res.results || [] });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireRole(request, env, canPublish, 'Publisher or Admin role required.');
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const body = (await request.json().catch(() => null)) as GamePayload | null;
  if (!body) return authJsonResponse({ ok: false, message: 'Invalid request body.' }, 400);

  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 80) : '';
  const rawSlug = typeof body.slug === 'string' && body.slug.trim() ? body.slug.trim() : title;
  const slug = toSlug(rawSlug);
  const kicker =
    typeof body.kicker === 'string' && body.kicker.trim()
      ? body.kicker.trim().toUpperCase().slice(0, 60)
      : 'ARCADE · PUBLISHER RELEASE';
  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 260) : '';
  const coverImage = sanitizeImageUrl(body.coverImage);
  const htmlBundle = typeof body.htmlBundle === 'string' ? body.htmlBundle.trim().slice(0, 200000) : '';
  const instructions =
    typeof body.instructions === 'string' && body.instructions.trim()
      ? body.instructions.trim().slice(0, 1200)
      : null;
  const status: 'draft' | 'published' = body.status === 'draft' ? 'draft' : 'published';

  if (title.length < 2) {
    return authJsonResponse({ ok: false, message: 'Game title must be at least 2 characters.' }, 400);
  }
  if (slug.length < 2) {
    return authJsonResponse({ ok: false, message: 'Valid slug is required.' }, 400);
  }
  if (BUILTIN_GAME_SLUGS.has(slug)) {
    return authJsonResponse(
      { ok: false, message: `"${slug}" is reserved by a built-in arcade game. Choose a different slug.` },
      400
    );
  }
  if (description.length < 8) {
    return authJsonResponse({ ok: false, message: 'Please provide a short game description.' }, 400);
  }
  if (htmlBundle.length < 30) {
    return authJsonResponse(
      { ok: false, message: 'Please provide the self-contained HTML/CSS/JS game bundle.' },
      400
    );
  }

  const now = new Date().toISOString();
  const existing = await db.prepare('SELECT * FROM games WHERE slug = ?').bind(slug).first<GameRecord>();

  if (existing) {
    await db
      .prepare(
        `UPDATE games
         SET title = ?,
             kicker = ?,
             description = ?,
             cover_image = ?,
             html_bundle = ?,
             instructions = ?,
             status = ?,
             updated_at = ?
         WHERE slug = ?`
      )
      .bind(title, kicker, description, coverImage, htmlBundle, instructions, status, now, slug)
      .run();

    await recordAudit(db, auth.user, 'game.update', 'game', slug, `Updated game "${title}" (${status})`);
    return authJsonResponse({
      ok: true,
      slug,
      url: `/games/${slug}`,
      message: status === 'published' ? `Updated and published "${title}".` : `Saved game draft "${title}".`,
    });
  }

  await db
    .prepare(
      `INSERT INTO games (
        slug, title, kicker, description, cover_image, html_bundle, instructions,
        status, author_id, author_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      slug,
      title,
      kicker,
      description,
      coverImage,
      htmlBundle,
      instructions,
      status,
      auth.user.id,
      auth.user.name,
      now,
      now
    )
    .run();

  await recordAudit(db, auth.user, 'game.create', 'game', slug, `Published game "${title}" (${status})`);
  return authJsonResponse({
    ok: true,
    slug,
    url: `/games/${slug}`,
    message: status === 'published' ? `Published "${title}" to the Arcade.` : `Saved game draft "${title}".`,
  });
};

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireRole(request, env, canPublish, 'Publisher or Admin role required.');
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const slug = (url.searchParams.get('slug') || '').trim().toLowerCase();
  if (!slug) return authJsonResponse({ ok: false, message: 'Missing game slug.' }, 400);

  const existing = await db.prepare('SELECT * FROM games WHERE slug = ?').bind(slug).first<GameRecord>();
  if (!existing) return authJsonResponse({ ok: false, message: 'Game not found.' }, 404);

  await db.prepare('DELETE FROM games WHERE slug = ?').bind(slug).run();
  await recordAudit(db, auth.user, 'game.delete', 'game', slug, `Deleted game "${existing.title}"`);
  return authJsonResponse({ ok: true, message: `Deleted "${existing.title}".` });
};
