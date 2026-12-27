import type { APIRoute } from 'astro';
import { verifyTurnstileToken, type TurnstileEnv } from '../../lib/turnstile';
import { moderateUserSubmission } from '../../lib/moderation';
import { canModerate, requireAuth, type AuthEnv } from '../../lib/auth';
import { generateId, recordAudit, type CommentRecord } from '../../lib/db';

export const prerender = false;

interface PublicComment {
  id: string;
  slug: string;
  userId: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  message: string;
  createdAt: string;
}

interface CommentPayload {
  slug?: unknown;
  message?: unknown;
  website?: unknown; // Honeypot
  turnstileToken?: unknown;
}

interface KVLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

interface EnvBindings extends TurnstileEnv, AuthEnv {
  AI?: { run: (model: string, input: Record<string, unknown>) => Promise<{ response?: string }> };
  COMMENTS_KV?: KVLike;
  RESEND_API_KEY?: string;
  CONTACT_TO_EMAIL?: string;
  CONTACT_FROM_EMAIL?: string;
  CONTACT_WEBHOOK_URL?: string;
}

const SLUG_RE = /^[a-z0-9-]{2,120}$/;
const MAX_COMMENTS_PER_POST = 200;
const RATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_COMMENTS_PER_WINDOW = 5;

const memoryStore = new Map<string, PublicComment[]>();
const recentSubmissions = new Map<string, number[]>();

function jsonResponse(payload: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  });
}

function rowToPublic(row: CommentRecord): PublicComment {
  return {
    id: row.id,
    slug: row.slug,
    userId: row.user_id,
    name: row.author_name,
    avatarUrl: row.author_avatar,
    role: row.author_role,
    message: row.message,
    createdAt: row.created_at,
  };
}

async function readComments(env: EnvBindings, slug: string): Promise<PublicComment[]> {
  if (env.DB) {
    try {
      const res = await env.DB.prepare(
        `SELECT * FROM comments
         WHERE slug = ? AND deleted_at IS NULL
         ORDER BY created_at ASC
         LIMIT ?`
      )
        .bind(slug, MAX_COMMENTS_PER_POST)
        .all<CommentRecord>();
      return (res.results || []).map(rowToPublic);
    } catch {
      // Fall through to KV/memory if tables are not migrated yet
    }
  }

  const key = `blog-comments:${slug}`;
  if (env.COMMENTS_KV) {
    try {
      const raw = await env.COMMENTS_KV.get(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as PublicComment[]) : [];
    } catch {
      return [];
    }
  }
  return memoryStore.get(key) || [];
}

async function notifyNewComment(
  env: EnvBindings,
  comment: PublicComment,
  email?: string | null
): Promise<void> {
  try {
    if (env.RESEND_API_KEY && env.CONTACT_TO_EMAIL) {
      const fromAddress = env.CONTACT_FROM_EMAIL || 'Website Comments <onboarding@resend.dev>';
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [env.CONTACT_TO_EMAIL],
          ...(email ? { reply_to: email } : {}),
          subject: `[Blog Comment] ${comment.slug} from ${comment.name}`,
          text: [
            `Post: /blog/${comment.slug}`,
            `Author: ${comment.name}${email ? ` <${email}>` : ''} (${comment.role})`,
            `Posted: ${comment.createdAt}`,
            '',
            comment.message,
          ].join('\n'),
        }),
      });
    } else if (env.CONTACT_WEBHOOK_URL) {
      await fetch(env.CONTACT_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'www_personal_blog_comment',
          ...comment,
          ...(email ? { email } : {}),
        }),
      });
    }
  } catch {
    // Notification is best-effort
  }
}

