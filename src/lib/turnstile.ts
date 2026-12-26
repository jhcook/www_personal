export interface TurnstileEnv {
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
}

export interface TurnstileVerification {
  ok: boolean;
  enforced: boolean;
  error?: string;
}

export function getTurnstileSiteKey(env?: TurnstileEnv): string | null {
  const runtimeKey = typeof env?.TURNSTILE_SITE_KEY === 'string' ? env.TURNSTILE_SITE_KEY.trim() : '';
  if (runtimeKey) return runtimeKey;
  const buildKey =
    typeof import.meta.env?.PUBLIC_TURNSTILE_SITE_KEY === 'string'
      ? import.meta.env.PUBLIC_TURNSTILE_SITE_KEY.trim()
      : '';
  return buildKey || null;
}

export async function verifyTurnstileToken(
  request: Request,
  env: TurnstileEnv | undefined,
  token: unknown
): Promise<TurnstileVerification> {
  const secret = typeof env?.TURNSTILE_SECRET_KEY === 'string' ? env.TURNSTILE_SECRET_KEY.trim() : '';
  if (!secret) {
    // Allow local development before keys are provisioned; strictly enforced once TURNSTILE_SECRET_KEY is set
    return { ok: true, enforced: false };
  }

  const responseToken = typeof token === 'string' ? token.trim() : '';
  if (!responseToken) {
    return {
      ok: false,
      enforced: true,
      error: 'Please complete the human verification check and try again.',
    };
  }

  const form = new URLSearchParams();
  form.set('secret', secret);
  form.set('response', responseToken);
  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (ip) {
    form.set('remoteip', ip);
  }

  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    if (!res.ok) {
      return {
        ok: false,
        enforced: true,
        error: 'Human verification service could not be reached. Please try again.',
      };
    }

    const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (!data.success) {
      return {
        ok: false,
        enforced: true,
        error: 'Human verification failed or expired. Please try again.',
      };
    }

    return { ok: true, enforced: true };
  } catch {
    return {
      ok: false,
      enforced: true,
      error: 'Could not verify human check right now. Please try again.',
    };
  }
}
