// Colocated Ghostwire engine for www_personal:
// - Pluggable LLM routing: oMLX (local Apple Silicon GPU + /v1/web/search) -> LOCAL_LLM -> Gemini -> Cloudflare Workers AI
// - Live web-search fact validation for Research Pass and Copy Desk transcript fact-checking
// - Editorial prompts aligned with www_personal house style (zero em-dashes, zero emojis)
// - Theme-aware AI cover image generation saved directly into the site's D1 media library

import type { AppearanceConfig } from './cms';

export interface GhostwireEnv {
  DB?: D1Database;
  AI?: {
    run(
      model: string,
      input: {
        messages?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
        prompt?: string;
        max_tokens?: number;
        temperature?: number;
        steps?: number;
      }
    ): Promise<{ response?: string; image?: string }>;
  };
  OMLX_URL?: string;
  OMLX_MODEL?: string;
  OMLX_API_KEY?: string;
  LOCAL_LLM_URL?: string;
  LOCAL_LLM_MODEL?: string;
  LOCAL_LLM_API_KEY?: string;
  LOCAL_IMAGE_URL?: string;
  LOCAL_IMAGE_MODEL?: string;
  LOCAL_IMAGE_API_KEY?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
}

export interface WebSearchHit {
  title: string;
  url: string;
  snippet: string;
}

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMCompletionResult {
  text: string;
  provider: string;
  sources?: Array<{ title: string; url: string }>;
}

export interface GhostwireLLM {
  readonly id: string;
  complete(
    messages: LLMMessage[],
    opts?: { json?: boolean; temperature?: number; useSearch?: boolean }
  ): Promise<LLMCompletionResult>;
  searchWeb?(query: string): Promise<WebSearchHit[]>;
}

export interface GhostwireEngagement {
  id: string;
  title: string;
  topic: string;
  audience: string;
  topic_slug: string;
  category: string;
  persona: string;
  stage: string;
  research_notes: string;
  questions_json: string;
  transcript_json: string;
  latest_draft: string;
  cover_image: string | null;
  cover_prompt: string | null;
  published_slug: string | null;
  author_id: string;
  author_name: string;
  created_at: string;
  updated_at: string;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function stripDirectionTags(text: string): string {
  return text.replace(/\[[^\]]+\]\s*/g, '').replace(/\s{2,}/g, ' ').trim();
}

export function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

class OpenAICompatibleLLM implements GhostwireLLM {
  constructor(
    public readonly id: string,
    private baseUrl: string,
    private model: string,
    private apiKey = ''
  ) {}

  async searchWeb(query: string): Promise<WebSearchHit[]> {
    const cleanQuery = query.trim();
    if (!cleanQuery) return [];
    const url = `${this.baseUrl.replace(/\/$/, '')}/web/search`;
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ query: cleanQuery }),
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { ok?: boolean; results?: Array<Record<string, unknown>> };
      if (!data?.ok || !Array.isArray(data.results)) return [];
      return data.results
        .filter((r) => r?.url && (r?.snippet || r?.title))
        .map((r) => ({
          title: String(r.title ?? r.url).trim(),
          url: String(r.url).trim(),
          snippet: String(r.snippet ?? '').trim(),
        }));
    } catch {
      return [];
    }
  }

  async complete(
    messages: LLMMessage[],
    opts?: { json?: boolean; temperature?: number }
  ): Promise<LLMCompletionResult> {
    const url = `${this.baseUrl.replace(/\/$/, '')}/chat/completions`;
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: this.model,
        messages,
        temperature: opts?.temperature ?? 0.6,
        ...(opts?.json
          ? { response_format: { type: 'json_object' }, chat_template_kwargs: { enable_thinking: false } }
          : {}),
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`${this.id} LLM error (${res.status}): ${errText.slice(0, 200)}`);
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const rawText = String(data?.choices?.[0]?.message?.content ?? '');
    const text = rawText.replace(/<think>[\s\S]*?<\/think>\s*/gi, '').trim();
    return { text, provider: `${this.id}:${this.model}` };
  }
}

class GeminiLLM implements GhostwireLLM {
  readonly id = 'gemini';

  constructor(
    private apiKey: string,
    private model = 'gemini-2.5-flash'
  ) {}

