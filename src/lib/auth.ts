// Native Cloudflare Workers OIDC / OAuth 2.0 + PKCE authentication and RBAC helpers.
// Supports Google, GitHub, LinkedIn, Discord, Facebook, Microsoft, Apple, Email Magic Links,
// and Break-Glass Admin Login with zero external runtime dependencies.

import {
  getUserById,
  isBootstrappedAdmin,
  upsertUser,
  type UserRecord,
  type UserRole,
} from './db';

export type OAuthProvider =
  | 'google'
  | 'github'
  | 'linkedin'
  | 'discord'
  | 'facebook'
  | 'microsoft'
  | 'apple';

export const ALL_OAUTH_PROVIDERS: ReadonlySet<OAuthProvider> = new Set([
  'google',
  'github',
  'linkedin',
  'discord',
  'facebook',
  'microsoft',
  'apple',
]);

export interface AuthEnv {
  DB?: D1Database;
  SESSION_SECRET?: string;
  RESEND_API_KEY?: string;
  CONTACT_FROM_EMAIL?: string;
  ADMIN_EMAILS?: string;
  ADMIN_USER_IDS?: string;
  BREAK_GLASS_USERNAME?: string;
  BREAK_GLASS_PASSWORD_HASH?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  LINKEDIN_CLIENT_ID?: string;
  LINKEDIN_CLIENT_SECRET?: string;
  DISCORD_CLIENT_ID?: string;
  DISCORD_CLIENT_SECRET?: string;
  FACEBOOK_CLIENT_ID?: string;
  FACEBOOK_CLIENT_SECRET?: string;
  MICROSOFT_CLIENT_ID?: string;
  MICROSOFT_CLIENT_SECRET?: string;
  APPLE_CLIENT_ID?: string;
  APPLE_TEAM_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_PRIVATE_KEY?: string;
}

export interface AuthUser {
  id: string;
  provider: string;
  email: string | null;
  name: string;
  avatarUrl: string | null;
  role: UserRole;
  banned: boolean;
  banReason: string | null;
}

export interface ProviderStatus {
  id: OAuthProvider;
  label: string;
  enabled: boolean;
}

const SESSION_COOKIE = 'www_session';
const OAUTH_STATE_COOKIE = 'www_oauth_state';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const OAUTH_STATE_TTL_SECONDS = 60 * 10; // 10 minutes

export const VALID_ROLES: UserRole[] = ['user', 'moderator', 'publisher', 'admin'];

export function isAdmin(role: UserRole | null | undefined): boolean {
  return role === 'admin';
}

export function canModerate(role: UserRole | null | undefined): boolean {
  return role === 'moderator' || role === 'admin';
}

export function canPublish(role: UserRole | null | undefined): boolean {
  return role === 'publisher' || role === 'admin';
}

export function canAccessStudio(role: UserRole | null | undefined): boolean {
  return role === 'moderator' || role === 'publisher' || role === 'admin';
}

export function canBanTarget(actorRole: UserRole, targetRole: UserRole): boolean {
  if (actorRole === 'admin') {
    return targetRole !== 'admin';
  }
  if (actorRole === 'moderator') {
    return targetRole === 'user';
  }
  return false;
}

export function getProviderStatuses(env: AuthEnv): ProviderStatus[] {
  return [
    {
      id: 'google',
      label: 'Google',
      enabled: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    },
    {
      id: 'github',
      label: 'GitHub',
      enabled: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
    },
    {
      id: 'linkedin',
      label: 'LinkedIn',
      enabled: Boolean(env.LINKEDIN_CLIENT_ID && env.LINKEDIN_CLIENT_SECRET),
    },
    {
      id: 'discord',
      label: 'Discord',
      enabled: Boolean(env.DISCORD_CLIENT_ID && env.DISCORD_CLIENT_SECRET),
    },
    {
      id: 'facebook',
      label: 'Facebook',
      enabled: Boolean(env.FACEBOOK_CLIENT_ID && env.FACEBOOK_CLIENT_SECRET),
    },
    {
      id: 'microsoft',
      label: 'Microsoft',
      enabled: Boolean(env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET),
    },
    {
      id: 'apple',
      label: 'Apple',
      enabled: Boolean(
        env.APPLE_CLIENT_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY
      ),
    },
  ];
}

