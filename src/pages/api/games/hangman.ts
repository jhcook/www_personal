import type { APIRoute } from 'astro';
import {
  HANGMAN_DICTIONARY,
  HANGMAN_LEVELS,
  isValidLevel,
  type HangmanEntry,
  type HangmanLevel,
} from '../../../data/hangman-dictionary';

export const prerender = false;

function pickPuzzle(level: HangmanLevel, seed: number): HangmanEntry {
  const list = HANGMAN_DICTIONARY[level];
  const idx = Math.abs((seed * 2654435761) % 4294967296) % list.length;
  return list[idx];
}

function computeState(level: HangmanLevel, puzzle: HangmanEntry, guessedLetters: string[]) {
  const config = HANGMAN_LEVELS[level];
  const unique = Array.from(
    new Set(guessedLetters.map((l) => l.toUpperCase()).filter((l) => /^[A-Z]$/.test(l)))
  );

  const wrongLetters = unique.filter((l) => !puzzle.word.includes(l));
  const correctLetters = unique.filter((l) => puzzle.word.includes(l));
  const masked = puzzle.word
    .split('')
    .map((ch) => (unique.includes(ch) ? ch : '_'))
    .join('');

  const won = !masked.includes('_');
  const lost = !won && wrongLetters.length >= config.maxWrong;

  return {
    level,
    levelLabel: config.label,
    levelDescription: config.description,
    showHintByDefault: config.showHintByDefault,
    dictionarySize: HANGMAN_DICTIONARY[level].length,
    category: puzzle.category,
    hint: puzzle.hint,
    masked,
    guessed: unique,
    correctLetters,
    wrongLetters,
    wrongCount: wrongLetters.length,
    maxWrong: config.maxWrong,
    status: won ? 'won' : lost ? 'lost' : 'playing',
    reveal: won || lost ? puzzle.word : undefined,
  };
}

export const GET: APIRoute = async ({ url }) => {
  const levelParam = url.searchParams.get('level');
  const level: HangmanLevel = isValidLevel(levelParam) ? levelParam : 'medium';
  const seed = Math.floor(Math.random() * 1000000) + 1;
  const puzzle = pickPuzzle(level, seed);

  return new Response(
    JSON.stringify({
      seed,
      ...computeState(level, puzzle, []),
    }),
    { status: 200, headers: { 'content-type': 'application/json' } }
  );
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = (await request.json().catch(() => null)) as {
      level?: unknown;
      seed?: unknown;
      guessed?: unknown;
      letter?: unknown;
    } | null;

    const level: HangmanLevel =
      typeof body?.level === 'string' && isValidLevel(body.level) ? body.level : 'medium';
    const seed = typeof body?.seed === 'number' && Number.isFinite(body.seed) ? body.seed : 1;
    const guessed = Array.isArray(body?.guessed)
      ? body.guessed.filter((x): x is string => typeof x === 'string')
      : [];
    const letter = typeof body?.letter === 'string' ? body.letter.trim().toUpperCase() : '';

    if (letter && !/^[A-Z]$/.test(letter)) {
      return new Response(JSON.stringify({ error: 'Letter must be A-Z.' }), {
        status: 400,
        headers: { 'content-type': 'application/json' },
      });
    }

    const nextGuessed = letter ? [...guessed, letter] : guessed;
    const puzzle = pickPuzzle(level, seed);

    return new Response(
      JSON.stringify({
        seed,
        ...computeState(level, puzzle, nextGuessed),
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