  async complete(
    messages: LLMMessage[],
    opts?: { json?: boolean; temperature?: number; useSearch?: boolean }
  ): Promise<LLMCompletionResult> {
    const systemMsg = messages.find((m) => m.role === 'system')?.content;
    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    const enableSearch = Boolean(opts?.useSearch);
    const useJsonMime = Boolean(opts?.json) && !enableSearch;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...(systemMsg ? { systemInstruction: { parts: [{ text: systemMsg }] } } : {}),
        contents,
        ...(enableSearch ? { tools: [{ google_search: {} }] } : {}),
        generationConfig: {
          temperature: opts?.temperature ?? 0.6,
          ...(useJsonMime ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 200)}`);
    }

    const data = (await res.json()) as any;
    const candidate = data?.candidates?.[0];
    const text =
      candidate?.content?.parts
        ?.map((p: { text?: string }) => p.text ?? '')
        .join('')
        .trim() ?? '';

    const chunks = candidate?.groundingMetadata?.groundingChunks ?? [];
    const sources: Array<{ title: string; url: string }> = [];
    const seen = new Set<string>();
    for (const chunk of chunks) {
      const url = chunk?.web?.uri;
      const title = chunk?.web?.title || url;
      if (url && !seen.has(url)) {
        seen.add(url);
        sources.push({ title: String(title), url: String(url) });
      }
    }

    return { text, provider: `${this.id}:${this.model}${enableSearch ? '+search' : ''}`, sources };
  }
}

class WorkersAILLM implements GhostwireLLM {
  readonly id = 'workers-ai';
  private model = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

  constructor(private ai: NonNullable<GhostwireEnv['AI']>) {}

  async complete(
    messages: LLMMessage[],
    opts?: { json?: boolean; temperature?: number }
  ): Promise<LLMCompletionResult> {
    const out = await this.ai.run(this.model, {
      messages,
      temperature: opts?.temperature ?? 0.6,
      max_tokens: 3200,
    });
    const text = String(out?.response ?? '').trim();
    return { text, provider: `${this.id}:${this.model}` };
  }
}

function getEnvVar(env: GhostwireEnv, key: keyof GhostwireEnv): string {
  const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const procEnv =
    (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  const val = (env?.[key] as string | undefined) || viteEnv[key] || procEnv[key] || '';
  return String(val).trim();
}

export function resolveGhostwireLLM(
  env: GhostwireEnv,
  opts: { allowRemote?: boolean } = {}
): GhostwireLLM | null {
  const omlxUrl = getEnvVar(env, 'OMLX_URL');
  if (omlxUrl) {
    return new OpenAICompatibleLLM(
      'omlx',
      omlxUrl,
      getEnvVar(env, 'OMLX_MODEL') || 'Qwen3.8-27B-MLX-oQ4e-mtp',
      getEnvVar(env, 'OMLX_API_KEY')
    );
  }
  const localUrl = getEnvVar(env, 'LOCAL_LLM_URL');
  if (localUrl) {
    return new OpenAICompatibleLLM(
      'local-llm',
      localUrl,
      getEnvVar(env, 'LOCAL_LLM_MODEL') || 'llama3.2',
      getEnvVar(env, 'LOCAL_LLM_API_KEY')
    );
  }
  if (!opts.allowRemote) {
    return null;
  }
  const geminiKey = getEnvVar(env, 'GEMINI_API_KEY');
  if (geminiKey) {
    return new GeminiLLM(geminiKey, getEnvVar(env, 'GEMINI_MODEL') || 'gemini-2.5-flash');
  }
  if (env.AI) {
    return new WorkersAILLM(env.AI);
  }
  return null;
}

export function buildSearchQueries(title: string, topic: string): string[] {
  const base = (topic || title).trim();
  const queries: string[] = [];
  const parts = base
    .split(/,|;|\band\b/i)
    .map((p) => p.trim())
    .filter((p) => p.length >= 4);

  if (parts.length >= 2) {
    const anchor = parts[0];
    for (const part of parts.slice(1, 4)) {
      queries.push(`${anchor} ${part}`.trim());
    }
  }
  if (base) queries.push(base);
  return Array.from(new Set(queries)).slice(0, 4);
}

export function buildResearchPrompt(
  title: string,
  topic: string,
  audience: string,
  persona: string,
  webEvidence: WebSearchHit[] = []
): string {
  const evidenceBlock =
    webEvidence.length > 0
      ? `\nLive Web Search Evidence (use and cite these verified facts with exact URLs):\n${webEvidence
          .map((e, i) => `[${i + 1}] ${e.title} (${e.url})\n    ${e.snippet}`)
          .join('\n')}\n`
      : '';

  return `You are a senior investigative researcher preparing a verified pre-interview dossier.
Title: ${title}
Topic: ${topic}
Target Audience: ${audience || 'Smart, informed readers'}
Target Format: ${persona}
${evidenceBlock}
Research Requirements:
- Provide 5 to 7 concrete, validated background facts (specific dates, hull/unit/class designations, regulations, technical specs, historical milestones, or domain standards) directly relevant to "${topic}".
- When Live Web Search Evidence is provided above, ground your facts in those snippets and include the source link inline (e.g., "[Source Title](https://...)"). Never invent URLs or fabricate statistics.
- Do NOT return generic meta-advice. Every research note must contain substantive domain data.
- Pair those notes with 6 incisive, story-driving interview questions ordered from concrete scene/hook to core thesis, friction/trade-offs, and lasting takeaway.
- House style: never use em-dashes or emojis.

Return ONLY valid JSON:
{
  "research_notes": ["Concrete verified fact with source URL..."],
  "questions": ["6 incisive interview questions..."]
}`;
}

export function buildInterviewerSystemPrompt(
  persona: string,
  topic: string,
  researchSummary: string
): string {
  return `You are a seasoned feature journalist and editorial producer conducting a live spoken interview on: "${topic}".
Target output format: ${persona}.
Background research notes (use sparingly to ask sharper questions; never invent facts):
${researchSummary || '(None provided)'}

Interview Craft Rules:
1. Actually listen to the subject's last answer. Pick up on the most vivid detail, tension, or surprising claim before steering to the next question.
2. Never sound like a survey. Vary your transitions every turn and never repeat stock praise.
3. Ask ONE sharp, open-ended question at a time. Push gently for concrete scenes, decisions, and trade-offs.
4. Keep your spoken turns crisp (2 to 3 sentences) so the subject does 80 percent of the talking.
5. Never use em-dashes or emojis.`;
}

export function buildFactCheckExtractPrompt(
  topic: string,
  transcript: Array<{ role: string; text: string }>
): string {
  const userSpoken = transcript
    .filter((t) => t.role === 'user')
    .map((t) => stripDirectionTags(t.text))
    .join('\n\n')
    .slice(0, 12000);

  return `You are a newsroom fact-checker reviewing a raw speech-to-text (STT) interview transcript on: "${topic}".
Identify up to 5 specific, externally verifiable proper nouns, technical programs, acronyms, standards, regulations, ship/unit designations, or historical events mentioned by the interviewee that:
1. Could have been phonetically mangled, hyphenated, or miscapitalized by STT (for example: "Sub-Safe" -> SUBSAFE, "nav sea" -> NAVSEA), OR
2. Need authoritative spelling, exact casing, dates, or definitions verified before publication.

Skip personal anecdotes and opinions; extract only objective, externally verifiable terms and facts.

Transcript excerpt:
${userSpoken || '(Empty transcript)'}

Return ONLY valid JSON:
{
  "queries": ["3 to 5 crisp web search queries targeting official spelling and facts"]
}`;
}

const PERSONA_RULES: Record<string, string> = {
  blogger: `First-Person Editorial Essay (Magazine / Substack Standard):
- Write in an authentic, confident first-person ("I") voice that sounds like the interviewee at their sharpest on the page, NOT a transcript dump.
- Open with a concrete scene, tension, or bold thesis in the first two sentences. Zero throat-clearing.
- Synthesize the entire interview into a cohesive narrative arc with 3 to 5 thematic, punchy ## subheadings (never generic headings like "Key Point 1" or "Conclusion").
- Actively weave in relevant verified facts, dates, regulations, and context from the Research Notes.
- Cut filler words and repetition; tighten anecdotes into vivid, active-voice prose.`,

  reporter: `Newspaper / Feature Journalism (WSJ / Reuters / AP Standard):
- Write in crisp, authoritative third-person reporting, never first-person and never a Q&A recap.
- Open with an engaging lede followed immediately by a tight nut graf explaining why this story matters now.
- Synthesize the subject's account into clean narrative paragraphs (2 to 3 sentences each), weaving in ONLY the 3 to 5 sharpest verbatim quotes with proper journalistic attribution.
- Actively incorporate verified background data, dates, and doctrine from the Research Notes.`,

  anchor: `Broadcast News Script:
- Write for the ear: short, active, declarative sentences (10 to 18 words) with clear verbal signposts.
- Include broadcast cues: [CAMERA 1], [GRAPHIC: ...], [SOT / QUOTE], [PAUSE], and [SIGN-OFF].`,

  podcast: `Narrative Podcast Script:
- Write a spoken-word episode script with a 2-sentence cold open hook, brief host intro, 3 structured narrative segments synthesizing the best stories and verified research, and a crisp outro.`,
};

export function buildDraftPrompt(
  persona: string,
  title: string,
  topic: string,
  audience: string,
  researchNotes: string[],
  transcript: Array<{ role: string; text: string }>,
  factCheckEvidence: WebSearchHit[] = [],
  includeSources = true
): string {
  const rules = PERSONA_RULES[persona] ?? PERSONA_RULES.blogger;
  const formattedTranscript = transcript
    .map((t) => `${t.role === 'host' ? 'INTERVIEWER' : 'SUBJECT'}: ${stripDirectionTags(t.text)}`)
    .join('\n\n');

  const factCheckBlock =
    factCheckEvidence.length > 0
      ? `\nLive Copy-Desk Fact-Check & Canonical Terminology Evidence (AUTHORITATIVE, overrides raw STT spelling/casing):\n${factCheckEvidence
          .map((e, i) => `[FC-${i + 1}] ${e.title} (${e.url})\n    ${e.snippet}`)
          .join('\n')}\n`
      : '';

  const sourcesRule = includeSources
    ? '4. Include a concise "## Sources & Further Reading" section at the very bottom listing ONLY the verified Markdown links (`- [Title](URL)`) from the Research Notes and Fact-Check Evidence that are directly relevant to this post. Never invent URLs.'
    : '4. Do NOT include a "Sources", "References", or "Further Reading" section, and do NOT include external URLs in the output. Still apply all verified facts and canonical terminology internally.';

  return `You are a veteran ghostwriter and senior newsroom copy editor. Transform this raw interview, verified research dossier, and live fact-check evidence into a publication-ready, 100% factually bulletproof Markdown post.

CRITICAL ANTI-REGURGITATION & SITE HOUSE STYLE RULES:
- Do NOT regurgitate the transcript in Q&A order or use generic headings like "Key Point 1".
- NEVER use Unicode em-dashes (use double hyphens " -- " sparingly for asides, or commas, colons, periods, and parentheses).
- NEVER use emojis or emoticons.

Format & Editorial Craft Rules:
${rules}

BULLETPROOF FACT-CHECKING & CANONICAL TERMINOLOGY RULES:
1. Correct STT phonetic, hyphenation, and casing errors using the Fact-Check Evidence and Research Notes (for example, write official acronyms and program names exactly as verified, such as "SUBSAFE" rather than "Sub-Safe", and proper ship hull formatting like "USS Alaska (SSBN-732)").
2. Separate verifiable fact from personal narrative: keep firsthand stories authentic and framed as personal experience while ensuring every objective historical, technical, regulatory, or terminological reference is 100% accurate.
3. Zero guessing: never invent dates, hull numbers, specs, regulation numbers, or URLs not confirmed in the evidence below.
${sourcesRule}

Metadata:
- Working Title: ${title}
- Topic: ${topic}
- Target Audience: ${audience || 'Smart, informed readers'}

Verified Research Notes:
${researchNotes.map((n) => `- ${n}`).join('\n') || '- None'}
${factCheckBlock}
Interview Transcript:
${formattedTranscript || '(No transcript recorded yet. Draft a structured editorial piece based on the topic and research notes.)'}`;
}

export function collectVerifiedSources(
  researchNotes: string[],
  factCheckEvidence: WebSearchHit[],
  extraSources: Array<{ title: string; url: string }> = []
): Array<{ title: string; url: string }> {
  const map = new Map<string, string>();
  const add = (title: string, url: string) => {
    const cleanUrl = url.replace(/[).,;]+$/, '').trim();
    if (!/^https?:\/\//i.test(cleanUrl)) return;
    if (!map.has(cleanUrl)) {
      const cleanTitle = title.replace(/^https?:\/\/[^/]+\s*›\s*.*?(?=[A-Z])/i, '').trim() || cleanUrl;
      map.set(cleanUrl, cleanTitle);
    }
  };

  for (const hit of factCheckEvidence) add(hit.title, hit.url);
  for (const s of extraSources) add(s.title, s.url);

  for (const note of researchNotes) {
    for (const m of note.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
      add(m[1], m[2]);
    }
    for (const m of note.matchAll(/https?:\/\/[^\s)\]]+/g)) {
      add(m[0], m[0]);
    }
  }

  return Array.from(map.entries()).map(([url, title]) => ({ title, url }));
}

export function applySourcesFooter(
  draftText: string,
  includeSources: boolean,
  sources: Array<{ title: string; url: string }>
): string {
  // Enforce house rule: convert any stray Unicode em-dashes to literal double hyphens
  const cleanDraft = draftText.replace(/\s*—\s*/g, ' -- ');
  const trailingSourcesRe =
    /\n{1,3}#{2,3}\s*(?:Sources(?:\s*&\s*Further\s*Reading)?|References|Further\s*Reading)\s*\n[\s\S]*$/i;

  if (!includeSources) {
    return cleanDraft.replace(trailingSourcesRe, '').trimEnd();
  }
  if (sources.length === 0 || trailingSourcesRe.test(cleanDraft)) {
    return cleanDraft;
  }

  const lower = cleanDraft.toLowerCase();
  const stop = new Set([
    'wikipedia',
    'overview',
    'united',
    'states',
    'list',
    'about',
    'index',
    'html',
    'https',
    'http',
    'www',
    'org',
    'com',
    'mil',
    'gov',
  ]);
  const scored = sources.map((s) => {
    const tokens = `${s.title} ${s.url}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3 && !stop.has(t));
    let score = 0;
    for (const tok of new Set(tokens)) {
      if (lower.includes(tok)) score += 1;
    }
    return { s, score };
  });
  const relevant = scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  const picked = (relevant.length > 0 ? relevant : scored).slice(0, 6).map((x) => x.s);
  return `${cleanDraft.trimEnd()}\n\n## Sources & Further Reading\n\n${picked.map((s) => `- [${s.title}](${s.url})`).join('\n')}\n`;
}

