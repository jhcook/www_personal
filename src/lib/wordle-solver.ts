import {
  WORDLE_BAD_SCORES,
  WORDLE_GOOD_SCORES,
  WORDLE_WORDS,
} from '../data/wordle-dictionary';

/**
 * TypeScript port of Justin Cook's wsolver.py (GPL-3.0)
 * Frequency-tiered Wordle solver with simulator CSV ranking.
 */

const WORD_LENGTH = 5;
const FREQUENCY_THRESHOLD = 0.9;
const MAX_TIERS = 7;
const FREQUENCY_WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 1] as const;

export interface SolverConstraints {
  first?: string;
  second?: string;
  third?: string;
  fourth?: string;
  fifth?: string;
  dud?: string;
  limit?: number;
}

export interface SolverSuggestion {
  word: string;
  good: number;
  bad: number;
  uniqueLetters: number;
}

export interface SolverResult {
  totalMatches: number;
  suggestions: SolverSuggestion[];
  pattern: string;
  tiers: string[][];
}

function sanitizeLetters(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z]/g, '');
}

function compareScoreTuples(a: number[], b: number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = (b[i] ?? 0) - (a[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function countLetters(word: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const ch of word) {
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  return counts;
}

function createFrequencyTiers(words: string[]): string[][] {
  const letterCounts = new Map<string, number>();
  for (const word of words) {
    for (const ch of word) {
      letterCounts.set(ch, (letterCounts.get(ch) ?? 0) + 1);
    }
  }

  const sorted = [...letterCounts.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return a[0].localeCompare(b[0]);
  });

  const tiers: string[][] = Array.from({ length: MAX_TIERS }, () => []);
  let currentTier = 0;
  let previousCount = 0;

  for (const [letter, count] of sorted) {
    if (previousCount > 0 && count <= Math.floor(FREQUENCY_THRESHOLD * previousCount)) {
      currentTier = Math.min(currentTier + 1, MAX_TIERS - 1);
      previousCount = count;
    } else if (previousCount === 0) {
      previousCount = count;
    }
    tiers[currentTier].push(letter);
  }

  return tiers;
}

function scoreWord(word: string, tiers: string[][]): number[] {
  const counter = countLetters(word);
  const scores: number[] = [counter.size * FREQUENCY_WEIGHTS[0]];

  for (let tierIdx = 0; tierIdx < tiers.length; tierIdx++) {
    if (tierIdx < FREQUENCY_WEIGHTS.length - 1) {
      let tierScore = 0;
      for (const letter of tiers[tierIdx]) {
        tierScore += (counter.get(letter) ?? 0) * FREQUENCY_WEIGHTS[tierIdx + 1];
      }
      scores.push(tierScore);
    }
  }

  return scores;
}

export function solveWordle(input: SolverConstraints): SolverResult {
  const positionInputs = [
    input.first ?? '',
    input.second ?? '',
    input.third ?? '',
    input.fourth ?? '',
    input.fifth ?? '',
  ];

  const excludedLetters = new Set<string>(sanitizeLetters(input.dud ?? '').split('').filter(Boolean));
  const positionExcluded: Set<string>[] = Array.from({ length: WORD_LENGTH }, () => new Set<string>());
  const searchPatterns: string[] = Array.from({ length: WORD_LENGTH }, () => '[a-z]{1}');

  for (let i = 0; i < WORD_LENGTH; i++) {
    const raw = positionInputs[i].trim().toLowerCase();
    if (!raw) continue;

    if (raw.startsWith('!')) {
      const chars = sanitizeLetters(raw.slice(1));
      for (const ch of chars) {
        positionExcluded[i].add(ch);
      }
    } else {
      const letter = sanitizeLetters(raw).slice(0, 1);
      if (letter) {
        searchPatterns[i] = letter;
      }
    }
  }

  // Known green or yellow letters should not accidentally be blocked if also typed in duds
  const confirmedLetters = new Set<string>();
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (searchPatterns[i].length === 1) {
      confirmedLetters.add(searchPatterns[i]);
    }
    for (const ch of positionExcluded[i]) {
      confirmedLetters.add(ch);
    }
  }
  for (const ch of confirmedLetters) {
    excludedLetters.delete(ch);
  }

  for (let i = 0; i < WORD_LENGTH; i++) {
    if (searchPatterns[i].length > 1) {
      const combined = new Set<string>([...positionExcluded[i], ...excludedLetters]);
      if (combined.size > 0) {
        const excludedStr = [...combined].sort().join('');
        searchPatterns[i] = `(?:(?![${excludedStr}])[a-z]){1}`;
      }
    }
  }

  const requiredLetters = new Set<string>();
  for (const set of positionExcluded) {
    for (const ch of set) {
      requiredLetters.add(ch);
    }
  }

  const patternBody = searchPatterns.join('');
  const requiredPrefix = [...requiredLetters]
    .sort()
    .map((c) => `(?=.*${c})`)
    .join('');

  const fullPattern = requiredPrefix
    ? `(?:${requiredPrefix})^${patternBody}$`
    : `^${patternBody}$`;

  const regex = new RegExp(fullPattern);
  const potentialWords = WORDLE_WORDS.filter((word) => regex.test(word));

  if (potentialWords.length === 0) {
    return {
      totalMatches: 0,
      suggestions: [],
      pattern: fullPattern,
      tiers: [],
    };
  }

  const tiers = createFrequencyTiers(potentialWords);

  // Stage 1: frequency-tier sort (descending)
  const scored = potentialWords.map((word) => ({
    word,
    scores: scoreWord(word, tiers),
  }));
  scored.sort((a, b) => compareScoreTuples(a.scores, b.scores));

  // Stage 2: simulator CSV 'bad' score sort (ascending, lower is better)
  const rankedWords = scored.map((entry) => entry.word);
  rankedWords.sort((a, b) => (WORDLE_BAD_SCORES.get(a) ?? 999) - (WORDLE_BAD_SCORES.get(b) ?? 999));

  const limit = Math.max(1, Math.min(50, Number(input.limit) || 12));
  const suggestions: SolverSuggestion[] = rankedWords.slice(0, limit).map((word) => ({
    word,
    good: WORDLE_GOOD_SCORES.get(word) ?? 0,
    bad: WORDLE_BAD_SCORES.get(word) ?? 0,
    uniqueLetters: new Set(word).size,
  }));

  return {
    totalMatches: rankedWords.length,
    suggestions,
    pattern: fullPattern,
    tiers: tiers.filter((t) => t.length > 0),
  };
}