export function isProviderEnabled(env: AuthEnv, provider: OAuthProvider): boolean {
  return getProviderStatuses(env).some((p) => p.id === provider && p.enabled);
}

export function isBreakGlassEnabled(env: AuthEnv): boolean {
  const hash = (env.BREAK_GLASS_PASSWORD_HASH || '').trim();
  return Boolean(env.SESSION_SECRET && hash.startsWith('pbkdf2_sha256$'));
}

export function isMagicLinkEnabled(env: AuthEnv): boolean {
  return Boolean(env.SESSION_SECRET && env.DB && (env.RESEND_API_KEY || '').trim());
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64.trim());
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function verifyBreakGlassCredentials(
  env: AuthEnv,
  username: string,
  password: string
): Promise<boolean> {
  if (!isBreakGlassEnabled(env)) return false;

  const expectedUser = (env.BREAK_GLASS_USERNAME || 'admin').trim().toLowerCase();
  const providedUser = username.trim().toLowerCase();

  const [expectedUserHash, providedUserHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', utf8Encode(expectedUser)),
    crypto.subtle.digest('SHA-256', utf8Encode(providedUser)),
  ]);
  const userMatch = constantTimeEqual(new Uint8Array(expectedUserHash), new Uint8Array(providedUserHash));

  const stored = (env.BREAK_GLASS_PASSWORD_HASH || '').trim();
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;

  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 10000 || iterations > 100000) return false;

  try {
    const salt = base64ToBytes(parts[2]);
    const expectedHash = base64ToBytes(parts[3]);
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      utf8Encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derivedBits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
      keyMaterial,
      expectedHash.length * 8
    );
    const passMatch = constantTimeEqual(new Uint8Array(derivedBits), expectedHash);
    return userMatch && passMatch;
  } catch {
    return false;
  }
}

function getSigningSecret(env: AuthEnv): string {
  // Always configure SESSION_SECRET in production Workers secrets.
  return (env.SESSION_SECRET || '').trim();
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function utf8Encode(str: string): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode(str);
  const buf = new ArrayBuffer(encoded.byteLength);
  const out = new Uint8Array(buf);
  out.set(encoded);
  return out;
}

