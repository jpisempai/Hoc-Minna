import { SENTENCE_BANK } from '../data/minnaData';
import type { ScrambleDifficulty, ScrambleScope, SentenceItem } from '../types';

export function isValidSentence(item: SentenceItem | null | undefined): boolean {
  if (!item || !item.vi || !item.gp || !Array.isArray(item.chunks)) return false;
  const vi = String(item.vi).trim();
  const chunks = item.chunks.map((c) => String(c || '').trim()).filter(Boolean);
  if (vi.length < 4 || chunks.length < 2) return false;
  const fullJp = chunks.join('');
  if (fullJp.length < 3) return false;
  return true;
}

export function getSentencesForLesson(lessonId: string, scope: ScrambleScope): SentenceItem[] {
  const getRawForSingleLesson = (id: string): SentenceItem[] => {
    const bank = SENTENCE_BANK[id];
    if (bank) {
      return bank.map((s) => ({
        id: String(id),
        vi: s[0],
        gp: s[1],
        chunks: s[2],
        exp: s[3],
      }));
    }
    return [];
  };

  let result: SentenceItem[] = [];
  const targetNum = Number(lessonId);

  if (scope === 'cumulative') {
    const startNum = targetNum >= 26 ? 26 : 1;
    for (let n = startNum; n <= targetNum; n++) {
      result.push(...getRawForSingleLesson(String(n)));
    }
    const currentOnes = result.filter((x) => Number(x.id) === targetNum);
    const prevOnes = result.filter((x) => Number(x.id) < targetNum).sort(() => Math.random() - 0.5);
    result = [...currentOnes, ...prevOnes];
  } else {
    result = getRawForSingleLesson(String(lessonId));
  }

  return result.filter(isValidSentence);
}

export function getSentencesForLessons(lessonIds: string[]): SentenceItem[] {
  const result: SentenceItem[] = [];
  for (const id of lessonIds) {
    const bank = SENTENCE_BANK[id];
    if (!bank) continue;
    bank.forEach((s) => {
      result.push({
        id: String(id),
        vi: s[0],
        gp: s[1],
        chunks: s[2],
        exp: s[3],
      });
    });
  }
  return result.filter(isValidSentence).sort(() => Math.random() - 0.5);
}

const PARTICLES = [
  'からは', 'までは', 'へは', 'には', 'では', 'とは', 'のも', 'にも', 'でも', 'へも',
  'から', 'まで', 'より', 'へも', 'とか', 'だけ', 'しか',
  'は', 'が', 'を', 'に', 'へ', 'で', 'と', 'の', 'も', 'か',
];

const SKIP_STEMS = ['だれ', 'なに', 'どこ', 'いつ', 'どう', 'おな', 'ここ', 'そこ', 'あそ', 'こ', 'そ', 'あ', 'ど', 'き', 'し'];

export function splitParticlesFromChunks(chunks: string[]): string[] {
  const result: string[] = [];
  chunks.forEach((chunk) => {
    const m = chunk.match(/^(.+?)([。、？]+)?$/);
    if (!m) {
      result.push(chunk);
      return;
    }
    const body = m[1];
    const punct = m[2] || '';

    if (body.length <= 1) {
      result.push(chunk);
      return;
    }

    let matched = false;
    for (const p of PARTICLES) {
      if (body.endsWith(p) && body.length > p.length) {
        const stem = body.slice(0, body.length - p.length);
        if (stem.length >= 2 && !SKIP_STEMS.includes(stem)) {
          result.push(stem);
          result.push(p + punct);
          matched = true;
          break;
        }
      }
    }
    if (!matched) result.push(chunk);
  });
  return result;
}

export function ensureMinSixChunks(item: SentenceItem): { vi: string; chunks: string[] } {
  const chunks = splitParticlesFromChunks(item.chunks);
  const vi = item.vi;
  if (chunks.length >= 6) return { vi, chunks };

  const expanded: string[] = [];
  chunks.forEach((t) => {
    const m = t.match(/^(.+?)(です。|ます。|ました。|ません。|ですか。|。)$/);
    if (m && m[1].length >= 2 && expanded.length + (chunks.length - expanded.length) < 6) {
      expanded.push(m[1]);
      expanded.push(m[2]);
    } else {
      expanded.push(t);
    }
  });
  return { vi, chunks: expanded };
}

function getHardChunks(item: SentenceItem): string[] {
  const base = splitParticlesFromChunks(item.chunks);
  const expanded: string[] = [];
  base.forEach((t) => {
    const m = t.match(/^(.+?)(じゃありません。|ませんでした。|ありません。|ています。|ていました。|ください。|でしょう。|でした。|ました。|ません。|ですか。|です。|ます。|。)$/);
    if (m && m[1].length >= 1) {
      expanded.push(m[1]);
      expanded.push(m[2]);
    } else {
      expanded.push(t);
    }
  });
  return expanded;
}

function pickDistractors(item: SentenceItem, targetChunks: string[], pool: SentenceItem[], count: number): string[] {
  const usedSet = new Set(targetChunks);
  const candidateChunks: string[] = [];

  // Pull candidate chunks from other sentences in the same lesson/pool
  pool.forEach((s) => {
    if (s.chunks.join('') === item.chunks.join('')) return;
    splitParticlesFromChunks(s.chunks).forEach((c) => {
      const cleaned = c.trim();
      if (cleaned && !usedSet.has(cleaned) && !candidateChunks.includes(cleaned)) {
        candidateChunks.push(cleaned);
      }
    });
  });

  // Fallback particles if pool is small
  const fallbackParticles = ['を', 'に', 'で', 'が', 'は', 'へ', 'と', 'も', 'から'];
  fallbackParticles.forEach((p) => {
    if (!usedSet.has(p) && !candidateChunks.includes(p)) {
      candidateChunks.push(p);
    }
  });

  // Shuffle and take `count`
  for (let i = candidateChunks.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidateChunks[i], candidateChunks[j]] = [candidateChunks[j], candidateChunks[i]];
  }
  return candidateChunks.slice(0, count);
}

export function buildScrambleChunks(
  item: SentenceItem,
  difficulty: ScrambleDifficulty,
  pool: SentenceItem[]
): { vi: string; targetChunks: string[]; bankChunks: { text: string; isDistractor: boolean }[] } {
  let targetChunks: string[];
  let distractors: string[] = [];

  if (difficulty === 'easy') {
    targetChunks = item.chunks.map((c) => c.trim()).filter(Boolean);
  } else if (difficulty === 'medium') {
    targetChunks = ensureMinSixChunks(item).chunks;
  } else {
    targetChunks = getHardChunks(item);
    distractors = pickDistractors(item, targetChunks, pool, 3);
  }

  const bankChunks = [
    ...targetChunks.map((text) => ({ text, isDistractor: false })),
    ...distractors.map((text) => ({ text, isDistractor: true })),
  ];

  for (let i = bankChunks.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bankChunks[i], bankChunks[j]] = [bankChunks[j], bankChunks[i]];
  }

  return { vi: item.vi, targetChunks, bankChunks };
}
