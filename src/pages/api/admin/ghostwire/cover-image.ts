import type { APIRoute } from 'astro';
import { authJsonResponse, canPublish, requireAuth, type AuthEnv } from '../../../../lib/auth';
import { getAppearanceConfig } from '../../../../lib/cms';
import { generateId, recordAudit, toSlug } from '../../../../lib/db';
import {
  buildThemeCoverPrompt,
  generateThemeCoverImage,
  type GhostwireEngagement,
  type GhostwireEnv,
} from '../../../../lib/ghostwire';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv & GhostwireEnv } })?.runtime?.env || {}) as AuthEnv &
    GhostwireEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;
  if (!canPublish(auth.user.role)) {
    return authJsonResponse({ ok: false, message: 'Admin or Publisher role required.' }, 403);
  }
  if (!env.DB) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    prompt?: string;
    allowRemote?: boolean;
  } | null;
  const id = String(body?.id ?? '').trim();
  const allowRemote = Boolean(body?.allowRemote);
  if (!id) return authJsonResponse({ ok: false, message: 'Missing engagement id.' }, 400);

  const row = await env.DB.prepare('SELECT * FROM ghostwire_engagements WHERE id = ?')
    .bind(id)
    .first<GhostwireEngagement>();
  if (!row) return authJsonResponse({ ok: false, message: 'Engagement not found.' }, 404);

  const appearance = await getAppearanceConfig(env.DB);
  const fullPrompt = buildThemeCoverPrompt(
    row.title,
    row.topic,
    String(body?.prompt ?? ''),
    appearance
  );

  try {
    const img = await generateThemeCoverImage(env, fullPrompt, { allowRemote });
    const mediaId = generateId('img');
    const slug = toSlug(row.title) || 'post';
    const filename = `${slug}-cover.jpg`;
    const now = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO media (id, filename, content_type, size_bytes, data_base64, caption, page_slug, uploaded_by, uploaded_by_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`
    )
      .bind(
        mediaId,
        filename,
        img.contentType,
        img.sizeBytes,
        img.base64,
        `Cover image for "${row.title}"`,
        auth.user.id,
        auth.user.name,
        now
      )
      .run();

    const coverUrl = `/api/media/${mediaId}`;
    await env.DB.prepare(
      `UPDATE ghostwire_engagements SET cover_image = ?, cover_prompt = ?, updated_at = ? WHERE id = ?`
    )
      .bind(coverUrl, fullPrompt, now, id)
      .run();

    await recordAudit(
      env.DB,
      auth.user,
      'ghostwire.cover_image',
      'media',
      mediaId,
      `Generated theme-aligned cover for "${row.title}" via ${img.provider}`
    );

    return authJsonResponse({
      ok: true,
      mediaId,
      coverImage: coverUrl,
      prompt: fullPrompt,
      provider: img.provider,
    });
  } catch (err) {
    return authJsonResponse(
      { ok: false, message: err instanceof Error ? err.message : 'Cover image generation failed.' },
      502
    );
  }
};
