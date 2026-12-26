import type { APIRoute } from 'astro';
import { WORDLE_WORDS } from '../../../data/wordle-dictionary';

export const prerender = false;

function daySeed(): number {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  const d = now.getUTCDate();
  return y * 10000 + m * 100 + d;
}

function pickWord(seed: number): string {
  // Simple deterministic LCG hash over the 2,316-word dictionary
  const hash = Math.abs((seed * 2654435761) % 4294967296);
  return WORDLE_WORDS[hash % WORDLE_WORDS.length].toUpperCase();
}

function evaluateGuess(guess: string, target: string): Array<'correct' | 'present' | 'absent'> {
  const result: Array<'correct' | 'present' | 'absent'> = ['absent', 'absent', 'absent', 'absent', 'absent'];
  const remaining: Record<string, number> = {};

  for (let i = 0; i < 5; i++) {
    if (guess[i] === target[i]) {
      result[i] = 'correct';
    } else {
      remaining[target[i]] = (remaining[target[i]] || 0) + 1;
    }
  }

  for (let i = 0; i < 5; i++) {
    if (result[i] === 'correct') continue;
    const ch = guess[i];
    if (remaining[ch] && remaining[ch] > 0) {
      result[i] = 'present';
      remaining[ch]--;
    }
  }

  return result;
}

export const GET: APIRoute = async ({ url }) => {
  const mode = url.searchParams.get('mode') === 'random' ? 'random' : 'daily';
  const seed = mode === 'daily' ? daySeed() : Math.floor(Math.random() * 1000000) + 1;

  return new Response(
    JSON.stringify({
      mode,
      seed,
      wordLength: 5,
      maxAttempts: 6,
      dateUtc: new Date().toISOString().slice(0, 10),
    }),
    { status: 200, headers: { 'content-type': 'application/json' } }
  );
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = (await request.json().catch(() => null)) as {
      guess?: unknown;
      seed?: unknown;
      attempt?: unknown;
    } | null;

    const guess = typeof body?.guess === 'string' ? body.guess.trim().toUpperCase() : '';
    const seed = typeof body?.seed === 'number' && Number.isFinite(body.seed) ? body.seed : daySeed();
    const attempt = typeof body?.attempt === 'number' ? body.attempt : 1;

    if (!/^[A-Z]{5}$/.test(guess)) {
      return new Response(
        JSON.stringify({ error: 'Guess must be exactly 5 English letters.' }),
        { status: 400, headers: { 'content-type': 'application/json' } }
      );
    }

    const target = pickWord(seed);
    const evaluation = evaluateGuess(guess, target);
    const solved = guess === target;
    const reveal = solved || attempt >= 6 ? target : undefined;

    return new Response(
      JSON.stringify({
        guess,
        evaluation,
        solved,
        reveal,
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid request payload.' }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    });
  }
};
