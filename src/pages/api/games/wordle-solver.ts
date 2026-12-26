import type { APIRoute } from 'astro';
import { solveWordle } from '../../../lib/wordle-solver';
import { WORDLE_DICTIONARY } from '../../../data/wordle-dictionary';

export const prerender = false;

export const GET: APIRoute = async () => {
  const result = solveWordle({ limit: 8 });
  return new Response(
    JSON.stringify({
      dictionarySize: WORDLE_DICTIONARY.length,
      topOpeners: result.suggestions,
      usage: 'POST JSON with { first, second, third, fourth, fifth, dud, limit }. Prefix yellow letters with "!" (e.g. "!uc").',
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );
};

export const POST: APIRoute = async ({ request }) => {
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const result = solveWordle({
    first: typeof body.first === 'string' ? body.first : '',
    second: typeof body.second === 'string' ? body.second : '',
    third: typeof body.third === 'string' ? body.third : '',
    fourth: typeof body.fourth === 'string' ? body.fourth : '',
    fifth: typeof body.fifth === 'string' ? body.fifth : '',
    dud: typeof body.dud === 'string' ? body.dud : '',
    limit: typeof body.limit === 'number' ? body.limit : 12,
  });

  return new Response(
    JSON.stringify({
      dictionarySize: WORDLE_DICTIONARY.length,
      ...result,
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );
};
