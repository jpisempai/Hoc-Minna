import { kataToHira, romajiToHira } from './vocabSearch';

const HIRAGANA_ONLY_REGEX = /^[\u3041-\u3096\u309D-\u309Fー]+$/;
const KANA_ONLY_REGEX = /^[\u3041-\u3096\u309D-\u309F\u30A1-\u30F6\u30FC\s　～〜~・･]+$/;
const ASCII_ROMAJI_REGEX = /^[a-zA-Z\s\-']+$/;

export function isPureHiragana(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) return false;
  return HIRAGANA_ONLY_REGEX.test(trimmed);
}

/**
 * Strips spaces, punctuation markers, and converts Katakana -> Hiragana
 * for forgiving Kanji-reading comparisons.
 */
export function normalizeReadingText(text: string): string {
  return kataToHira(String(text || ''))
    .replace(/[～〜~\[\]［］()（）・･\s　'"\-]/g, '')
    .trim();
}

/**
 * Builds all valid normalized Hiragana readings from a Minna vocabulary reading string.
 * Examples:
 * - "いい (よい)" -> {"いい", "よい"}
 * - "きれい [な]" -> {"きれい", "きれいな"}
 * - "～じん" -> {"じん"}
 * - "どうぞよろしく [おねがいします]" -> {"どうぞよろしく", "どうぞよろしくおねがいします"}
 */
export function buildAcceptedReadings(rawAnswer: string): Set<string> {
  const accepted = new Set<string>();
  const addVariant = (s: string) => {
    const norm = normalizeReadingText(s);
    if (norm) accepted.add(norm);
  };

  const parts = String(rawAnswer || '').split(/[\/／]/);
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    // 1. Without any optional bracketed [..] / ［..］ content
    const withoutBrackets = trimmed.replace(/[\[［][^\]］]*[\]］]/g, '');
    // 2. With bracketed optional content included (stripped of brackets)
    const withBrackets = trimmed.replace(/[\[\]［］]/g, '');

    for (const form of [withoutBrackets, withBrackets]) {
      // Main text without parenthetical alternatives
      const withoutParens = form.replace(/[\(（][^\(（）\)]*[\)）]/g, '');
      addVariant(withoutParens);

      // Each parenthetical alternative (e.g., "いい (よい)" -> "よい")
      const parenMatches = form.matchAll(/[\(（]([^\(（）\)]+)[\)）]/g);
      for (const m of parenMatches) {
        addVariant(m[1]);
      }

      // If parenthetical wraps an optional prefix/suffix merged into word
      const withoutParenMarkers = form.replace(/[\(\)（）]/g, '');
      addVariant(withoutParenMarkers);
    }
  }

  return accepted;
}

/**
 * Converts learner typing input (Hiragana, Katakana, or Romaji) to normalized Hiragana.
 * Returns '' if the input contains unsupported characters (Kanji, Vietnamese diacritics, etc.).
 */
export function convertReadingInputToHira(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  if (KANA_ONLY_REGEX.test(trimmed)) {
    return normalizeReadingText(trimmed);
  }

  if (ASCII_ROMAJI_REGEX.test(trimmed)) {
    const cleanedAscii = trimmed.toLowerCase().replace(/[\s']/g, '');
    return romajiToHira(cleanedAscii);
  }

  return '';
}

export function isKanjiReadingMatch(userInput: string, rawAnswer: string): boolean {
  const userHira = convertReadingInputToHira(userInput);
  if (!userHira) return false;
  const accepted = buildAcceptedReadings(rawAnswer);
  return accepted.has(userHira);
}
