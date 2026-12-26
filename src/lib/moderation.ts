export interface ModerationResult {
  allowed: boolean;
  reason?: string;
  code?: 'injection' | 'profanity' | 'spam' | 'flood' | 'ai-moderation';
}

const INJECTION_PATTERNS: readonly RegExp[] = [
  /<\s*script\b/i,
  /<\s*\/\s*script\s*>/i,
  /<\s*iframe\b/i,
  /<\s*svg\b/i,
  /<\s*img\b[^>]*on\w+\s*=/i,
  /\bjavascript\s*:/i,
  /\bdata\s*:\s*text\/html/i,
  /\bon(?:error|load|click|mouseover|focus)\s*=/i,
];

const SPAM_PATTERNS: readonly RegExp[] = [
  /\b(?:viagra|cialis|casino|slots|poker|betting|crypto\s*giveaway|forex\s*signals?|binary\s*options?)\b/i,
  /\b(?:seo\s*services?|buy\s*followers|backlinks?|cheap\s*traffic|guest\s*post\s*service)\b/i,
  /\b(?:dm\s*me\s*on|contact\s*me\s*on\s*whatsapp|telegram\s*@|t\.me\/|wa\.me\/|bit\.ly\/|tinyurl\.com\/)\b/i,
  /\b(?:free\s*money|earn\s*\$\d+|guaranteed\s*profit|click\s*here\s*now)\b/i,
];

// Whole-word abuse, slur, and severe profanity patterns (checked on leetspeak-normalized text)
const PROFANITY_AND_ABUSE_RE =
  /\b(?:fuck(?:ing|ed|er|ers|s)?|shit(?:ty|ting|s)?|bullshit|bitch(?:es|ing)?|asshole(?:s)?|bastard(?:s)?|cunt(?:s)?|dickhead(?:s)?|motherfucker(?:s)?|whore(?:s)?|slut(?:s)?|faggot(?:s)?|nigger(?:s)?|nigga(?:s)?|retard(?:ed|s)?|kike(?:s)?|spic(?:s)?|chink(?:s)?|tranny|kill\s+yourself|kys|go\s+die)\b/i;

const URL_RE = /(?:https?:\/\/|www\.)[^\s]+/gi;
const REPEATED_CHAR_RE = /(.)\1{9,}/;
const REPEATED_CHUNK_RE = /([a-z]{2,6})\1{2,}/i;
const CONSONANT_RUN_RE = /[bcdfghjklmnpqrstvwxz]{6,}/i;
const KEYBOARD_MASH_RE = /^(?:[asdfghjkl]+|[qwertyuiop]+|[zxcvbnm]+)$/i;

function normalizeForFilter(input: string): string {
  return input
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[7]/g, 't')
    .replace(/[*_.\-]+/g, '');
}

export function runDeterministicModeration(name: string, message: string): ModerationResult {
  const combined = `${name}\n${message}`;

  // 1. Block HTML/script injection attempts
  for (const re of INJECTION_PATTERNS) {
    if (re.test(combined)) {
      return {
        allowed: false,
        code: 'injection',
        reason: 'Plain text only, please. HTML tags and scripts are not allowed.',
      };
    }
  }

  // 2. Block profanity, slurs, and harassment (raw and leetspeak-normalized)
  if (PROFANITY_AND_ABUSE_RE.test(combined) || PROFANITY_AND_ABUSE_RE.test(normalizeForFilter(combined))) {
    return {
      allowed: false,
      code: 'profanity',
      reason: 'Please keep comments civil and respectful. Abusive language is filtered out.',
    };
  }

  // 3. Block spam phrases and link stuffing
  for (const re of SPAM_PATTERNS) {
    if (re.test(combined)) {
      return {
        allowed: false,
        code: 'spam',
        reason: 'This comment was flagged as spam and could not be posted.',
      };
    }
  }

  const urls = message.match(URL_RE) || [];
  if (urls.length >= 2) {
    return {
      allowed: false,
      code: 'spam',
      reason: 'Please include at most one link per comment.',
    };
  }

  // 4. Block character flooding / excessive shouting
  if (REPEATED_CHAR_RE.test(message) || REPEATED_CHAR_RE.test(name)) {
    return {
      allowed: false,
      code: 'flood',
      reason: 'Comment looks like repeated-character spam and was blocked.',
    };
  }

  const letters = message.replace(/[^a-zA-Z]/g, '');
  if (letters.length >= 24) {
    const upper = letters.replace(/[^A-Z]/g, '').length;
    if (upper / letters.length > 0.82) {
      return {
        allowed: false,
        code: 'flood',
        reason: 'Please avoid posting in all caps.',
      };
    }
  }

  // 5. Block keyboard mash and low-effort gibberish (e.g. "asdfasdfasdfasfd", "asfasf")
  const words = message.trim().split(/\s+/).filter(Boolean);
  const alphaOnly = message.replace(/[^a-zA-Z]/g, '');
  if (alphaOnly.length >= 5) {
    const nonUrlWords = words.filter((w) => !URL_RE.test(w));
    const isKeyboardMash = nonUrlWords.length > 0 && nonUrlWords.every((w) => {
      const clean = w.replace(/[^a-zA-Z]/g, '');
      return clean.length >= 4 && KEYBOARD_MASH_RE.test(clean);
    });
    const hasRepeatedChunk = REPEATED_CHUNK_RE.test(alphaOnly);
    const hasLongConsonantRun = nonUrlWords.some((w) => CONSONANT_RUN_RE.test(w.replace(/[^a-zA-Z]/g, '')));
    const isSingleLongGibberish =
      words.length === 1 && !URL_RE.test(words[0]) && alphaOnly.length >= 14 && !/[-_]/.test(words[0]);

    if (isKeyboardMash || hasRepeatedChunk || hasLongConsonantRun || isSingleLongGibberish) {
      return {
        allowed: false,
        code: 'spam',
        reason: 'Comment looks like random text or keyboard mash. Please write a real note.',
      };
    }
  }

  return { allowed: true };
}

export async function moderateUserSubmission(
  name: string,
  message: string,
  aiBinding?: { run: (model: string, input: Record<string, unknown>) => Promise<{ response?: string }> }
): Promise<ModerationResult> {
  const deterministic = runDeterministicModeration(name, message);
  if (!deterministic.allowed) {
    return deterministic;
  }

  // Optional second-layer LLM moderation when Cloudflare Workers AI is bound
  if (aiBinding && message.trim().length > 0) {
    try {
      const result = await aiBinding.run('@cf/meta/llama-3.1-8b-instruct', {
        messages: [
          {
            role: 'system',
            content:
              'You are a strict blog comment moderator. Reply with exactly ALLOW or BLOCK. Reply BLOCK if the text contains hate speech, harassment, slurs, profanity, spam, scams, phishing, or malicious content. Otherwise reply ALLOW.',
          },
          {
            role: 'user',
            content: `Author: ${name}\nComment: ${message}`,
          },
        ],
        max_tokens: 10,
        temperature: 0,
      });

      const verdict = typeof result?.response === 'string' ? result.response.trim().toUpperCase() : '';
      if (verdict.startsWith('BLOCK')) {
        return {
          allowed: false,
          code: 'ai-moderation',
          reason: 'This comment was flagged by automated moderation and could not be posted.',
        };
      }
    } catch {
      // Fall back cleanly to deterministic moderation result
    }
  }

  return { allowed: true };
}
