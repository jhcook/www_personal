import type { APIRoute } from 'astro';
import { getTurnstileSiteKey, type TurnstileEnv } from '../../lib/turnstile';

export const prerender = false;

export const GET: APIRoute = async ({ locals }) => {
  const env = ((locals as { runtime?: { env?: TurnstileEnv } })?.runtime?.env || {}) as TurnstileEnv;
  const siteKey = getTurnstileSiteKey(env);
  const hasSecret = Boolean(typeof env.TURNSTILE_SECRET_KEY === 'string' && env.TURNSTILE_SECRET_KEY.trim());

  return new Response(
    JSON.stringify({
      enabled: Boolean(siteKey && hasSecret),
      siteKey: siteKey && hasSecret ? siteKey : null,
    }),
    {
      status: 200,
      headers: {
        'content-type': 'application/json',
        'cache-control': 'public, max-age=300',
      },
    }
  );
};
