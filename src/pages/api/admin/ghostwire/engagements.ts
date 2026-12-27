import type { APIRoute } from 'astro';
import { authJsonResponse, canPublish, requireAuth, type AuthEnv } from '../../../../lib/auth';
import { generateId, recordAudit, toSlug } from '../../../../lib/db';
import type { GhostwireEngagement } from '../../../../lib/ghostwire';

export const prerender = false;

export const GET: APIRoute = async ({ request, url, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;
  if (!canPublish(auth.user.role)) {
    return authJsonResponse({ ok: false, message: 'Admin or Publisher role required.' }, 403);
  }
  if (!env.DB) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const id = (url.searchParams.get('id') || '').trim();
  if (id) {
    const row = await env.DB.prepare('SELECT * FROM ghostwire_engagements WHERE id = ?')
      .bind(id)
      .first<GhostwireEngagement>();
    if (!row) return authJsonResponse({ ok: false, message: 'Engagement not found.' }, 404);
    return authJsonResponse({ ok: true, engagement: row });
  }

  const res = await env.DB.prepare(
    'SELECT * FROM ghostwire_engagements ORDER BY updated_at DESC LIMIT 100'
  ).all<GhostwireEngagement>();
  return authJsonResponse({ ok: true, engagements: res.results || [] });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;
  if (!canPublish(auth.user.role)) {
    return authJsonResponse({ ok: false, message: 'Admin or Publisher role required.' }, 403);
  }
  if (!env.DB) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return authJsonResponse({ ok: false, message: 'Invalid JSON body.' }, 400);

  const title = String(body.title ?? '').trim().slice(0, 140);
  const topic = String(body.topic ?? '').trim().slice(0, 400);
  const audience = String(body.audience ?? '').trim().slice(0, 200);
  const topicSlug = toSlug(String(body.topicSlug ?? 'field-notes-and-essays')) || 'field-notes-and-essays';
  const category = String(body.category ?? 'Field Note').trim().slice(0, 48) || 'Field Note';
  const persona = ['blogger', 'reporter', 'anchor', 'podcast'].includes(String(body.persona ?? ''))
    ? String(body.persona)
    : 'blogger';

  if (title.length < 3 || topic.length < 3) {
    return authJsonResponse({ ok: false, message: 'Title and topic must each be at least 3 characters.' }, 400);
  }

  const id = generateId('gw');
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO ghostwire_engagements (
      id, title, topic, audience, topic_slug, category, persona, stage,
      research_notes, questions_json, transcript_json, latest_draft,
      author_id, author_name, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'idea', '[]', '[]', '[]', '', ?, ?, ?, ?)`
  )
    .bind(id, title, topic, audience, topicSlug, category, persona, auth.user.id, auth.user.name, now, now)
    .run();

  await recordAudit(env.DB, auth.user, 'ghostwire.create', 'engagement', id, `Created "${title}"`);
  const created = await env.DB.prepare('SELECT * FROM ghostwire_engagements WHERE id = ?')
    .bind(id)
    .first<GhostwireEngagement>();

  return authJsonResponse({ ok: true, id, engagement: created }, 201);
};

export const PATCH: APIRoute = async ({ request, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;
  if (!canPublish(auth.user.role)) {
    return authJsonResponse({ ok: false, message: 'Admin or Publisher role required.' }, 403);
  }
  if (!env.DB) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const id = String(body?.id ?? '').trim();
  if (!body || !id) return authJsonResponse({ ok: false, message: 'Missing engagement id.' }, 400);

  const existing = await env.DB.prepare('SELECT * FROM ghostwire_engagements WHERE id = ?')
    .bind(id)
    .first<GhostwireEngagement>();
  if (!existing) return authJsonResponse({ ok: false, message: 'Engagement not found.' }, 404);

  const now = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE ghostwire_engagements
     SET title = ?,
         topic = ?,
         audience = ?,
         topic_slug = ?,
         category = ?,
         persona = ?,
         stage = ?,
         research_notes = ?,
         questions_json = ?,
         transcript_json = ?,
         latest_draft = ?,
         cover_image = ?,
         cover_prompt = ?,
         updated_at = ?
     WHERE id = ?`
  )
    .bind(
      typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 140) : existing.title,
      typeof body.topic === 'string' && body.topic.trim() ? body.topic.trim().slice(0, 400) : existing.topic,
      typeof body.audience === 'string' ? body.audience.trim().slice(0, 200) : existing.audience,
      typeof body.topicSlug === 'string' && body.topicSlug.trim()
        ? toSlug(body.topicSlug)
        : existing.topic_slug,
      typeof body.category === 'string' && body.category.trim()
        ? body.category.trim().slice(0, 48)
        : existing.category,
      typeof body.persona === 'string' && body.persona.trim() ? body.persona.trim() : existing.persona,
      typeof body.stage === 'string' && body.stage.trim() ? body.stage.trim() : existing.stage,
      Array.isArray(body.research_notes) ? JSON.stringify(body.research_notes) : existing.research_notes,
      Array.isArray(body.questions) ? JSON.stringify(body.questions) : existing.questions_json,
      Array.isArray(body.transcript) ? JSON.stringify(body.transcript) : existing.transcript_json,
      typeof body.latest_draft === 'string' ? body.latest_draft : existing.latest_draft,
      typeof body.cover_image === 'string' ? body.cover_image.trim() || null : existing.cover_image,
      typeof body.cover_prompt === 'string' ? body.cover_prompt.trim() || null : existing.cover_prompt,
      now,
      id
    )
    .run();

  const updated = await env.DB.prepare('SELECT * FROM ghostwire_engagements WHERE id = ?')
    .bind(id)
    .first<GhostwireEngagement>();
  return authJsonResponse({ ok: true, engagement: updated });
};

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const env = ((locals as { runtime?: { env?: AuthEnv } })?.runtime?.env || {}) as AuthEnv;
  const auth = await requireAuth(request, env);
  if (!auth.ok) return auth.response;
  if (!canPublish(auth.user.role)) {
    return authJsonResponse({ ok: false, message: 'Admin or Publisher role required.' }, 403);
  }
  if (!env.DB) return authJsonResponse({ ok: false, message: 'Database is not connected.' }, 503);

  const id = (url.searchParams.get('id') || '').trim();
  if (!id) return authJsonResponse({ ok: false, message: 'Missing engagement id.' }, 400);

  await env.DB.prepare('DELETE FROM ghostwire_engagements WHERE id = ?').bind(id).run();
  await recordAudit(env.DB, auth.user, 'ghostwire.delete', 'engagement', id, `Deleted engagement ${id}`);
  return authJsonResponse({ ok: true });
};
