import { DATA } from '../data/minnaData';
import type { ActiveVocabItem } from '../types';
import { makeVocabKey } from '../types';

type VocabTuple = ActiveVocabItem['v'];

/**
 * Normalizes Vietnamese text for accent-insensitive search:
 * lowercases, maps đ/Đ -> d, removes combining diacritics, collapses whitespace.
 */
export function normalizeVi(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function kataToHira(text: string): string {
  return text.replace(/[\u30A1-\u30F6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

function stripJpMarkers(text: string): string {
  return text
    .replace(/[～〜~\[\]()（）・･\s　]/g, '')
    .trim();
}

const ROMAJI_TABLE: [string, string][] = [
  // 3-char digraphs
  ['kya', 'きゃ'], ['kyu', 'きゅ'], ['kyo', 'きょ'],
  ['sha', 'しゃ'], ['shu', 'しゅ'], ['sho', 'しょ'], ['sya', 'しゃ'], ['syu', 'しゅ'], ['syo', 'しょ'],
  ['cha', 'ちゃ'], ['chu', 'ちゅ'], ['cho', 'ちょ'], ['tya', 'ちゃ'], ['tyu', 'ちゅ'], ['tyo', 'ちょ'],
  ['nya', 'にゃ'], ['nyu', 'にゅ'], ['nyo', 'にょ'],
  ['hya', 'ひゃ'], ['hyu', 'ひゅ'], ['hyo', 'ひょ'],
  ['mya', 'みゃ'], ['myu', 'みゅ'], ['myo', 'みょ'],
  ['rya', 'りゃ'], ['ryu', 'りゅ'], ['ryo', 'りょ'],
  ['gya', 'ぎゃ'], ['gyu', 'ぎゅ'], ['gyo', 'ぎょ'],
  ['jya', 'じゃ'], ['jyu', 'じゅ'], ['jyo', 'じょ'], ['zya', 'じゃ'], ['zyu', 'じゅ'], ['zyo', 'じょ'],
  ['bya', 'びゃ'], ['byu', 'びゅ'], ['byo', 'びょ'],
  ['pya', 'ぴゃ'], ['pyu', 'ぴゅ'], ['pyo', 'ぴょ'],
  ['shi', 'し'], ['chi', 'ち'], ['tsu', 'つ'],
  // 2-char combos
  ['ja', 'じゃ'], ['ju', 'じゅ'], ['jo', 'じょ'],
  ['ka', 'か'], ['ki', 'き'], ['ku', 'く'], ['ke', 'け'], ['ko', 'こ'],
  ['sa', 'さ'], ['si', 'し'], ['su', 'す'], ['se', 'せ'], ['so', 'そ'],
  ['ta', 'た'], ['ti', 'ち'], ['tu', 'つ'], ['te', 'て'], ['to', 'と'],
  ['na', 'な'], ['ni', 'に'], ['nu', 'ぬ'], ['ne', 'ね'], ['no', 'の'],
  ['ha', 'は'], ['hi', 'ひ'], ['hu', 'ふ'], ['fu', 'ふ'], ['he', 'へ'], ['ho', 'ほ'],
  ['ma', 'ま'], ['mi', 'み'], ['mu', 'む'], ['me', 'め'], ['mo', 'も'],
  ['ya', 'や'], ['yu', 'ゆ'], ['yo', 'よ'],
  ['ra', 'ら'], ['ri', 'り'], ['ru', 'る'], ['re', 'れ'], ['ro', 'ろ'],
  ['wa', 'わ'], ['wo', 'を'],
  ['ga', 'が'], ['gi', 'ぎ'], ['gu', 'ぐ'], ['ge', 'げ'], ['go', 'ご'],
  ['za', 'ざ'], ['zi', 'じ'], ['ji', 'じ'], ['zu', 'ず'], ['ze', 'ぜ'], ['zo', 'ぞ'],
  ['da', 'だ'], ['di', 'ぢ'], ['du', 'づ'], ['de', 'で'], ['do', 'ど'],
  ['ba', 'ば'], ['bi', 'び'], ['bu', 'ぶ'], ['be', 'べ'], ['bo', 'ぼ'],
  ['pa', 'ぱ'], ['pi', 'ぴ'], ['pu', 'ぷ'], ['pe', 'ぺ'], ['po', 'ぽ'],
  ['nn', 'ん'],
  // 1-char vowels
  ['a', 'あ'], ['i', 'い'], ['u', 'う'], ['e', 'え'], ['o', 'お'],
  ['-', 'ー'],
];

const VOWELS = new Set(['a', 'i', 'u', 'e', 'o', 'y']);

/**
 * Converts a plain ASCII Romaji string (e.g., "sensei", "gakkou", "tabemasu")
 * into Hiragana. Returns '' if the string isn't cleanly Romaji-like.
 */
export function romajiToHira(input: string): string {
  const s = input.toLowerCase().replace(/[^a-z-]/g, '');
  if (!s || !/^[a-z-]+$/.test(s)) return '';

  let out = '';
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    const next = s[i + 1];

    // Double consonant (sokuon っ), except nn / vowels
    if (
      next &&
      ch === next &&
      ch !== 'n' &&
      !VOWELS.has(ch) &&
      ch !== '-'
    ) {
      out += 'っ';
      i++;
      continue;
    }

    // Single 'n' followed by non-vowel consonant (or end of word) -> ん
    if (ch === 'n' && (!next || (!VOWELS.has(next) && next !== 'n'))) {
      out += 'ん';
      i++;
      continue;
    }

    let matched = false;
    for (const [rom, hira] of ROMAJI_TABLE) {
      if (s.startsWith(rom, i)) {
        out += hira;
        i += rom.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      return '';
    }
  }
  return out;
}

/**
 * Normalize elongated vowel variants for looser Kana/Romaji matching:
 * e.g., おう / おお -> おー (only used as secondary check so gakkou matches がっこう AND gakko).
 */
function collapseLongVowelsHira(hira: string): string {
  return hira
    .replace(/おう/g, 'おー')
    .replace(/おお/g, 'おー')
    .replace(/えい/g, 'えー')
    .replace(/いい/g, 'いー')
    .replace(/うう/g, 'うー')
    .replace(/ああ/g, 'あー');
}

export interface PreparedQuery {
  rawLower: string;
  viNorm: string;
  hira: string;
  hiraClean: string;
  hiraLoose: string;
  romajiHira: string;
  romajiLoose: string;
  isPureAscii: boolean;
}

export function prepareSearchQuery(rawQuery: string): PreparedQuery {
  const trimmed = rawQuery.trim();
  const rawLower = trimmed.toLowerCase();
  const viNorm = normalizeVi(trimmed);
  const hira = kataToHira(rawLower);
  const hiraClean = stripJpMarkers(hira);
  const hiraLoose = collapseLongVowelsHira(hiraClean);
  const isPureAscii = /^[a-z0-9\s\-']+$/.test(viNorm);
  const romajiHira = /^[a-z\-]+$/.test(rawLower) ? romajiToHira(rawLower) : '';
  const romajiLoose = romajiHira ? collapseLongVowelsHira(romajiHira) : '';

  return {
    rawLower,
    viNorm,
    hira,
    hiraClean,
    hiraLoose,
    romajiHira,
    romajiLoose,
    isPureAscii,
  };
}

/**
 * Returns a relevance score (> 0 if matched, 0 if no match).
 * Higher score = closer match (exact / prefix ranked above substring).
 */
export function scoreVocabMatch(v: VocabTuple, pq: PreparedQuery): number {
  if (!pq.rawLower) return 0;

  const jpRaw = v[0].toLowerCase();
  const jpHira = kataToHira(jpRaw);
  const jpClean = stripJpMarkers(jpHira);
  const jpLoose = collapseLongVowelsHira(jpClean);
  const kanjiRaw = v[1].toLowerCase();
  const kanjiHira = kataToHira(kanjiRaw);
  const kanjiClean = stripJpMarkers(kanjiHira);
  const viRaw = v[2].toLowerCase();
  const viNorm = normalizeVi(v[2]);
  const noteRaw = v[3].toLowerCase();
  const noteNorm = normalizeVi(v[3]);

  // Exact matches get highest priority
  if (jpClean && (jpClean === pq.hiraClean || (pq.romajiHira && jpClean === pq.romajiHira))) {
    return 120;
  }
  if (kanjiClean && kanjiClean === pq.hiraClean) return 115;
  if (viRaw === pq.rawLower) return 110;
  if (viNorm && viNorm === pq.viNorm) return 105;

  // Prefix matches
  if (jpClean && pq.hiraClean && jpClean.startsWith(pq.hiraClean)) return 95;
  if (kanjiRaw && kanjiRaw.startsWith(pq.rawLower)) return 92;
  if (pq.romajiHira && jpClean && jpClean.startsWith(pq.romajiHira)) return 90;
  if (viRaw.startsWith(pq.rawLower)) return 85;
  if (pq.viNorm && viNorm.startsWith(pq.viNorm)) return 82;

  // Substring matches (Japanese raw, Kanji, Katakana↔Hiragana, Romaji)
  if (jpRaw.includes(pq.rawLower) || (pq.hiraClean && jpClean.includes(pq.hiraClean))) return 75;
  if (kanjiRaw.includes(pq.rawLower) || (pq.hiraClean && kanjiClean.includes(pq.hiraClean))) return 72;
  if (pq.romajiHira && jpClean.includes(pq.romajiHira)) return 70;
  if (pq.hiraLoose.length >= 2 && jpLoose.includes(pq.hiraLoose)) return 62;
  if (pq.romajiLoose.length >= 2 && jpLoose.includes(pq.romajiLoose)) return 60;

  // Vietnamese meaning (exact diacritic then accent-insensitive)
  if (viRaw.includes(pq.rawLower)) return 68;
  if (pq.viNorm && viNorm.includes(pq.viNorm)) return 58;

  // Note field
  if (noteRaw.includes(pq.rawLower)) return 35;
  if (pq.viNorm && noteNorm.includes(pq.viNorm)) return 28;

  return 0;
}

export function matchesVocab(v: VocabTuple, pq: PreparedQuery): boolean {
  return scoreVocabMatch(v, pq) > 0;
}

export function searchVocabInLessons(
  rawQuery: string,
  lessonIds: string[]
): ActiveVocabItem[] {
  const pq = prepareSearchQuery(rawQuery);
  if (!pq.rawLower) return [];

  const hits: { item: ActiveVocabItem; score: number }[] = [];
  for (const id of lessonIds) {
    const vocab = DATA[id]?.vocab;
    if (!vocab) continue;
    for (const v of vocab) {
      const score = scoreVocabMatch(v, pq);
      if (score > 0) {
        hits.push({ item: { id, v, key: makeVocabKey(id, v) }, score });
      }
    }
  }

  hits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return Number(a.item.id) - Number(b.item.id);
  });

  return hits.map((h) => h.item);
}
