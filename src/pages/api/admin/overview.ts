import type { APIRoute } from 'astro';
import {
  authJsonResponse,
  canAccessStudio,
  canModerate,
  canPublish,
  isAdmin,
  requireAuth,
  type AuthEnv,
} from '../../../lib/auth';
import {
  canUserManagePageSlug,
  getAppearanceConfig,
  getContactConfig,
  getCvConfig,
  getHomeConfig,
  listAllPages,
  listMediaSummaries,
  type MediaSummary,
  type PageRecord,
} from '../../../lib/cms';
import {
  listTopics,
  type AuditLogRecord,
  type CommentRecord,
  type FeedbackRecord,
  type GameRecord,
  type PostRecord,
  type UserRecord,
} from '../../../lib/db';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;

  const { user } = auth;
  const db = env.DB;
  if (!db) {
    return authJsonResponse(
      {
        ok: false,
        dbMissing: true,
        message: 'Database is not connected yet. Run the D1 migration and add the DB binding.',
      },
      503
    );
  }

  try {
    const moderator = canModerate(user.role);
    const publisher = canPublish(user.role);
    const admin = isAdmin(user.role);

    const allPages = await listAllPages(db);
    const ownedSlugs = new Set(allPages.filter((p) => p.owner_id === user.id).map((p) => p.slug));
    const isPageOwner = ownedSlugs.size > 0;

    if (!canAccessStudio(user.role) && !isPageOwner) {
      return authJsonResponse(
        { ok: false, message: 'Dashboard access requires a staff role or page ownership.' },
        403
      );
    }

    let comments: CommentRecord[] = [];
    let feedback: FeedbackRecord[] = [];
    let users: UserRecord[] = [];
    let posts: PostRecord[] = [];
    let games: GameRecord[] = [];
    let pages: PageRecord[] = [];
    let media: MediaSummary[] = [];
    let auditLog: AuditLogRecord[] = [];
    let siteConfig: Record<string, unknown> | null = null;

    const topics = await listTopics(db);

    if (moderator) {
      const [cRes, fRes, uRes] = await Promise.all([
        db
          .prepare('SELECT * FROM comments WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 150')
          .all<CommentRecord>(),
        db
          .prepare('SELECT * FROM feedback WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 150')
          .all<FeedbackRecord>(),
        db.prepare('SELECT * FROM users ORDER BY last_login_at DESC LIMIT 200').all<UserRecord>(),
      ]);
      comments = cRes.results || [];
      feedback = fRes.results || [];
      users = uRes.results || [];
    }

    if (publisher) {
      const [pRes, gRes] = await Promise.all([
        db.prepare('SELECT * FROM posts ORDER BY updated_at DESC LIMIT 150').all<PostRecord>(),
        db.prepare('SELECT * FROM games ORDER BY updated_at DESC LIMIT 100').all<GameRecord>(),
      ]);
      posts = pRes.results || [];
      games = gRes.results || [];
      pages = allPages;
      media = await listMediaSummaries(db);
    } else if (isPageOwner) {
      pages = allPages.filter((p) => canUserManagePageSlug(user, p.slug, ownedSlugs, p.owner_id));
      media = await listMediaSummaries(db, { uploaderId: user.id });
      const pRes = await db
        .prepare('SELECT * FROM posts WHERE author_id = ? ORDER BY updated_at DESC LIMIT 100')
        .bind(user.id)
        .all<PostRecord>();
      posts = pRes.results || [];
    }

    if (admin) {
      const [aRes, home, cv, contact, appearance] = await Promise.all([
        db.prepare('SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 150').all<AuditLogRecord>(),
        getHomeConfig(db),
        getCvConfig(db),
        getContactConfig(db),
        getAppearanceConfig(db),
      ]);
      auditLog = aRes.results || [];
      siteConfig = { home, cv, contact, appearance };
    }

    return authJsonResponse({
      ok: true,
      viewer: {
        id: user.id,
        name: user.name,
        role: user.role,
        canModerate: moderator,
        canPublish: publisher,
        isPageOwner,
        ownedPageSlugs: Array.from(ownedSlugs),
        isAdmin: admin,
      },
      comments,
      feedback,
      users,
      topics,
      posts,
      games,
      pages,
      media,
      siteConfig,
      auditLog,
    });
  } catch {
    return authJsonResponse(
      { ok: false, message: 'Could not load dashboard data. Ensure D1 migrations are applied.' },
      500
    );
  }
};
