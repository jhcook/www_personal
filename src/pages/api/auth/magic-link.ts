import type { APIRoute } from 'astro';
import {
  authJsonResponse,
  createSessionCookie,
  isMagicLinkEnabled,
  randomToken,
  sanitizeReturnTo,
  sha256Base64Url,
  type AuthEnv,
} from '../../../lib/auth';
import { recordAudit, upsertUser } from '../../../lib/db';
import { verifyTurnstileToken, type TurnstileEnv } from '../../../lib/turnstile';

export const prerender = false;

interface MagicLinkEnv extends AuthEnv, TurnstileEnv {}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_REQUESTS_PER_WINDOW = 5;
const RATE_WINDOW_MS = 15 * 60 * 1000;

function getClientIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  ).slice(0, 64);
}

async function checkAndTrackRateLimit(db: D1Database, ip: string): Promise<boolean> {
  const key = `ml:${ip}`;
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  try {
    const row = await db
      .prepare('SELECT failed_count, first_failed_at, locked_until FROM login_attempts WHERE ip = ?')
      .bind(key)
      .first<{ failed_count: number; first_failed_at: string; locked_until: string | null }>();

    if (row?.locked_until && new Date(row.locked_until).getTime() > now) {
      return false;
    }

    let count = 1;
    let firstAt = nowIso;
    if (row && now - new Date(row.first_failed_at).getTime() < RATE_WINDOW_MS) {
      count = row.failed_count + 1;
      firstAt = row.first_failed_at;
    }

    const lockedUntil = count >= MAX_REQUESTS_PER_WINDOW ? new Date(now + RATE_WINDOW_MS).toISOString() : null;
    await db
      .prepare(
        `INSERT INTO login_attempts (ip, failed_count, first_failed_at, locked_until)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(ip) DO UPDATE SET
           failed_count = excluded.failed_count,
           first_failed_at = excluded.first_failed_at,
           locked_until = excluded.locked_until`
      )
      .bind(key, count, firstAt, lockedUntil)
      .run();

    return count <= MAX_REQUESTS_PER_WINDOW;
  } catch {
    return true;
  }
}

export const POST: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: MagicLinkEnv } })?.runtime?.env || {}) as MagicLinkEnv;

  if (!isMagicLinkEnabled(env) || !env.DB) {
    return authJsonResponse({ ok: false, message: 'Email sign-in is not configured on this deployment.' }, 503);
  }

  const body = (await request.json().catch(() => null)) as {
    email?: unknown;
    returnTo?: unknown;
    turnstileToken?: unknown;
  } | null;

  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
  const returnTo = sanitizeReturnTo(typeof body?.returnTo === 'string' ? body.returnTo : '/');

  if (!EMAIL_RE.test(email)) {
    return authJsonResponse({ ok: false, message: 'Please enter a valid email address.' }, 400);
  }

  const humanCheck = await verifyTurnstileToken(request, env, body?.turnstileToken);
  if (!humanCheck.ok) {
    return authJsonResponse({ ok: false, message: humanCheck.error || 'Verification failed.' }, 403);
  }

  const ip = getClientIp(request);
  const allowed = await checkAndTrackRateLimit(env.DB, ip);
  if (!allowed) {
    return authJsonResponse(
      { ok: false, message: 'Too many sign-in link requests. Please wait 15 minutes and try again.' },
      429
    );
  }

  const rawToken = randomToken(32);
  const tokenHash = await sha256Base64Url(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + TOKEN_TTL_MS).toISOString();

  await env.DB.prepare(
    `INSERT INTO magic_links (token_hash, email, return_to, expires_at, used_at, created_at)
     VALUES (?, ?, ?, ?, NULL, ?)`
  )
    .bind(tokenHash, email, returnTo, expiresAt, now.toISOString())
    .run();

  const origin = new URL(request.url).origin;
  const verifyUrl = `${origin}/api/auth/magic-link?token=${encodeURIComponent(rawToken)}`;
  const fromAddress = env.CONTACT_FROM_EMAIL || 'Sign In <onboarding@resend.dev>';

  const mailRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromAddress,
      to: [email],
      subject: 'Your one-time sign-in link',
      text: [
        'Use this single-use link to sign in (expires in 15 minutes):',
        '',
        verifyUrl,
        '',
        'If you did not request this link, you can safely ignore this email.',
      ].join('\n'),
    }),
  });

  if (!mailRes.ok) {
    return authJsonResponse(
      { ok: false, message: 'Could not send the sign-in email right now. Please try another provider.' },
      502
    );
  }

  return authJsonResponse({
    ok: true,
    message: 'Check your inbox for a one-time sign-in link (valid for 15 minutes).',
  });
};

export const GET: APIRoute = async ({ request, url, locals }) => {
  const env = ((locals as { runtime?: { env?: MagicLinkEnv } })?.runtime?.env || {}) as MagicLinkEnv;
  const redirectError = (code: string) => {
    const target = new URL('/', request.url);
    target.searchParams.set('auth_error', code);
    return new Response(null, { status: 302, headers: { Location: target.toString(), 'Cache-Control': 'no-store' } });
  };

  if (!isMagicLinkEnabled(env) || !env.DB) {
    return redirectError('provider_unavailable');
  }

  const rawToken = (url.searchParams.get('token') || '').trim();
  if (!rawToken || rawToken.length < 20) {
    return redirectError('invalid_state');
  }

  const tokenHash = await sha256Base64Url(rawToken);
  const nowIso = new Date().toISOString();

  const row = await env.DB.prepare(
    'SELECT token_hash, email, return_to, expires_at, used_at FROM magic_links WHERE token_hash = ?'
  )
    .bind(tokenHash)
    .first<{ token_hash: string; email: string; return_to: string; expires_at: string; used_at: string | null }>();

  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
    return redirectError('invalid_state');
  }

  // Atomic single-use consumption
  const consumed = await env.DB.prepare(
    'UPDATE magic_links SET used_at = ? WHERE token_hash = ? AND used_at IS NULL'
  )
    .bind(nowIso, tokenHash)
    .run();

  if (!consumed.meta || consumed.meta.changes !== 1) {
    return redirectError('invalid_state');
  }

  const emailHash = (await sha256Base64Url(row.email)).slice(0, 24);
  const user = await upsertUser(env.DB, env, {
    id: `email:${emailHash}`,
    provider: 'email',
    providerSub: emailHash,
    email: row.email,
    name: row.email.split('@')[0].slice(0, 80),
    avatarUrl: null,
  });

  const sessionCookie = await createSessionCookie(request, env, user);
  await recordAudit(
    env.DB,
    { id: user.id, name: user.name, role: user.role },
    'auth.magic_link.success',
    'auth',
    user.id,
    'Signed in via email magic link'
  );

  const target = new URL(sanitizeReturnTo(row.return_to), request.url);
  return new Response(null, {
    status: 302,
    headers: {
      Location: target.toString(),
      'Set-Cookie': sessionCookie,
      'Cache-Control': 'no-store',
    },
  });
};