export const GET: APIRoute = async ({ url, locals }) => {
  const slug = (url.searchParams.get('slug') || '').trim().toLowerCase();
  if (!SLUG_RE.test(slug)) {
    return jsonResponse({ ok: false, message: 'Invalid post slug.' }, 400);
  }

  const env = ((locals as { runtime?: { env?: EnvBindings } })?.runtime?.env || {}) as EnvBindings;
  const comments = await readComments(env, slug);

  return jsonResponse({
    ok: true,
    comments,
    persistent: Boolean(env.DB || env.COMMENTS_KV),
  });
};

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const env = ((locals as { runtime?: { env?: EnvBindings } })?.runtime?.env || {}) as EnvBindings;
    const auth = await requireAuth(request, env);
    if (!auth.ok) return auth.response;

    const body = (await request.json().catch(() => null)) as CommentPayload | null;
    if (!body) {
      return jsonResponse({ ok: false, message: 'Invalid request body.' }, 400);
    }

    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      return jsonResponse({ ok: true, message: 'Comment posted.' }, 200);
    }

    const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1500) : '';

    if (!SLUG_RE.test(slug)) {
      return jsonResponse({ ok: false, message: 'Invalid post identifier.' }, 400);
    }
    if (message.length < 4) {
      return jsonResponse({ ok: false, message: 'Please write a short comment (at least 4 characters).' }, 400);
    }

    const humanCheck = await verifyTurnstileToken(request, env, body.turnstileToken);
    if (!humanCheck.ok) {
      return jsonResponse({ ok: false, message: humanCheck.error || 'Verification failed.' }, 403);
    }

    // Rate-limit rapid bursts per user ID
    const clientKey = auth.user.id;
    const now = Date.now();
    const timestamps = (recentSubmissions.get(clientKey) || []).filter((t) => now - t < RATE_WINDOW_MS);
    if (timestamps.length >= MAX_COMMENTS_PER_WINDOW) {
      return jsonResponse(
        { ok: false, message: 'You are posting too quickly. Please wait a few minutes and try again.' },
        429
      );
    }

    const moderation = await moderateUserSubmission(auth.user.name, message, env.AI);
    if (!moderation.allowed) {
      return jsonResponse(
        { ok: false, filtered: true, message: moderation.reason || 'Comment could not be posted.' },
        422
      );
    }

    const existing = await readComments(env, slug);
    const normalizedMsg = message.toLowerCase();
    if (existing.some((c) => c.message.trim().toLowerCase() === normalizedMsg)) {
      return jsonResponse({ ok: false, message: 'That exact comment has already been posted.' }, 409);
    }

    recentSubmissions.set(clientKey, [...timestamps, now]);

    const comment: PublicComment = {
      id: generateId('cmt'),
      slug,
      userId: auth.user.id,
      name: auth.user.name,
      avatarUrl: auth.user.avatarUrl,
      role: auth.user.role,
      message,
      createdAt: new Date().toISOString(),
    };

    if (env.DB) {
      await env.DB.prepare(
        `INSERT INTO comments (id, slug, user_id, author_name, author_avatar, author_role, message, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          comment.id,
          comment.slug,
          comment.userId,
          comment.name,
          comment.avatarUrl,
          comment.role,
          comment.message,
          comment.createdAt
        )
        .run();
    } else if (env.COMMENTS_KV) {
      const key = `blog-comments:${slug}`;
      await env.COMMENTS_KV.put(key, JSON.stringify([...existing, comment].slice(-MAX_COMMENTS_PER_POST)));
    } else {
      const key = `blog-comments:${slug}`;
      memoryStore.set(key, [...existing, comment].slice(-MAX_COMMENTS_PER_POST));
    }

    const updated = await readComments(env, slug);
    await notifyNewComment(env, comment, auth.user.email);

    return jsonResponse({
      ok: true,
      comment,
      comments: updated,
      message: 'Thanks for joining the discussion.',
    });
  } catch {
    return jsonResponse(
      { ok: false, message: 'Could not post your comment right now. Please try again shortly.' },
      500
    );
  }
};

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const env = ((locals as { runtime?: { env?: EnvBindings } })?.runtime?.env || {}) as EnvBindings;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;

  const id = (url.searchParams.get('id') || '').trim();
  if (!id) {
    return jsonResponse({ ok: false, message: 'Missing comment ID.' }, 400);
  }

  if (!env.DB) {
    return jsonResponse({ ok: false, message: 'Database is not connected.' }, 503);
  }

  const existing = await env.DB.prepare('SELECT * FROM comments WHERE id = ? AND deleted_at IS NULL')
    .bind(id)
    .first<CommentRecord>();

  if (!existing) {
    return jsonResponse({ ok: false, message: 'Comment not found.' }, 404);
  }

  const isOwner = existing.user_id === auth.user.id;
  if (!isOwner && !canModerate(auth.user.role)) {
    return jsonResponse({ ok: false, message: 'You can only delete your own comments.' }, 403);
  }

  const now = new Date().toISOString();
  await env.DB.prepare('UPDATE comments SET deleted_at = ?, deleted_by = ? WHERE id = ?')
    .bind(now, auth.user.id, id)
    .run();

  await recordAudit(
    env.DB,
    auth.user,
    isOwner ? 'comment.delete_own' : 'comment.delete_mod',
    'comment',
    id,
    `Deleted comment on /blog/${existing.slug} by ${existing.author_name}`
  );

  const comments = await readComments(env, existing.slug);
  return jsonResponse({
    ok: true,
    comments,
    message: 'Comment deleted.',
  });
};
