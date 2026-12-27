import type { APIRoute } from 'astro';
import { authJsonResponse, canModerate, requireRole, type AuthEnv } from '../../../lib/auth';
import { recordAudit, type FeedbackRecord } from '../../../lib/db';

export const prerender = false;

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireRole(request, env, canModerate, 'Moderator or Admin role required.');
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) {
    return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);
  }

  const id = (url.searchParams.get('id') || '').trim();
  if (!id) {
    return authJsonResponse({ ok: false, message: 'Missing feedback ID.' }, 400);
  }

  const existing = await db
    .prepare('SELECT * FROM feedback WHERE id = ? AND deleted_at IS NULL')
    .bind(id)
    .first<FeedbackRecord>();
  if (!existing) {
    return authJsonResponse({ ok: false, message: 'Feedback entry not found.' }, 404);
  }

  const now = new Date().toISOString();
  await db
    .prepare('UPDATE feedback SET deleted_at = ?, deleted_by = ? WHERE id = ?')
    .bind(now, auth.user.id, id)
    .run();

  await recordAudit(
    db,
    auth.user,
    'feedback.delete',
    'feedback',
    id,
    `Deleted feedback on ${existing.game} by ${existing.author_name}`
  );

  return authJsonResponse({ ok: true, message: 'Feedback deleted.' });
};
