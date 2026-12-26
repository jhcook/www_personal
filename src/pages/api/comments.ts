import type { APIRoute } from 'astro';
import { verifyTurnstileToken, type TurnstileEnv } from '../../lib/turnstile';
import { moderateUserSubmission } from '../../lib/moderation';

export const prerender = false;

interface StoredComment {
  id: string;
  slug: string;
  name: string;
  message: string;
  createdAt: string;
}

interface CommentPayload {
  slug?: unknown;
  name?: unknown;
  email?: unknown;
  message?: unknown;
  website?: unknown; // Honeypot
  turnstileToken?: unknown;
}

interface KVLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

interface EnvBindings extends TurnstileEnv {
  AI?: { run: (model: string, input: Record<string, unknown>) => Promise<{ response?: string }> };
  COMMENTS_KV?: KVLike;
  RESEND_API_KEY?: string;
  CONTACT_TO_EMAIL?: string;
  CONTACT_FROM_EMAIL?: string;
  CONTACT_WEBHOOK_URL?: string;
}

const SLUG_RE = /^[a-z0-9-]{2,120}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_COMMENTS_PER_POST = 200;
const RATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_COMMENTS_PER_WINDOW = 3;

// In-memory fallback for local dev/preview when COMMENTS_KV is not bound
const memoryStore = new Map<string, StoredComment[]>();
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

async function readComments(env: EnvBindings, slug: string): Promise<StoredComment[]> {
  const key = `blog-comments:${slug}`;
  if (env.COMMENTS_KV) {
    try {
      const raw = await env.COMMENTS_KV.get(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as StoredComment[]) : [];
    } catch {
      return [];
    }
  }
  return memoryStore.get(key) || [];
}

async function writeComments(env: EnvBindings, slug: string, comments: StoredComment[]): Promise<void> {
  const key = `blog-comments:${slug}`;
  const trimmed = comments.slice(-MAX_COMMENTS_PER_POST);
  if (env.COMMENTS_KV) {
    await env.COMMENTS_KV.put(key, JSON.stringify(trimmed));
  } else {
    memoryStore.set(key, trimmed);
  }
}

async function notifyNewComment(
  env: EnvBindings,
  comment: StoredComment,
  email?: string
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
            `Author: ${comment.name}${email ? ` <${email}>` : ''}`,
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
    // Notification is best-effort and should not block posting a comment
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
    persistent: Boolean(env.COMMENTS_KV),
  });
};

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const body = (await request.json().catch(() => null)) as CommentPayload | null;
    if (!body) {
      return jsonResponse({ ok: false, message: 'Invalid request body.' }, 400);
    }

    // Silent drop for spam bots filling the honeypot field
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      return jsonResponse({ ok: true, message: 'Comment posted.' }, 200);
    }

    const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const rawEmail = typeof body.email === 'string' ? body.email.trim().slice(0, 160) : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1500) : '';

    if (!SLUG_RE.test(slug)) {
      return jsonResponse({ ok: false, message: 'Invalid post identifier.' }, 400);
    }
    if (name.length < 2) {
      return jsonResponse({ ok: false, message: 'Please enter your name (at least 2 characters).' }, 400);
    }
    if (rawEmail && !EMAIL_RE.test(rawEmail)) {
      return jsonResponse({ ok: false, message: 'Please enter a valid email address or leave it blank.' }, 400);
    }
    if (message.length < 4) {
      return jsonResponse({ ok: false, message: 'Please write a short comment (at least 4 characters).' }, 400);
    }

    const env = ((locals as { runtime?: { env?: EnvBindings } })?.runtime?.env || {}) as EnvBindings;
    const humanCheck = await verifyTurnstileToken(request, env, body.turnstileToken);
    if (!humanCheck.ok) {
      return jsonResponse({ ok: false, message: humanCheck.error || 'Verification failed.' }, 403);
    }

    // Rate-limit rapid bursts per client IP
    const clientKey =
      request.headers.get('cf-connecting-ip') ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      name.toLowerCase();
    const now = Date.now();
    const timestamps = (recentSubmissions.get(clientKey) || []).filter((t) => now - t < RATE_WINDOW_MS);
    if (timestamps.length >= MAX_COMMENTS_PER_WINDOW) {
      return jsonResponse(
        { ok: false, message: 'You are posting too quickly. Please wait a few minutes and try again.' },
        429
      );
    }

    // Content, profanity, spam-link, and injection moderation
    const moderation = await moderateUserSubmission(name, message, env.AI);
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

    const comment: StoredComment = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      slug,
      name,
      message,
      createdAt: new Date().toISOString(),
    };

    const updated = [...existing, comment];
    await writeComments(env, slug, updated);
    await notifyNewComment(env, comment, rawEmail || undefined);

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
