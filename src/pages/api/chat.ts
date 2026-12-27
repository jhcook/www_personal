import type { APIRoute } from 'astro';
import { verifyTurnstileToken, type TurnstileEnv } from '../../lib/turnstile';
import { requireAuth, type AuthEnv } from '../../lib/auth';
import {
  GATE_LABELS,
  REFUSAL_TEXT,
  VIRTUAL_JUSTIN_SYSTEM_PROMPT,
  buildDeterministicResponse,
  classifyQuery,
} from '../../lib/virtual-justin';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const env = ((locals as { runtime?: { env?: TurnstileEnv & AuthEnv & { AI?: any } } })?.runtime?.env ||
      {}) as TurnstileEnv & AuthEnv & { AI?: any };

    const auth = await requireAuth(request, env);
    if (!auth.ok) {
      const status = auth.response.status;
      const errData = (await auth.response.json().catch(() => ({}))) as {
        authRequired?: boolean;
        banned?: boolean;
        message?: string;
      };
      return new Response(
        JSON.stringify({
          gate: 'BLOCK',
          authRequired: Boolean(errData.authRequired),
          banned: Boolean(errData.banned),
          statusLabel: errData.banned
            ? '[GATE: BLOCK | Account Suspended]'
            : '[GATE: BLOCK | Sign In Required]',
          reply: errData.message || 'Please sign in to chat with Virtual Justin.',
          engine: 'auth-gate',
        }),
        { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      message?: unknown;
      turnstileToken?: unknown;
    } | null;
    const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 600) : '';

    const humanCheck = await verifyTurnstileToken(request, env, body?.turnstileToken);
    if (!humanCheck.ok) {
      return new Response(
        JSON.stringify({
          gate: 'BLOCK',
          statusLabel: '[GATE: BLOCK | Human Verification Required]',
          reply: humanCheck.error || 'Please complete the human verification check and try again.',
          engine: 'turnstile',
        }),
        { status: 403, headers: { 'content-type': 'application/json' } }
      );
    }

    if (!message) {
      return new Response(
        JSON.stringify({
          gate: 'BLOCK',
          statusLabel: GATE_LABELS.BLOCK,
          reply: REFUSAL_TEXT,
          engine: 'preflight-gate',
        }),
        { status: 400, headers: { 'content-type': 'application/json' } }
      );
    }

    const verdict = classifyQuery(message);
    if (!verdict.allowed) {
      return new Response(
        JSON.stringify({
          gate: 'BLOCK',
          statusLabel: GATE_LABELS.BLOCK,
          reply: REFUSAL_TEXT,
          engine: 'preflight-gate',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }

    if (verdict.reason === 'explicit-stance') {
      return new Response(
        JSON.stringify({
          gate: 'PASS',
          statusLabel: GATE_LABELS.PASS,
          reply: buildDeterministicResponse(message),
          engine: 'deterministic-stance',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }

    const aiBinding = locals?.runtime?.env?.AI;
    if (aiBinding) {
      try {
        const aiResult = await aiBinding.run('@cf/meta/llama-3.1-8b-instruct', {
          messages: [
            { role: 'system', content: VIRTUAL_JUSTIN_SYSTEM_PROMPT },
            { role: 'user', content: message },
          ],
          max_tokens: 340,
          temperature: 0.4,
        });

        const text = typeof aiResult?.response === 'string' ? aiResult.response.trim() : '';
        if (text) {
          return new Response(
            JSON.stringify({
              gate: 'PASS',
              statusLabel: GATE_LABELS.PASS,
              reply: text,
              engine: 'workers-ai',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
      } catch {
        // Fall through to deterministic grounded responder
      }
    }

    return new Response(
      JSON.stringify({
        gate: 'PASS',
        statusLabel: GATE_LABELS.PASS,
        reply: buildDeterministicResponse(message),
        engine: 'deterministic-kb',
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  } catch {
    return new Response(
      JSON.stringify({
        gate: 'BLOCK',
        statusLabel: GATE_LABELS.BLOCK,
        reply: REFUSAL_TEXT,
        engine: 'error-fallback',
      }),
      { status: 500, headers: { 'content-type': 'application/json' } }
    );
  }
};