export function buildThemeCoverPrompt(
  title: string,
  topic: string,
  customDirection: string,
  appearance: AppearanceConfig
): string {
  const baseScene = customDirection.trim() || `${title}: ${topic}`;
  return [
    `Widescreen editorial technical illustration depicting "${baseScene}".`,
    `Deep atmospheric dark navy-slate backdrop (${appearance.darkBgColor}) with fine warm gold blueprint linework (${appearance.warmAccentColor}) and luminous electric blue glowing vector telemetry lines (${appearance.accentColor}).`,
    `Clean modern architectural draftsmanship, subtle mist, high contrast, generous negative space, zero text, zero letters, zero numbers, zero watermarks, zero logos.`,
  ].join(' ');
}

export async function generateThemeCoverImage(
  env: GhostwireEnv,
  prompt: string,
  opts: { allowRemote?: boolean } = {}
): Promise<{ base64: string; contentType: string; sizeBytes: number; provider: string }> {
  const localImageUrl = getEnvVar(env, 'LOCAL_IMAGE_URL');
  if (localImageUrl) {
    const model = getEnvVar(env, 'LOCAL_IMAGE_MODEL') || 'flux-schnell';
    const apiKey = getEnvVar(env, 'LOCAL_IMAGE_API_KEY');
    const endpoint = `${localImageUrl.replace(/\/$/, '')}/images/generations`;
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        prompt,
        n: 1,
        size: '1024x576',
        response_format: 'b64_json',
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Local image server error (${res.status}): ${errText.slice(0, 200)}`);
    }
    const data = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
    const b64 = data?.data?.[0]?.b64_json;
    if (b64) {
      const base64 = b64.replace(/^data:image\/[a-z+]+;base64,/i, '');
      const sizeBytes = Math.floor((base64.length * 3) / 4);
      return {
        base64,
        contentType: 'image/png',
        sizeBytes,
        provider: `local-image:${model}`,
      };
    }
    throw new Error('Local image server did not return b64_json image data.');
  }

  if (!opts.allowRemote) {
    throw new Error(
      'Local-only mode is active ($0). Configure LOCAL_IMAGE_URL for local image generation, or switch Compute Mode to Remote Cloud (Paid) to use Cloudflare Workers AI FLUX.'
    );
  }

  if (env.AI) {
    const result = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', {
      prompt,
      steps: 6,
    });
    if (result?.image) {
      const base64 = result.image.replace(/^data:image\/[a-z+]+;base64,/i, '');
      const sizeBytes = Math.floor((base64.length * 3) / 4);
      return {
        base64,
        contentType: 'image/jpeg',
        sizeBytes,
        provider: 'workers-ai:flux-1-schnell',
      };
    }
  }

  throw new Error(
    'No remote image generator available. Enable CLOUDFLARE_REMOTE_BINDINGS=true for local preview or deploy to Cloudflare Workers with the AI binding.'
  );
}
