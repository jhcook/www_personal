import type { APIRoute } from 'astro';
import {
  ALL_OAUTH_PROVIDERS,
  clearOAuthStateCookie,
  createSessionCookie,
  exchangeCodeAndUpsertUser,
  isProviderEnabled,
  readOAuthStateCookie,
  sanitizeReturnTo,
  type AuthEnv,
  type OAuthProvider,
} from '../../../../lib/auth';

export const prerender = false;

function redirectWithAuthError(request: Request, returnTo: string, reason: string): Response {
  const target = new URL(sanitizeReturnTo(returnTo), request.url);
  target.searchParams.set('auth_error', reason);
  const headers = new Headers({
    Location: target.toString(),
    'Cache-Control': 'no-store',
  });
  headers.append('Set-Cookie', clearOAuthStateCookie(request));
  return new Response(null, { status: 302, headers });
}

async function handleCallback(
  request: Request,
  providerParam: string | undefined,
  env: AuthEnv,
  code: string | null,
  state: string | null,
  oauthError: string | null,
  appleUserName?: string
): Promise<Response> {
  const provider = (providerParam || '').trim().toLowerCase() as OAuthProvider;
  const savedState = await readOAuthStateCookie(request, env);
  const returnTo = savedState?.returnTo || '/';

  if (!ALL_OAUTH_PROVIDERS.has(provider) || !isProviderEnabled(env, provider)) {
    return redirectWithAuthError(request, returnTo, 'provider_unavailable');
  }

  if (oauthError) {
    return redirectWithAuthError(request, returnTo, 'cancelled');
  }

  if (!code || !state || !savedState || savedState.state !== state || savedState.provider !== provider) {
    return redirectWithAuthError(request, returnTo, 'invalid_state');
  }

  try {
    const user = await exchangeCodeAndUpsertUser(
      request,
      env,
      provider,
      code,
      savedState.verifier,
      appleUserName
    );
    const sessionCookie = await createSessionCookie(request, env, user);

    const target = new URL(sanitizeReturnTo(returnTo), request.url);
    const headers = new Headers({
      Location: target.toString(),
      'Cache-Control': 'no-store',
    });
    headers.append('Set-Cookie', clearOAuthStateCookie(request));
    headers.append('Set-Cookie', sessionCookie);
    return new Response(null, { status: 302, headers });
  } catch {
    return redirectWithAuthError(request, returnTo, 'sign_in_failed');
  }
}

export const GET: APIRoute = async ({ request, params, url, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  return handleCallback(
    request,
    params.provider,
    env,
    url.searchParams.get('code'),
    url.searchParams.get('state'),
    url.searchParams.get('error')
  );
};

// Apple Sign In uses response_mode=form_post
export const POST: APIRoute = async ({ request, params, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const form = await request.formData().catch(() => null);
  const code = form ? String(form.get('code') || '') || null : null;
  const state = form ? String(form.get('state') || '') || null : null;
  const oauthError = form ? String(form.get('error') || '') || null : null;

  let appleUserName: string | undefined;
  const rawUser = form ? form.get('user') : null;
  if (typeof rawUser === 'string' && rawUser.trim()) {
    try {
      const parsed = JSON.parse(rawUser) as { name?: { firstName?: string; lastName?: string } };
      const full = [parsed?.name?.firstName, parsed?.name?.lastName].filter(Boolean).join(' ').trim();
      if (full) appleUserName = full;
    } catch {
      // Ignore malformed Apple user payload
    }
  }

  return handleCallback(request, params.provider, env, code, state, oauthError, appleUserName);
};
