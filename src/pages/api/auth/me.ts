import type { APIRoute } from 'astro';
import {
  authJsonResponse,
  canAccessStudio,
  canModerate,
  canPublish,
  getAuthUser,
  getProviderStatuses,
  isAdmin,
  isBreakGlassEnabled,
  isMagicLinkEnabled,
  type AuthEnv,
} from '../../../lib/auth';
import { userOwnsAnyPage } from '../../../lib/cms';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const providers = getProviderStatuses(env);
  const breakGlassEnabled = isBreakGlassEnabled(env);
  const magicLinkEnabled = isMagicLinkEnabled(env);
  const authConfigured =
    Boolean(env.SESSION_SECRET) && (providers.some((p) => p.enabled) || magicLinkEnabled || breakGlassEnabled);
  const user = await getAuthUser(request, env);
  const isPageOwner = user && !user.banned ? await userOwnsAnyPage(env.DB, user.id) : false;

  return authJsonResponse({
    ok: true,
    authenticated: Boolean(user),
    authConfigured,
    breakGlassEnabled,
    magicLinkEnabled,
    providers,
    user: user
      ? {
          id: user.id,
          name: user.name,
          email: user.email,
          avatarUrl: user.avatarUrl,
          provider: user.provider,
          role: user.role,
          banned: user.banned,
          banReason: user.banReason,
          permissions: {
            canModerate: canModerate(user.role),
            canPublish: canPublish(user.role),
            isPageOwner,
            canAccessStudio: canAccessStudio(user.role) || isPageOwner,
            isAdmin: isAdmin(user.role),
          },
        }
      : null,
  });
};
