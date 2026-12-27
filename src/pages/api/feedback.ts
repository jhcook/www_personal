import type { APIRoute } from 'astro';
import { verifyTurnstileToken, type TurnstileEnv } from '../../lib/turnstile';
import { moderateUserSubmission } from '../../lib/moderation';
import { requireAuth, type AuthEnv } from '../../lib/auth';
import { generateId } from '../../lib/db';

export const prerender = false;

const ALLOWED_TAGS = new Set(['Fun', 'Too Easy', 'Too Hard', 'Bug / Glitch', 'Idea']);
const SLUG_RE = /^[a-z0-9-]{2,80}$/;
const MAX_FEEDBACK_PER_GAME = 200;

interface FeedbackPayload {
  game?: unknown;
  gameTitle?: unknown;
  rating?: unknown;
  tags?: unknown;
  message?: unknown;
  website?: unknown; // Honeypot
  turnstileToken?: unknown;
}

interface StoredFeedback {
  id: string;
  game: string;
  gameTitle: string;
  userId: string;
  rating: number;
  tags: string[];
  message: string;
  name: string;
  createdAt: string;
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

const memoryFeedback = new Map<string, StoredFeedback[]>();

function jsonResponse(payload: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  });
}

async function saveFeedback(env: EnvBindings, entry: StoredFeedback): Promise<void> {
  if (env.DB) {
    try {
      await env.DB.prepare(
        `INSERT INTO feedback (id, game, game_title, user_id, author_name, rating, tags_json, message, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          entry.id,
          entry.game,
          entry.gameTitle,
          entry.userId,
          entry.name,
          entry.rating,
          JSON.stringify(entry.tags),
          entry.message,
          entry.createdAt
        )
        .run();
      return;
    } catch {
      // Fall through if DB table is not ready yet
    }
  }

  const key = `game-feedback:${entry.game}`;
  if (env.COMMENTS_KV) {
    try {
      const raw = await env.COMMENTS_KV.get(key);
      const list = raw ? (JSON.parse(raw) as StoredFeedback[]) : [];
      const next = [...(Array.isArray(list) ? list : []), entry].slice(-MAX_FEEDBACK_PER_GAME);
      await env.COMMENTS_KV.put(key, JSON.stringify(next));
    } catch {
      // Ignore KV write failure
    }
  } else {
    const existing = memoryFeedback.get(key) || [];
    memoryFeedback.set(key, [...existing, entry].slice(-MAX_FEEDBACK_PER_GAME));
  }
}

async function notifyFeedback(env: EnvBindings, entry: StoredFeedback): Promise<void> {
  const summaryLines = [
    `Game: ${entry.gameTitle} (/games/${entry.game})`,
    `Rating: ${entry.rating} / 5`,
    entry.tags.length > 0 ? `Tags: ${entry.tags.join(', ')}` : null,
    `From: ${entry.name}`,
    entry.message ? `\nNote:\n${entry.message}` : null,
  ]
    .filter((line) => line !== null)
    .join('\n');

  try {
    if (env.RESEND_API_KEY && env.CONTACT_TO_EMAIL) {
      const fromAddress = env.CONTACT_FROM_EMAIL || 'Arcade Feedback <onboarding@resend.dev>';
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [env.CONTACT_TO_EMAIL],
          subject: `[Arcade Feedback] ${entry.gameTitle} (${entry.rating}/5)`,
          text: summaryLines,
        }),
      });
    } else if (env.CONTACT_WEBHOOK_URL) {
      await fetch(env.CONTACT_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'www_personal_game_feedback',
          ...entry,
        }),
      });
    }
  } catch {
    // Best-effort notification
  }
}

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const env = ((locals as { runtime?: { env?: EnvBindings } })?.runtime?.env || {}) as EnvBindings;
    const auth = await requireAuth(request, env);
    if (!auth.ok) return auth.response;

    const body = (await request.json().catch(() => null)) as FeedbackPayload | null;
    if (!body) {
      return jsonResponse({ ok: false, message: 'Invalid request body.' }, 400);
    }

    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      return jsonResponse({ ok: true, message: 'Thanks for the feedback!' }, 200);
    }

    const game = typeof body.game === 'string' ? body.game.trim().toLowerCase() : '';
    const gameTitle =
      typeof body.gameTitle === 'string' && body.gameTitle.trim().length > 0
        ? body.gameTitle.trim().slice(0, 80)
        : game;
    const rating = typeof body.rating === 'number' ? Math.round(body.rating) : Number(body.rating);
    const rawTags = Array.isArray(body.tags) ? body.tags : [];
    const tags = rawTags
      .filter((t): t is string => typeof t === 'string' && ALLOWED_TAGS.has(t))
      .slice(0, 5);
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1000) : '';

    if (!SLUG_RE.test(game)) {
      return jsonResponse({ ok: false, message: 'Invalid game identifier.' }, 400);
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return jsonResponse({ ok: false, message: 'Please pick a rating from 1 to 5.' }, 400);
    }

    const humanCheck = await verifyTurnstileToken(request, env, body.turnstileToken);
    if (!humanCheck.ok) {
      return jsonResponse({ ok: false, message: humanCheck.error || 'Verification failed.' }, 403);
    }

    if (message) {
      const moderation = await moderateUserSubmission(auth.user.name, message, env.AI);
      if (!moderation.allowed) {
        return jsonResponse(
          { ok: false, filtered: true, message: moderation.reason || 'Feedback could not be submitted.' },
          422
        );
      }
    }

    const entry: StoredFeedback = {
      id: generateId('fbk'),
      game,
      gameTitle,
      userId: auth.user.id,
      rating,
      tags,
      message,
      name: auth.user.name,
      createdAt: new Date().toISOString(),
    };

    await saveFeedback(env, entry);
    await notifyFeedback(env, entry);

    return jsonResponse({
      ok: true,
      message: 'Thanks for the feedback! That helps make the arcade better.',
    });
  } catch {
    return jsonResponse(
      { ok: false, message: 'Could not send your feedback right now. Please try again shortly.' },
      500
    );
  }
};
