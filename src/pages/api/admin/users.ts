import type { APIRoute } from 'astro';
import {
  authJsonResponse,
  canBanTarget,
  canModerate,
  isAdmin,
  requireRole,
  VALID_ROLES,
  type AuthEnv,
} from '../../../lib/auth';
import { getUserById, recordAudit, type UserRole } from '../../../lib/db';

export const prerender = false;

interface UserActionPayload {
  userId?: unknown;
  action?: unknown; // 'ban' | 'unban' | 'set_role'
  reason?: unknown;
  role?: unknown;
}

export const POST: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireRole(request, env, canModerate, 'Moderator or Admin role required.');
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) {
    return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);
  }

  const body = (await request.json().catch(() => null)) as UserActionPayload | null;
  if (!body || typeof body.userId !== 'string' || typeof body.action !== 'string') {
    return authJsonResponse({ ok: false, message: 'Invalid request body.' }, 400);
  }

  const targetId = body.userId.trim();
  const action = body.action.trim();
  if (!targetId) {
    return authJsonResponse({ ok: false, message: 'Missing target user ID.' }, 400);
  }

  if (targetId === auth.user.id) {
    return authJsonResponse({ ok: false, message: 'You cannot modify your own account here.' }, 400);
  }

  const target = await getUserById(db, targetId);
  if (!target) {
    return authJsonResponse({ ok: false, message: 'User not found.' }, 404);
  }

  if (action === 'ban' || action === 'unban') {
    if (!canBanTarget(auth.user.role, target.role)) {
      return authJsonResponse(
        {
          ok: false,
          message:
            auth.user.role === 'moderator'
              ? 'Moderators can only ban or unban standard user accounts.'
              : 'Admin accounts cannot be banned.',
        },
        403
      );
    }

    const isBanning = action === 'ban';
    const reason =
      typeof body.reason === 'string' && body.reason.trim()
        ? body.reason.trim().slice(0, 240)
        : null;
    const now = new Date().toISOString();

    await db
      .prepare(
        `UPDATE users
         SET banned = ?,
             ban_reason = ?,
             banned_at = ?,
             banned_by = ?
         WHERE id = ?`
      )
      .bind(isBanning ? 1 : 0, isBanning ? reason : null, isBanning ? now : null, isBanning ? auth.user.id : null, targetId)
      .run();

    await recordAudit(
      db,
      auth.user,
      isBanning ? 'user.ban' : 'user.unban',
      'user',
      targetId,
      isBanning ? reason || 'Banned by staff' : 'Ban lifted'
    );

    return authJsonResponse({
      ok: true,
      message: isBanning ? `${target.name} has been banned.` : `${target.name} has been unbanned.`,
    });
  }

  if (action === 'set_role') {
    if (!isAdmin(auth.user.role)) {
      return authJsonResponse({ ok: false, message: 'Only admins can change user roles.' }, 403);
    }
    const nextRole = typeof body.role === 'string' ? (body.role.trim().toLowerCase() as UserRole) : null;
    if (!nextRole || !VALID_ROLES.includes(nextRole)) {
      return authJsonResponse({ ok: false, message: 'Invalid role selected.' }, 400);
    }

    await db.prepare('UPDATE users SET role = ? WHERE id = ?').bind(nextRole, targetId).run();
    await recordAudit(
      db,
      auth.user,
      'user.role_change',
      'user',
      targetId,
      `${target.role} -> ${nextRole}`
    );

    return authJsonResponse({
      ok: true,
      message: `Updated ${target.name} to ${nextRole}.`,
    });
  }

  return authJsonResponse({ ok: false, message: 'Unsupported action.' }, 400);
};
