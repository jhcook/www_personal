import type { APIRoute } from 'astro';
import { authJsonResponse, canPublish, requireAuth, type AuthEnv } from '../../../../lib/auth';
import {
  buildResearchPrompt,
  buildSearchQueries,
  extractJsonObject,
  resolveGhostwireLLM,
  sleep,
  type GhostwireEngagement,
  type GhostwireEnv,
  type WebSearchHit,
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

  const body = (await request.json().catch(() => null)) as { id?: string; allowRemote?: boolean } | null;
  const id = String(body?.id ?? '').trim();
  const allowRemote = Boolean(body?.allowRemote);
  if (!id) return authJsonResponse({ ok: false, message: 'Missing engagement id.' }, 400);

  const row = await env.DB.prepare('SELECT * FROM ghostwire_engagements WHERE id = ?')
    .bind(id)
    .first<GhostwireEngagement>();
  if (!row) return authJsonResponse({ ok: false, message: 'Engagement not found.' }, 404);

  const llm = resolveGhostwireLLM(env, { allowRemote });
  if (!llm) {
    return authJsonResponse(
      {
        ok: false,
        message: allowRemote
          ? 'No LLM configured. Set OMLX_URL locally, or configure GEMINI_API_KEY / Cloudflare Workers AI.'
          : 'Local-Only mode is active and no local LLM (OMLX_URL or LOCAL_LLM_URL) is configured. Start oMLX or switch Compute Mode to Remote Cloud (Paid).',
      },
      allowRemote ? 503 : 400
    );
  }

  const webEvidence: WebSearchHit[] = [];
  if (llm.searchWeb) {
    const queries = buildSearchQueries(row.title, row.topic);
    const seenUrls = new Set<string>();
    for (let i = 0; i < queries.length; i++) {
      if (i > 0) await sleep(350);
      let hits = await llm.searchWeb(queries[i]);
      if (hits.length === 0) {
        await sleep(450);
        hits = await llm.searchWeb(queries[i]);
      }
      for (const hit of hits) {
        if (!seenUrls.has(hit.url) && webEvidence.length < 12) {
          seenUrls.add(hit.url);
          webEvidence.push(hit);
        }
      }
    }
  }

  try {
    const prompt = buildResearchPrompt(row.title, row.topic, row.audience, row.persona, webEvidence);
    const res = await llm.complete([{ role: 'user', content: prompt }], {
      json: true,
      temperature: 0.35,
      useSearch: true,
    });
    const parsed = extractJsonObject(res.text);
    const researchNotes = Array.isArray(parsed?.research_notes)
      ? parsed.research_notes.map(String).filter(Boolean)
      : [];
    const questions = Array.isArray(parsed?.questions)
      ? parsed.questions.map(String).filter(Boolean)
      : [];

    if (researchNotes.length === 0 || questions.length === 0) {
      return authJsonResponse({ ok: false, message: 'LLM returned incomplete research JSON.' }, 502);
    }

    const now = new Date().toISOString();
    const nextStage = row.stage === 'idea' ? 'research' : row.stage;
    await env.DB.prepare(
      `UPDATE ghostwire_engagements
       SET research_notes = ?, questions_json = ?, stage = ?, updated_at = ?
       WHERE id = ?`
    )
      .bind(JSON.stringify(researchNotes), JSON.stringify(questions), nextStage, now, id)
      .run();

    return authJsonResponse({
      ok: true,
      provider: `${res.provider}${webEvidence.length > 0 ? `+web(${webEvidence.length})` : ''}`,
      webSourcesCount: webEvidence.length,
      research_notes: researchNotes,
      questions,
      stage: nextStage,
    });
  } catch (err) {
    return authJsonResponse(
      { ok: false, message: err instanceof Error ? err.message : 'Research pass failed.' },
      502
    );
  }
};
