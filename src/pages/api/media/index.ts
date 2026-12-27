import type { APIRoute } from 'astro';
import {
  authJsonResponse,
  canPublish,
  isAdmin,
  requireAuth,
  type AuthEnv,
} from '../../../lib/auth';
import {
  canUserManagePageSlug,
  listMediaSummaries,
  listOwnedPages,
  normalizePagePath,
  userOwnsAnyPage,
  type MediaSummary,
} from '../../../lib/cms';
import { generateId, recordAudit } from '../../../lib/db';

export const prerender = false;

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export const GET: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const isStaff = canPublish(auth.user.role);
  const ownsAny = isStaff ? true : await userOwnsAnyPage(db, auth.user.id);
  if (!ownsAny) {
    return authJsonResponse({ ok: false, message: 'Media library access requires publisher, admin, or page owner permissions.' }, 403);
  }

  const media = isStaff
    ? await listMediaSummaries(db)
    : await listMediaSummaries(db, { uploaderId: auth.user.id });

  return authJsonResponse({ ok: true, media });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const isStaff = canPublish(auth.user.role);
  const ownedPages = await listOwnedPages(db, auth.user.id);
  const ownedSlugs = new Set(ownedPages.map((p) => p.slug));

  if (!isStaff && ownedSlugs.size === 0) {
    return authJsonResponse(
      { ok: false, message: 'Only admins, publishers, or assigned page owners can upload pictures.' },
      403
    );
  }

  const form = await request.formData().catch(() => null);
  if (!form) {
    return authJsonResponse({ ok: false, message: 'Expected multipart form data.' }, 400);
  }

  const file = form.get('file');
  if (!(file instanceof File)) {
    return authJsonResponse({ ok: false, message: 'Please choose an image file to upload.' }, 400);
  }

  if (!ALLOWED_TYPES.has(file.type)) {
    return authJsonResponse(
      { ok: false, message: 'Unsupported image format. Use JPG, PNG, WebP, or GIF.' },
      400
    );
  }

  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return authJsonResponse(
      { ok: false, message: 'Image must be smaller than 2 MB.' },
      400
    );
  }

  const rawPageSlug = String(form.get('pageSlug') || '').trim();
  const pageSlug = rawPageSlug ? normalizePagePath(rawPageSlug) : null;
  if (pageSlug && !isStaff && !canUserManagePageSlug(auth.user, pageSlug, ownedSlugs)) {
    return authJsonResponse(
      { ok: false, message: 'You can only attach pictures to pages you own.' },
      403
    );
  }

  const caption = String(form.get('caption') || '').trim().slice(0, 200) || null;
  const filename = (file.name || 'image').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const dataBase64 = bytesToBase64(bytes);
  const id = generateId('img');
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO media (id, filename, content_type, size_bytes, data_base64, caption, page_slug, uploaded_by, uploaded_by_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      filename,
      file.type,
      file.size,
      dataBase64,
      caption,
      pageSlug,
      auth.user.id,
      auth.user.name,
      now
    )
    .run();

  await recordAudit(
    db,
    auth.user,
    'media.upload',
    'media',
    id,
    `Uploaded ${filename} (${Math.round(file.size / 1024)} KB)${pageSlug ? ` for /${pageSlug}` : ''}`
  );

  return authJsonResponse({
    ok: true,
    id,
    url: `/api/media/${id}`,
    filename,
    message: `Uploaded ${filename}.`,
  });
};

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const id = (url.searchParams.get('id') || '').trim();
  if (!id) return authJsonResponse({ ok: false, message: 'Missing media ID.' }, 400);

  const existing = await db
    .prepare(
      'SELECT id, filename, content_type, size_bytes, caption, page_slug, uploaded_by, uploaded_by_name, created_at FROM media WHERE id = ?'
    )
    .bind(id)
    .first<MediaSummary>();
  if (!existing) return authJsonResponse({ ok: false, message: 'Image not found.' }, 404);

  if (!isAdmin(auth.user.role) && existing.uploaded_by !== auth.user.id) {
    return authJsonResponse({ ok: false, message: 'You can only delete images you uploaded.' }, 403);
  }

  await db.prepare('DELETE FROM media WHERE id = ?').bind(id).run();
  await recordAudit(db, auth.user, 'media.delete', 'media', id, `Deleted ${existing.filename}`);
  return authJsonResponse({ ok: true, message: `Deleted ${existing.filename}.` });
};
