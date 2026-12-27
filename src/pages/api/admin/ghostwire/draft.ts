import type { APIRoute } from 'astro';
import { authJsonResponse, canPublish, requireAuth, type AuthEnv } from '../../../../lib/auth';
import {
  applySourcesFooter,
  buildDraftPrompt,
  buildFactCheckExtractPrompt,
  collectVerifiedSources,
  extractJsonObject,
  resolveGhostwireLLM,
  safeJson,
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

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    persona?: string;
    includeSources?: boolean;
    allowRemote?: boolean;
  } | null;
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

  const persona = body?.persona || row.persona || 'blogger';
  const includeSources = body?.includeSources !== false;
  const researchNotes = safeJson<string[]>(row.research_notes, []);
  const transcript = safeJson<Array<{ role: string; text: string }>>(row.transcript_json, []);

  const factCheckEvidence: WebSearchHit[] = [];
  let factCheckQueries: string[] = [];

  if (llm.searchWeb && transcript.some((t) => t.role === 'user' && t.text.trim())) {
    try {
      const extractPrompt = buildFactCheckExtractPrompt(row.topic || row.title, transcript);
      const extractRes = await llm.complete([{ role: 'user', content: extractPrompt }], {
        json: true,
        temperature: 0.2,
      });
      const parsed = extractJsonObject(extractRes.text);
      if (parsed && Array.isArray(parsed.queries)) {
        factCheckQueries = parsed.queries
          .map((q) => String(q).trim())
          .filter((q) => q.length >= 3)
          .slice(0, 5);
      }
      const seenUrls = new Set<string>();
      for (let i = 0; i < factCheckQueries.length; i++) {
        if (i > 0) await sleep(350);
        let hits = await llm.searchWeb(factCheckQueries[i]);
        if (hits.length === 0) {
          await sleep(450);
          hits = await llm.searchWeb(factCheckQueries[i]);
        }
        for (const hit of hits.slice(0, 2)) {
          if (!seenUrls.has(hit.url) && factCheckEvidence.length < 10) {
            seenUrls.add(hit.url);
            factCheckEvidence.push(hit);
          }
        }
      }
    } catch {
      // Non-fatal: continue drafting with Research Notes
    }
  }

  try {
    const prompt = buildDraftPrompt(
      persona,
      row.title,
      row.topic,
      row.audience,
      researchNotes,
      transcript,
      factCheckEvidence,
      includeSources
    );
    const res = await llm.complete([{ role: 'user', content: prompt }], {
      temperature: 0.6,
      useSearch: !llm.searchWeb,
    });
    if (!res.text) {
      return authJsonResponse({ ok: false, message: 'LLM returned an empty draft.' }, 502);
    }

    const allSources = collectVerifiedSources(researchNotes, factCheckEvidence, res.sources ?? []);
    const draft = applySourcesFooter(res.text, includeSources, allSources);
    const nextStage = row.stage === 'published' ? 'published' : 'draft';
    const now = new Date().toISOString();

    await env.DB.prepare(
      `UPDATE ghostwire_engagements
       SET latest_draft = ?, persona = ?, stage = ?, updated_at = ?
       WHERE id = ?`
    )
      .bind(draft, persona, nextStage, now, id)
      .run();

    return authJsonResponse({
      ok: true,
      draft,
      persona,
      includeSources,
      stage: nextStage,
      provider: `${res.provider}${factCheckEvidence.length > 0 ? `+factcheck(${factCheckEvidence.length})` : ''}`,
      factCheckQueries,
      factCheckSourcesCount: factCheckEvidence.length,
    });
  } catch (err) {
    return authJsonResponse(
      { ok: false, message: err instanceof Error ? err.message : 'Draft generation failed.' },
      502
    );
  }
};
