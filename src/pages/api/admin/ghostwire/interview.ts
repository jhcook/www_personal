import type { APIRoute } from 'astro';
import { authJsonResponse, canPublish, requireAuth, type AuthEnv } from '../../../../lib/auth';
import {
  buildInterviewerSystemPrompt,
  resolveGhostwireLLM,
  safeJson,
  stripDirectionTags,
  type GhostwireEngagement,
  type GhostwireEnv,
} from '../../../../lib/ghostwire';

export const prerender = false;

interface Turn {
  role: 'host' | 'user';
  text: string;
  ts: string;
}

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
    action?: 'start' | 'reply' | 'clarify';
    userText?: string;
    allowRemote?: boolean;
  } | null;
  const id = String(body?.id ?? '').trim();
  const allowRemote = Boolean(body?.allowRemote);
  if (!id) return authJsonResponse({ ok: false, message: 'Missing engagement id.' }, 400);

  const row = await env.DB.prepare('SELECT * FROM ghostwire_engagements WHERE id = ?')
    .bind(id)
    .first<GhostwireEngagement>();
  if (!row) return authJsonResponse({ ok: false, message: 'Engagement not found.' }, 404);

  const researchNotes = safeJson<string[]>(row.research_notes, []);
  const questions = safeJson<string[]>(row.questions_json, []);
  const transcript = safeJson<Turn[]>(row.transcript_json, []);
  const action = body?.action || 'reply';
  const now = new Date().toISOString();

  if (action === 'reply' && body?.userText?.trim()) {
    transcript.push({ role: 'user', text: body.userText.trim(), ts: now });
  }

  const userTurns = transcript.filter((t) => t.role === 'user').length;
  const nextQuestion = questions[userTurns] || '';
  const isClosing = userTurns >= Math.max(questions.length, 1) && action === 'reply';

  const llm = resolveGhostwireLLM(env, { allowRemote });
  let hostReply = '';
  let provider = 'scripted';

  if (llm) {
    try {
      const sys = buildInterviewerSystemPrompt(row.persona, row.topic || row.title, researchNotes.join('\n'));
      const userPrompt =
        action === 'start'
          ? `Open the interview warmly in 2 sentences and ask Question 1: "${questions[0] || `What sparked your perspective on ${row.topic || row.title}?`}"`
          : action === 'clarify'
            ? 'Ask one sharp, polite follow-up digging deeper into a concrete detail or example from the subject’s last answer.'
            : isClosing
              ? 'We have covered all scoped questions. Briefly thank the subject and ask if there is any final nuance, quote, or detail they want included before drafting.'
              : `Acknowledge a specific concrete detail from the subject’s last answer in one natural sentence, then ask the next question smoothly: "${nextQuestion}"`;

      const messages = [
        { role: 'system' as const, content: sys },
        ...transcript.slice(-10).map((t) => ({
          role: (t.role === 'host' ? 'assistant' : 'user') as 'assistant' | 'user',
          content: stripDirectionTags(t.text),
        })),
        { role: 'user' as const, content: userPrompt },
      ];
      const res = await llm.complete(messages, { temperature: 0.7 });
      if (res.text) {
        hostReply = stripDirectionTags(res.text).replace(/\s*—\s*/g, ', ');
        provider = res.provider;
      }
    } catch {
      // Fallback to scripted question below
    }
  }

  if (!hostReply) {
    hostReply =
      action === 'start'
        ? `Thanks for sitting down to talk through ${row.title}. ${questions[0] || `What first drew you into ${row.topic}?`}`
        : isClosing
          ? 'That covers everything on my list. Is there anything else you want to clarify or add before I move to Copy Desk?'
          : nextQuestion || 'Can you walk me through a concrete moment that illustrates that point?';
  }

  transcript.push({ role: 'host', text: hostReply, ts: new Date().toISOString() });
  const nextStage = row.stage === 'idea' || row.stage === 'research' ? 'interview' : row.stage;

  await env.DB.prepare(
    `UPDATE ghostwire_engagements SET transcript_json = ?, stage = ?, updated_at = ? WHERE id = ?`
  )
    .bind(JSON.stringify(transcript), nextStage, new Date().toISOString(), id)
    .run();

  return authJsonResponse({
    ok: true,
    provider,
    hostReply,
    isClosing,
    stage: nextStage,
    transcript,
  });
};
