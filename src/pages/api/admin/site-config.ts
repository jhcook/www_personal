import type { APIRoute } from 'astro';
import { authJsonResponse, isAdmin, requireRole, type AuthEnv } from '../../../lib/auth';
import {
  getAppearanceConfig,
  getContactConfig,
  getCvConfig,
  getHomeConfig,
  resetSiteConfig,
  sanitizeAppearanceConfig,
  saveSiteConfig,
} from '../../../lib/cms';
import { recordAudit } from '../../../lib/db';

export const prerender = false;

const VALID_KEYS = new Set(['home', 'cv', 'contact', 'appearance']);

export const GET: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireRole(request, env, isAdmin, 'Admin role required.');
  if (!auth.ok) return auth.response;

  const [home, cv, contact, appearance] = await Promise.all([
    getHomeConfig(env.DB),
    getCvConfig(env.DB),
    getContactConfig(env.DB),
    getAppearanceConfig(env.DB),
  ]);

  return authJsonResponse({ ok: true, home, cv, contact, appearance });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireRole(request, env, isAdmin, 'Only admins can edit core site settings.');
  if (!auth.ok) return auth.response;

  const db = env.DB;
  if (!db) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const body = (await request.json().catch(() => null)) as {
    key?: unknown;
    value?: unknown;
    reset?: unknown;
  } | null;

  const key = typeof body?.key === 'string' ? body.key.trim().toLowerCase() : '';
  if (!VALID_KEYS.has(key)) {
    return authJsonResponse(
      { ok: false, message: 'Invalid config section (use home, cv, contact, or appearance).' },
      400
    );
  }

  const typedKey = key as 'home' | 'cv' | 'contact' | 'appearance';

  if (body?.reset === true) {
    await resetSiteConfig(db, typedKey);
    await recordAudit(db, auth.user, 'site_config.reset', 'site_config', typedKey, `Reset ${typedKey} to defaults`);
    return authJsonResponse({ ok: true, message: `Reset ${typedKey} to default settings.` });
  }

  if (!body?.value || typeof body.value !== 'object') {
    return authJsonResponse({ ok: false, message: 'Missing config payload.' }, 400);
  }

  const valueToSave =
    typedKey === 'appearance'
      ? sanitizeAppearanceConfig(body.value as Record<string, unknown>)
      : body.value;

  await saveSiteConfig(db, typedKey, valueToSave, auth.user.id);
  await recordAudit(db, auth.user, 'site_config.update', 'site_config', typedKey, `Updated ${typedKey} settings`);

  return authJsonResponse({ ok: true, message: `Saved ${typedKey} changes.` });
};