function utf8Decode(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

export function randomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

export async function sha256Base64Url(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', utf8Encode(input));
  return base64UrlEncode(new Uint8Array(digest));
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    utf8Encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function signToken(payload: Record<string, unknown>, secret: string): Promise<string> {
  const body = base64UrlEncode(utf8Encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, utf8Encode(body));
  return `${body}.${base64UrlEncode(new Uint8Array(sig))}`;
}

async function verifyToken<T extends Record<string, unknown>>(
  token: string,
  secret: string
): Promise<T | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sigStr] = parts;
  if (!body || !sigStr) return null;
  try {
    const key = await importHmacKey(secret);
    const sigBytes = base64UrlDecode(sigStr);
    const ok = await crypto.subtle.verify('HMAC', key, sigBytes, utf8Encode(body));
    if (!ok) return null;
    const parsed = JSON.parse(utf8Decode(base64UrlDecode(body))) as T;
    if (typeof parsed.exp === 'number' && Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get('cookie') || '';
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function isHttpsRequest(request: Request): boolean {
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return true;
  }
}

export function sanitizeReturnTo(raw: string | null | undefined): string {
  if (!raw) return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  return trimmed.slice(0, 300);
}

export async function createOAuthStateCookie(
  request: Request,
  env: AuthEnv,
  data: { state: string; verifier: string; provider: OAuthProvider; returnTo: string }
): Promise<string> {
  const secret = getSigningSecret(env);
  if (!secret) throw new Error('SESSION_SECRET is not configured');

  const token = await signToken(
    {
      ...data,
      exp: Date.now() + OAUTH_STATE_TTL_SECONDS * 1000,
    },
    secret
  );
  const secure = isHttpsRequest(request);
  // Apple uses response_mode=form_post (cross-site POST), which requires SameSite=None; Secure on HTTPS.
  const sameSite = data.provider === 'apple' && secure ? 'None' : 'Lax';
  return [
    `${OAUTH_STATE_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `SameSite=${sameSite}`,
    `Max-Age=${OAUTH_STATE_TTL_SECONDS}`,
    secure ? 'Secure' : '',
  ]
    .filter(Boolean)
    .join('; ');
}

export async function readOAuthStateCookie(
  request: Request,
  env: AuthEnv
): Promise<{ state: string; verifier: string; provider: OAuthProvider; returnTo: string } | null> {
  const secret = getSigningSecret(env);
  if (!secret) return null;
  const cookies = parseCookies(request);
  const raw = cookies[OAUTH_STATE_COOKIE];
  if (!raw) return null;
  return verifyToken<{ state: string; verifier: string; provider: OAuthProvider; returnTo: string }>(
    raw,
    secret
  );
}

export function clearOAuthStateCookie(request: Request): string {
  const secure = isHttpsRequest(request);
  return [`${OAUTH_STATE_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0', secure ? 'Secure' : '']
    .filter(Boolean)
    .join('; ');
}

export async function createSessionCookie(
  request: Request,
  env: AuthEnv,
  user: UserRecord
): Promise<string> {
  const secret = getSigningSecret(env);
  if (!secret) throw new Error('SESSION_SECRET is not configured');

  const token = await signToken(
    {
      uid: user.id,
      name: user.name,
      email: user.email,
      avatarUrl: user.avatar_url,
      provider: user.provider,
      role: user.role,
      exp: Date.now() + SESSION_TTL_SECONDS * 1000,
    },
    secret
  );
  const secure = isHttpsRequest(request);
  return [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`,
    secure ? 'Secure' : '',
  ]
    .filter(Boolean)
    .join('; ');
}

export function clearSessionCookie(request: Request): string {
  const secure = isHttpsRequest(request);
  return [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0', secure ? 'Secure' : '']
    .filter(Boolean)
    .join('; ');
}

function recordToAuthUser(record: UserRecord, env: AuthEnv): AuthUser {
  const role: UserRole = isBootstrappedAdmin(env, record.id, record.email) ? 'admin' : record.role;
  const safeName =
    record.provider === 'breakglass' || record.id === 'breakglass:admin' ? 'Justin Cook' : record.name;
  return {
    id: record.id,
    provider: record.provider,
    email: record.email,
    name: safeName,
    avatarUrl: record.avatar_url,
    role,
    banned: Boolean(record.banned),
    banReason: record.ban_reason,
  };
}

export async function getAuthUser(request: Request, env: AuthEnv): Promise<AuthUser | null> {
  const secret = getSigningSecret(env);
  if (!secret) return null;

  const cookies = parseCookies(request);
  const raw = cookies[SESSION_COOKIE];
  if (!raw) return null;

  const payload = await verifyToken<{
    uid?: string;
    name?: string;
    email?: string | null;
    avatarUrl?: string | null;
    provider?: string;
    role?: UserRole;
  }>(raw, secret);

  if (!payload || !payload.uid) return null;

  // Always check live D1 user record so bans and role changes apply immediately.
  if (env.DB) {
    const dbUser = await getUserById(env.DB, payload.uid);
    if (!dbUser) return null;
    return recordToAuthUser(dbUser, env);
  }

  // Fallback when DB is not bound in local preview
  const fallbackRole: UserRole = isBootstrappedAdmin(env, payload.uid, payload.email)
    ? 'admin'
    : payload.role || 'user';
  const safeName =
    payload.provider === 'breakglass' || payload.uid === 'breakglass:admin'
      ? 'Justin Cook'
      : payload.name || 'Member';
  return {
    id: payload.uid,
    provider: payload.provider || 'oidc',
    email: payload.email || null,
    name: safeName,
    avatarUrl: payload.avatarUrl || null,
    role: fallbackRole,
    banned: false,
    banReason: null,
  };
}

export function authJsonResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  });
}

export async function requireAuth(
  request: Request,
  env: AuthEnv
): Promise<{ ok: true; user: AuthUser } | { ok: false; response: Response }> {
  const user = await getAuthUser(request, env);
  if (!user) {
    return {
      ok: false,
      response: authJsonResponse(
        {
          ok: false,
          authRequired: true,
          message: 'Please sign in to continue.',
        },
        401
      ),
    };
  }
  if (user.banned) {
    return {
      ok: false,
      response: authJsonResponse(
        {
          ok: false,
          banned: true,
          message: user.banReason
            ? `Your account is currently suspended: ${user.banReason}`
            : 'Your account is currently suspended from posting or interacting.',
        },
        403
      ),
    };
  }
  return { ok: true, user };
}

export async function requireRole(
  request: Request,
  env: AuthEnv,
  check: (role: UserRole) => boolean,
  deniedMessage = 'You do not have permission to perform this action.'
): Promise<{ ok: true; user: AuthUser } | { ok: false; response: Response }> {
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth;
  if (!check(auth.user.role)) {
    return {
      ok: false,
      response: authJsonResponse({ ok: false, message: deniedMessage }, 403),
    };
  }
  return auth;
}

export function getCallbackUrl(request: Request, provider: OAuthProvider): string {
  const url = new URL(request.url);
  return `${url.origin}/api/auth/callback/${provider}`;
}

export async function buildAuthorizeUrl(
  request: Request,
  env: AuthEnv,
  provider: OAuthProvider,
  state: string,
  verifier: string
): Promise<string> {
  const redirectUri = getCallbackUrl(request, provider);
  const codeChallenge = await sha256Base64Url(verifier);

  if (provider === 'google') {
    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID || '',
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  if (provider === 'github') {
    const params = new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID || '',
      redirect_uri: redirectUri,
      scope: 'read:user user:email',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  if (provider === 'linkedin') {
    const authUrl = new URL('https://www.linkedin.com/oauth/v2/authorization');
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', env.LINKEDIN_CLIENT_ID || '');
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', 'openid profile email');
    authUrl.searchParams.set('state', state);
    return authUrl.toString();
  }

  if (provider === 'discord') {
    const authUrl = new URL('https://discord.com/oauth2/authorize');
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', env.DISCORD_CLIENT_ID || '');
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', 'identify email');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    return authUrl.toString();
  }

  if (provider === 'facebook') {
    const authUrl = new URL('https://www.facebook.com/dialog/oauth');
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', env.FACEBOOK_CLIENT_ID || '');
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', 'public_profile email');
    authUrl.searchParams.set('state', state);
    return authUrl.toString();
  }

  if (provider === 'microsoft') {
    const params = new URLSearchParams({
      client_id: env.MICROSOFT_CLIENT_ID || '',
      redirect_uri: redirectUri,
      response_type: 'code',
      response_mode: 'query',
      scope: 'openid profile email',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });
    return `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`;
  }

  // Apple Sign In (uses response_mode=form_post when requesting name/email scope)
  const params = new URLSearchParams({
    client_id: env.APPLE_CLIENT_ID || '',
    redirect_uri: redirectUri,
    response_type: 'code',
    response_mode: 'form_post',
    scope: 'name email',
    state,
  });
  return `https://appleid.apple.com/auth/authorize?${params.toString()}`;
}

function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const parts = jwt.split('.');
  if (parts.length < 2) throw new Error('Invalid JWT');
  return JSON.parse(utf8Decode(base64UrlDecode(parts[1]))) as Record<string, unknown>;
}

async function generateAppleClientSecret(env: AuthEnv): Promise<string> {
  const clientId = env.APPLE_CLIENT_ID || '';
  const teamId = env.APPLE_TEAM_ID || '';
  const keyId = env.APPLE_KEY_ID || '';
  const rawPem = (env.APPLE_PRIVATE_KEY || '').replace(/\\n/g, '\n');

  const pemBody = rawPem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');

  const binary = atob(pemBody);
  const keyData = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    keyData[i] = binary.charCodeAt(i);
  }

  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    keyData.buffer,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(utf8Encode(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' })));
  const claims = base64UrlEncode(
    utf8Encode(
      JSON.stringify({
        iss: teamId,
        iat: now,
        exp: now + 300,
        aud: 'https://appleid.apple.com',
        sub: clientId,
      })
    )
  );
  const signingInput = `${header}.${claims}`;
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    utf8Encode(signingInput)
  );
  return `${signingInput}.${base64UrlEncode(new Uint8Array(sig))}`;
}

export async function exchangeCodeAndUpsertUser(
  request: Request,
  env: AuthEnv,
  provider: OAuthProvider,
  code: string,
  verifier: string,
  appleUserName?: string
): Promise<UserRecord> {
  const redirectUri = getCallbackUrl(request, provider);

  if (provider === 'google') {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID || '',
        client_secret: env.GOOGLE_CLIENT_SECRET || '',
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: verifier,
      }),
    });
    if (!tokenRes.ok) throw new Error(`Google token exchange failed (${tokenRes.status})`);
    const tokens = (await tokenRes.json()) as { access_token?: string; id_token?: string };

    const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token || ''}` },
    });
    if (!infoRes.ok) throw new Error(`Google userinfo failed (${infoRes.status})`);
    const info = (await infoRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
    };
    if (!info.sub) throw new Error('Missing Google subject');

    return upsertUser(env.DB, env, {
      id: `google:${info.sub}`,
      provider: 'google',
      providerSub: info.sub,
      email: info.email ? info.email.toLowerCase() : null,
      name: (info.name || info.email?.split('@')[0] || 'Google User').slice(0, 80),
      avatarUrl: info.picture || null,
    });
  }

  if (provider === 'github') {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        code,
        client_id: env.GITHUB_CLIENT_ID || '',
        client_secret: env.GITHUB_CLIENT_SECRET || '',
        redirect_uri: redirectUri,
        code_verifier: verifier,
      }),
    });
    if (!tokenRes.ok) throw new Error(`GitHub token exchange failed (${tokenRes.status})`);
    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) throw new Error('Missing GitHub access token');

    const userHeaders = {
      Authorization: `Bearer ${tokens.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'www-personal-auth',
    };
    const userRes = await fetch('https://api.github.com/user', { headers: userHeaders });
    if (!userRes.ok) throw new Error(`GitHub user fetch failed (${userRes.status})`);
    const ghUser = (await userRes.json()) as {
      id?: number;
      login?: string;
      name?: string;
      email?: string | null;
      avatar_url?: string;
    };
    if (!ghUser.id) throw new Error('Missing GitHub user ID');

    let email = ghUser.email ? ghUser.email.toLowerCase() : null;
    if (!email) {
      const emailsRes = await fetch('https://api.github.com/user/emails', { headers: userHeaders });
      if (emailsRes.ok) {
        const list = (await emailsRes.json()) as Array<{
          email: string;
          primary: boolean;
          verified: boolean;
        }>;
        const primary = list.find((e) => e.primary && e.verified) || list.find((e) => e.verified);
        if (primary) email = primary.email.toLowerCase();
      }
    }

    return upsertUser(env.DB, env, {
      id: `github:${ghUser.id}`,
      provider: 'github',
      providerSub: String(ghUser.id),
      email,
      name: (ghUser.name || ghUser.login || 'GitHub User').slice(0, 80),
      avatarUrl: ghUser.avatar_url || null,
    });
  }

  if (provider === 'linkedin') {
    const tokenRes = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: env.LINKEDIN_CLIENT_ID || '',
        client_secret: env.LINKEDIN_CLIENT_SECRET || '',
        redirect_uri: redirectUri,
      }),
    });
    if (!tokenRes.ok) throw new Error(`LinkedIn token exchange failed (${tokenRes.status})`);
    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) throw new Error('Missing LinkedIn access token');

    const infoRes = await fetch('https://api.linkedin.com/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!infoRes.ok) throw new Error(`LinkedIn userinfo failed (${infoRes.status})`);
    const info = (await infoRes.json()) as {
      sub?: string;
      name?: string;
      email?: string;
      picture?: string;
    };
    if (!info.sub) throw new Error('Missing LinkedIn subject');

    return upsertUser(env.DB, env, {
      id: `linkedin:${info.sub}`,
      provider: 'linkedin',
      providerSub: info.sub,
      email: info.email ? info.email.toLowerCase() : null,
      name: (info.name || info.email?.split('@')[0] || 'LinkedIn User').slice(0, 80),
      avatarUrl: info.picture || null,
    });
  }

  if (provider === 'discord') {
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: env.DISCORD_CLIENT_ID || '',
        client_secret: env.DISCORD_CLIENT_SECRET || '',
        redirect_uri: redirectUri,
        code_verifier: verifier,
      }),
    });
    if (!tokenRes.ok) throw new Error(`Discord token exchange failed (${tokenRes.status})`);
    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) throw new Error('Missing Discord access token');

    const infoRes = await fetch('https://discord.com/api/v10/users/@me', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!infoRes.ok) throw new Error(`Discord user fetch failed (${infoRes.status})`);
    const info = (await infoRes.json()) as {
      id?: string;
      username?: string;
      global_name?: string | null;
      email?: string | null;
    };
    if (!info.id) throw new Error('Missing Discord user ID');

    return upsertUser(env.DB, env, {
      id: `discord:${info.id}`,
      provider: 'discord',
      providerSub: info.id,
      email: info.email ? info.email.toLowerCase() : null,
      name: (info.global_name || info.username || 'Discord User').slice(0, 80),
      avatarUrl: null,
    });
  }

  if (provider === 'facebook') {
    const tokenRes = await fetch('https://graph.facebook.com/oauth/access_token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.FACEBOOK_CLIENT_ID || '',
        client_secret: env.FACEBOOK_CLIENT_SECRET || '',
        redirect_uri: redirectUri,
      }),
    });
    if (!tokenRes.ok) throw new Error(`Facebook token exchange failed (${tokenRes.status})`);
    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) throw new Error('Missing Facebook access token');

    const fbUrl = new URL('/me', 'https://graph.facebook.com');
    fbUrl.searchParams.set('fields', 'id,name,email');
    fbUrl.searchParams.set('access_token', tokens.access_token);
    const infoRes = await fetch(fbUrl.toString());
    if (!infoRes.ok) throw new Error(`Facebook user fetch failed (${infoRes.status})`);
    const info = (await infoRes.json()) as {
      id?: string;
      name?: string;
      email?: string;
    };
    if (!info.id) throw new Error('Missing Facebook user ID');

    return upsertUser(env.DB, env, {
      id: `facebook:${info.id}`,
      provider: 'facebook',
      providerSub: info.id,
      email: info.email ? info.email.toLowerCase() : null,
      name: (info.name || info.email?.split('@')[0] || 'Facebook User').slice(0, 80),
      avatarUrl: null,
    });
  }

  if (provider === 'microsoft') {
    const tokenRes = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.MICROSOFT_CLIENT_ID || '',
        client_secret: env.MICROSOFT_CLIENT_SECRET || '',
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: verifier,
      }),
    });
    if (!tokenRes.ok) throw new Error(`Microsoft token exchange failed (${tokenRes.status})`);
    const tokens = (await tokenRes.json()) as { id_token?: string };
    if (!tokens.id_token) throw new Error('Missing Microsoft ID token');

    const claims = decodeJwtPayload(tokens.id_token);
    const sub = String(claims.oid || claims.sub || '');
    if (!sub) throw new Error('Missing Microsoft subject');
    const rawEmail = String(claims.email || claims.preferred_username || '').trim().toLowerCase();
    const email = rawEmail.includes('@') ? rawEmail : null;
    const name = String(claims.name || (email ? email.split('@')[0] : 'Microsoft User')).slice(0, 80);

    return upsertUser(env.DB, env, {
      id: `microsoft:${sub}`,
      provider: 'microsoft',
      providerSub: sub,
      email,
      name,
      avatarUrl: null,
    });
  }

  // Apple Sign In
  const clientSecret = await generateAppleClientSecret(env);
  const tokenRes = await fetch('https://appleid.apple.com/auth/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.APPLE_CLIENT_ID || '',
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  if (!tokenRes.ok) throw new Error(`Apple token exchange failed (${tokenRes.status})`);
  const tokens = (await tokenRes.json()) as { id_token?: string };
  if (!tokens.id_token) throw new Error('Missing Apple ID token');

  const claims = decodeJwtPayload(tokens.id_token);
  const sub = String(claims.sub || '');
  if (!sub) throw new Error('Missing Apple subject');
  const rawEmail = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : null;
  const fallbackName = rawEmail ? rawEmail.split('@')[0] : 'Apple User';
  const name = (appleUserName && appleUserName.trim()) || fallbackName;

  return upsertUser(env.DB, env, {
    id: `apple:${sub}`,
    provider: 'apple',
    providerSub: sub,
    email: rawEmail,
    name: name.slice(0, 80),
    avatarUrl: null,
  });
}
