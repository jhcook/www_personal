import type { APIRoute } from 'astro';
import { verifyTurnstileToken, type TurnstileEnv } from '../../lib/turnstile';
import { moderateUserSubmission } from '../../lib/moderation';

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
  name?: unknown;
  website?: unknown; // Honeypot
  turnstileToken?: unknown;
}

interface StoredFeedback {
  id: string;
  game: string;
  gameTitle: string;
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

interface EnvBindings extends TurnstileEnv {
  AI?: { run: (model: string, input: Record<string, unknown>) => Promise<{ response?: string }> };
  COMMENTS_KV?: KVLike;
  RESEND_API_KEY?: string;
  CONTACT_TO_EMAIL?: string;
  CONTACT_FROM_EMAIL?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_TO_NUMBER?: string;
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
  const key = `game-feedback:${entry.game}`;
  if (env.COMMENTS_KV) {
    try {
      const raw = await env.COMMENTS_KV.get(key);
      const list = raw ? (JSON.parse(raw) as StoredFeedback[]) : [];
      const next = [...(Array.isArray(list) ? list : []), entry].slice(-MAX_FEEDBACK_PER_GAME);
      await env.COMMENTS_KV.put(key, JSON.stringify(next));
    } catch {
      // Ignore KV write failure if relay succeeds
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
    entry.name ? `From: ${entry.name}` : null,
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
    const body = (await request.json().catch(() => null)) as FeedbackPayload | null;
    if (!body) {
      return jsonResponse({ ok: false, message: 'Invalid request body.' }, 400);
    }

    // Silent drop for spam bots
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
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';

    if (!SLUG_RE.test(game)) {
      return jsonResponse({ ok: false, message: 'Invalid game identifier.' }, 400);
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return jsonResponse({ ok: false, message: 'Please pick a rating from 1 to 5.' }, 400);
    }

    const env = ((locals as { runtime?: { env?: EnvBindings } })?.runtime?.env || {}) as EnvBindings;
    const humanCheck = await verifyTurnstileToken(request, env, body.turnstileToken);
    if (!humanCheck.ok) {
      return jsonResponse({ ok: false, message: humanCheck.error || 'Verification failed.' }, 403);
    }

    if (message || name) {
      const moderation = await moderateUserSubmission(name || 'Player', message || 'feedback', env.AI);
      if (!moderation.allowed) {
        return jsonResponse(
          { ok: false, filtered: true, message: moderation.reason || 'Feedback could not be submitted.' },
          422
        );
      }
    }

    const entry: StoredFeedback = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      game,
      gameTitle,
      rating,
      tags,
      message,
      name,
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
