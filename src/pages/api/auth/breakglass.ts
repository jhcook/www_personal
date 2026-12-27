import type { APIRoute } from 'astro';
import {
  authJsonResponse,
  createSessionCookie,
  isBreakGlassEnabled,
  verifyBreakGlassCredentials,
  type AuthEnv,
} from '../../../lib/auth';
import { getUserById, recordAudit, type UserRecord } from '../../../lib/db';
import { verifyTurnstileToken, type TurnstileEnv } from '../../../lib/turnstile';

export const prerender = false;

interface BreakGlassEnv extends AuthEnv, TurnstileEnv {}

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

function getClientIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  ).slice(0, 64);
}

async function checkLockout(db: D1Database | undefined, ip: string): Promise<{ locked: boolean; waitMinutes: number }> {
  if (!db) return { locked: false, waitMinutes: 0 };
  try {
    const row = await db
      .prepare('SELECT failed_count, first_failed_at, locked_until FROM login_attempts WHERE ip = ?')
      .bind(ip)
      .first<{ failed_count: number; first_failed_at: string; locked_until: string | null }>();
    if (!row || !row.locked_until) return { locked: false, waitMinutes: 0 };
    const lockedUntilMs = new Date(row.locked_until).getTime();
    if (Number.isFinite(lockedUntilMs) && lockedUntilMs > Date.now()) {
      const waitMinutes = Math.max(1, Math.ceil((lockedUntilMs - Date.now()) / 60000));
      return { locked: true, waitMinutes };
    }
    return { locked: false, waitMinutes: 0 };
  } catch {
    return { locked: false, waitMinutes: 0 };
  }
}

async function recordFailure(db: D1Database | undefined, ip: string): Promise<void> {
  if (!db) return;
  try {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const row = await db
      .prepare('SELECT failed_count, first_failed_at FROM login_attempts WHERE ip = ?')
      .bind(ip)
      .first<{ failed_count: number; first_failed_at: string }>();

    let nextCount = 1;
    let firstFailed = nowIso;
    if (row) {
      const firstMs = new Date(row.first_failed_at).getTime();
      if (Number.isFinite(firstMs) && now - firstMs < WINDOW_MS) {
        nextCount = row.failed_count + 1;
        firstFailed = row.first_failed_at;
      }
    }

    const lockedUntil = nextCount >= MAX_FAILED_ATTEMPTS ? new Date(now + LOCKOUT_MS).toISOString() : null;

    await db
      .prepare(
        `INSERT INTO login_attempts (ip, failed_count, first_failed_at, locked_until)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(ip) DO UPDATE SET
           failed_count = excluded.failed_count,
           first_failed_at = excluded.first_failed_at,
           locked_until = excluded.locked_until`
      )
      .bind(ip, nextCount, firstFailed, lockedUntil)
      .run();
  } catch {
    // Do not crash if migration is pending
  }
}

async function clearFailures(db: D1Database | undefined, ip: string): Promise<void> {
  if (!db) return;
  try {
    await db.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run();
  } catch {}
}

async function upsertBreakGlassAdmin(db: D1Database | undefined): Promise<UserRecord> {
  const now = new Date().toISOString();
  const id = 'breakglass:admin';
  // Never expose the break-glass login username in UI, session cookies, or published bylines.
  const displayName = 'Justin Cook';

  if (!db) {
    return {
      id,
      provider: 'breakglass',
      provider_sub: 'admin',
      email: null,
      name: displayName,
      avatar_url: null,
      role: 'admin',
      banned: 0,
      ban_reason: null,
      banned_at: null,
      banned_by: null,
      created_at: now,
      last_login_at: now,
    };
  }

  const existing = await getUserById(db, id);
  if (existing) {
    await db
      .prepare("UPDATE users SET name = ?, role = 'admin', banned = 0, last_login_at = ? WHERE id = ?")
      .bind(displayName, now, id)
      .run();
  } else {
    await db
      .prepare(
        `INSERT INTO users (id, provider, provider_sub, email, name, avatar_url, role, banned, created_at, last_login_at)
         VALUES (?, 'breakglass', 'admin', NULL, ?, NULL, 'admin', 0, ?, ?)`
      )
      .bind(id, displayName, now, now)
      .run();
  }

  return (
    (await getUserById(db, id)) || {
      id,
      provider: 'breakglass',
      provider_sub: 'admin',
      email: null,
      name: displayName,
      avatar_url: null,
      role: 'admin',
      banned: 0,
      ban_reason: null,
      banned_at: null,
      banned_by: null,
      created_at: now,
      last_login_at: now,
    }
  );
}

export const POST: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: BreakGlassEnv } })?.runtime?.env || {}) as BreakGlassEnv;

  if (!isBreakGlassEnabled(env)) {
    return authJsonResponse({ ok: false, message: 'Break-glass login is not enabled on this deployment.' }, 403);
  }

  const ip = getClientIp(request);
  const lock = await checkLockout(env.DB, ip);
  if (lock.locked) {
    return authJsonResponse(
      { ok: false, message: `Too many failed attempts. Try again in ${lock.waitMinutes} minute(s).` },
      429
    );
  }

  const body = (await request.json().catch(() => null)) as {
    username?: unknown;
    password?: unknown;
    turnstileToken?: unknown;
  } | null;

  const username = typeof body?.username === 'string' ? body.username.trim().slice(0, 80) : '';
  const password = typeof body?.password === 'string' ? body.password.slice(0, 200) : '';

  if (!username || !password) {
    return authJsonResponse({ ok: false, message: 'Username and password are required.' }, 400);
  }

  const humanCheck = await verifyTurnstileToken(request, env, body?.turnstileToken);
  if (!humanCheck.ok) {
    return authJsonResponse({ ok: false, message: humanCheck.error || 'Verification failed.' }, 403);
  }

  const valid = await verifyBreakGlassCredentials(env, username, password);
  if (!valid) {
    await recordFailure(env.DB, ip);
    await recordAudit(
      env.DB,
      { id: 'breakglass:anonymous', name: 'Break-Glass Attempt', role: 'user' },
      'auth.breakglass.failure',
      'auth',
      ip,
      'Failed break-glass login attempt'
    );
    return authJsonResponse({ ok: false, message: 'Invalid break-glass credentials.' }, 401);
  }

  await clearFailures(env.DB, ip);
  const adminUser = await upsertBreakGlassAdmin(env.DB);
  const cookie = await createSessionCookie(request, env, adminUser);

  await recordAudit(
    env.DB,
    { id: adminUser.id, name: adminUser.name, role: 'admin' },
    'auth.breakglass.success',
    'auth',
    ip,
    'Break-glass admin login succeeded'
  );

  return new Response(
    JSON.stringify({
      ok: true,
      redirectTo: '/admin',
      message: 'Signed in via break-glass admin account.',
    }),
    {
      status: 200,
      headers: {
        'content-type': 'application/json',
        'cache-control': 'no-store',
        'set-cookie': cookie,
      },
    }
  );
};
