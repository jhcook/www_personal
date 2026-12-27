import type { APIRoute } from 'astro';
import {
  ALL_OAUTH_PROVIDERS,
  authJsonResponse,
  buildAuthorizeUrl,
  createOAuthStateCookie,
  isProviderEnabled,
  randomToken,
  sanitizeReturnTo,
  type AuthEnv,
  type OAuthProvider,
} from '../../../lib/auth';

export const prerender = false;

export const GET: APIRoute = async ({ request, url, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const rawProvider = (url.searchParams.get('provider') || '').trim().toLowerCase() as OAuthProvider;
  const returnTo = sanitizeReturnTo(url.searchParams.get('returnTo'));

  if (!ALL_OAUTH_PROVIDERS.has(rawProvider)) {
    return authJsonResponse({ ok: false, message: 'Unsupported sign-in provider.' }, 400);
  }

  if (!env.SESSION_SECRET) {
    return authJsonResponse(
      { ok: false, message: 'Sign-in is not configured on this deployment yet.' },
      503
    );
  }

  if (!isProviderEnabled(env, rawProvider)) {
    return authJsonResponse(
      { ok: false, message: `${rawProvider} sign-in is not configured yet.` },
      503
    );
  }

  const state = randomToken(24);
  const verifier = randomToken(32);
  const authorizeUrl = await buildAuthorizeUrl(request, env, rawProvider, state, verifier);
  const stateCookie = await createOAuthStateCookie(request, env, {
    state,
    verifier,
    provider: rawProvider,
    returnTo,
  });

  return new Response(null, {
    status: 302,
    headers: {
      Location: authorizeUrl,
      'Set-Cookie': stateCookie,
      'Cache-Control': 'no-store',
    },
  });
};
