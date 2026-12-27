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
  deriveParentSlug,
  getPageBySlug,
  isReservedPagePath,
  listAllPages,
  listOwnedPages,
  normalizePagePath,
  parseGallery,
} from '../../../lib/cms';
import { getUserById, recordAudit } from '../../../lib/db';

export const prerender = false;

interface PagePayload {
  slug?: unknown;
  parentSlug?: unknown;
  title?: unknown;
  description?: unknown;
  navLabel?: unknown;
  showInNav?: unknown;
  navOrder?: unknown;
  coverImage?: unknown;
  bodyMd?: unknown;
  gallery?: unknown;
  ownerId?: unknown;
  allowComments?: unknown;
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
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const all = await listAllPages(db);
  if (isAdmin(auth.user.role) || canPublish(auth.user.role)) {
    return authJsonResponse({ ok: true, pages: all });
  }

  const ownedSlugs = new Set(all.filter((p) => p.owner_id === auth.user.id).map((p) => p.slug));
  if (ownedSlugs.size === 0) {
    return authJsonResponse({ ok: false, message: 'No page management access.' }, 403);
  }

  const scoped = all.filter((p) => canUserManagePageSlug(auth.user, p.slug, ownedSlugs, p.owner_id));
  return authJsonResponse({ ok: true, pages: scoped });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const body = (await request.json().catch(() => null)) as PagePayload | null;
  if (!body) return authJsonResponse({ ok: false, message: 'Invalid request body.' }, 400);

  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
  const rawParent = typeof body.parentSlug === 'string' ? normalizePagePath(body.parentSlug) : '';
  const rawSlugInput =
    typeof body.slug === 'string' && body.slug.trim() ? body.slug.trim() : title;
  let slug = normalizePagePath(rawSlugInput);

  // If parentSlug is selected and slug doesn't already include it, prefix cleanly (e.g. kids + jake -> kids/jake)
  if (rawParent && slug && !slug.includes('/')) {
    slug = normalizePagePath(`${rawParent}/${slug}`);
  }

  if (title.length < 2) {
    return authJsonResponse({ ok: false, message: 'Page title must be at least 2 characters.' }, 400);
  }
  if (!slug || isReservedPagePath(slug)) {
    return authJsonResponse(
      { ok: false, message: 'That path is invalid or reserved (avoid api, admin, blog, games, cv, contact).' },
      400
    );
  }

  const parentSlug = rawParent || deriveParentSlug(slug);
  const existing = await getPageBySlug(db, slug);
  const ownedPages = await listOwnedPages(db, auth.user.id);
  const ownedSlugs = new Set(ownedPages.map((p) => p.slug));

  const admin = isAdmin(auth.user.role);
  const publisher = canPublish(auth.user.role);

  if (existing) {
    const allowed =
      admin ||
      canUserManagePageSlug(auth.user, slug, ownedSlugs, existing.owner_id) ||
      (publisher && existing.created_by === auth.user.id);
    if (!allowed) {
      return authJsonResponse({ ok: false, message: 'You do not have permission to edit this page.' }, 403);
    }
  } else {
    // Creating a new page: admin or publisher can create anywhere; page owner can create child pages under their owned parent
    const canCreateUnderParent = parentSlug ? canUserManagePageSlug(auth.user, slug, ownedSlugs) : false;
    if (!admin && !publisher && !canCreateUnderParent) {
      return authJsonResponse(
        { ok: false, message: 'You can only create subpages under pages you own.' },
        403
      );
    }
  }

  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 300) : '';
  const navLabel =
    typeof body.navLabel === 'string' && body.navLabel.trim()
      ? body.navLabel.trim().slice(0, 40)
      : null;
  const showInNav = body.showInNav ? 1 : 0;
  const navOrder =
    typeof body.navOrder === 'number' && Number.isFinite(body.navOrder)
      ? Math.max(0, Math.min(999, Math.round(body.navOrder)))
      : 100;
  const coverImage = sanitizeImageUrl(body.coverImage);
  const bodyMd = typeof body.bodyMd === 'string' ? body.bodyMd.trim().slice(0, 100000) : '';
  const galleryItems = Array.isArray(body.gallery)
    ? parseGallery(JSON.stringify(body.gallery))
    : typeof body.gallery === 'string'
      ? parseGallery(body.gallery)
      : [];
  const allowComments = body.allowComments === false ? 0 : 1;
  const status: 'draft' | 'published' = body.status === 'draft' ? 'draft' : 'published';

  // Owner assignment: only admins can reassign owners; otherwise preserve existing or default to creator
  let ownerId: string | null = existing ? existing.owner_id : auth.user.id;
  let ownerName: string | null = existing ? existing.owner_name : auth.user.name;

  if (admin && typeof body.ownerId === 'string') {
    const requestedOwner = body.ownerId.trim();
    if (!requestedOwner) {
      ownerId = null;
      ownerName = null;
    } else {
      const targetUser = await getUserById(db, requestedOwner);
      if (targetUser) {
        ownerId = targetUser.id;
        ownerName = targetUser.name;
      }
    }
  }

  const now = new Date().toISOString();
  if (existing) {
    await db
      .prepare(
        `UPDATE pages
         SET parent_slug = ?,
             title = ?,
             description = ?,
             nav_label = ?,
             show_in_nav = ?,
             nav_order = ?,
             cover_image = ?,
             body_md = ?,
             gallery_json = ?,
             owner_id = ?,
             owner_name = ?,
             allow_comments = ?,
             status = ?,
             updated_at = ?
         WHERE slug = ?`
      )
      .bind(
        parentSlug,
        title,
        description,
        navLabel,
        showInNav,
        navOrder,
        coverImage,
        bodyMd,
        JSON.stringify(galleryItems),
        ownerId,
        ownerName,
        allowComments,
        status,
        now,
        slug
      )
      .run();

    await recordAudit(db, auth.user, 'page.update', 'page', slug, `Updated /${slug} (${status})`);
    return authJsonResponse({
      ok: true,
      slug,
      url: `/${slug}`,
      message: `Saved page /${slug}.`,
    });
  }

  await db
    .prepare(
      `INSERT INTO pages (
        slug, parent_slug, title, description, nav_label, show_in_nav, nav_order,
        cover_image, body_md, gallery_json, owner_id, owner_name, allow_comments,
        status, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      slug,
      parentSlug,
      title,
      description,
      navLabel,
      showInNav,
      navOrder,
      coverImage,
      bodyMd,
      JSON.stringify(galleryItems),
      ownerId,
      ownerName,
      allowComments,
      status,
      auth.user.id,
      now,
      now
    )
    .run();

  await recordAudit(db, auth.user, 'page.create', 'page', slug, `Created /${slug} (${status})`);
  return authJsonResponse({
    ok: true,
    slug,
    url: `/${slug}`,
    message: `Created page /${slug}.`,
  });
};

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const slug = normalizePagePath(url.searchParams.get('slug') || '');
  if (!slug) return authJsonResponse({ ok: false, message: 'Missing page slug.' }, 400);

  const existing = await getPageBySlug(db, slug);
  if (!existing) return authJsonResponse({ ok: false, message: 'Page not found.' }, 404);

  const ownedPages = await listOwnedPages(db, auth.user.id);
  const ownedSlugs = new Set(ownedPages.map((p) => p.slug));
  const allowed =
    isAdmin(auth.user.role) ||
    canUserManagePageSlug(auth.user, slug, ownedSlugs, existing.owner_id) ||
    (canPublish(auth.user.role) && existing.created_by === auth.user.id);

  if (!allowed) {
    return authJsonResponse({ ok: false, message: 'You do not have permission to delete this page.' }, 403);
  }

  await db.prepare('DELETE FROM pages WHERE slug = ?').bind(slug).run();
  await recordAudit(db, auth.user, 'page.delete', 'page', slug, `Deleted page /${slug}`);
  return authJsonResponse({ ok: true, message: `Deleted page /${slug}.` });
};
