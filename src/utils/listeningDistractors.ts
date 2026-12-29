import { DATA, SENTENCE_BANK } from '../data/minnaData';
import type { ActiveVocabItem, ListeningAnswerMode, SentenceItem } from '../types';

type VocabTuple = ActiveVocabItem['v'];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function isKatakanaOnly(text: string): boolean {
  return /^[\u30A0-\u30FFー・]+$/.test(text);
}

function isHiraganaOnly(text: string): boolean {
  return /^[\u3040-\u309Fー]+$/.test(text);
}

function normalizeForCompare(text: string): string {
  return text.trim().replace(/\s+/g, ' ').replace(/[。．\.！!？?]/g, '').toLowerCase();
}

function isQuestionSentenceVi(vi: string): boolean {
  return vi.trim().endsWith('?');
}

function isQuestionSentenceJp(jp: string): boolean {
  const t = jp.trim();
  return t.endsWith('か。') || t.endsWith('？') || t.endsWith('?');
}

const VI_STOPWORDS = new Set([
  'là',
  'và',
  'của',
  'ở',
  'trong',
  'cho',
  'với',
  'để',
  'đến',
  'từ',
  'thì',
  'mà',
  'nhưng',
  'hay',
  'hoặc',
  'này',
  'kia',
  'đó',
  'một',
  'các',
  'những',
  'rất',
  'quá',
  'hơn',
  'nhất',
  'được',
  'bị',
  'bằng',
  'lúc',
  'khi',
  'tại',
  'có',
  'còn',
  'cũng',
  'đang',
  'đã',
  'sẽ',
  'chưa',
  'không',
  'tôi',
  'bạn',
  'anh',
  'chị',
  'em',
  'ấy',
  'ông',
  'bà',
]);

function extractViKeywords(vi: string): Set<string> {
  const tokens = vi
    .toLowerCase()
    .replace(/[.,!?;:()"'–—]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !VI_STOPWORDS.has(t));
  return new Set(tokens);
}

function getViOpening(vi: string): string {
  const parts = vi.trim().toLowerCase().split(/\s+/);
  return parts.slice(0, 2).join(' ');
}

function getAllLevelSentences(lessonId: string): SentenceItem[] {
  const isN4 = Number(lessonId) >= 26;
  const start = isN4 ? 26 : 1;
  const end = isN4 ? 50 : 25;
  const out: SentenceItem[] = [];
  for (let n = start; n <= end; n++) {
    const bank = SENTENCE_BANK[String(n)];
    if (!bank) continue;
    bank.forEach((s) => {
      out.push({
        id: String(n),
        vi: s[0],
        gp: s[1],
        chunks: s[2],
        exp: s[3],
      });
    });
  }
  return out;
}

function countSharedChunks(a: string[], b: string[]): number {
  const setA = new Set(a.map((c) => c.replace(/[。、]/g, '')));
  let shared = 0;
  for (const ch of b) {
    const clean = ch.replace(/[。、]/g, '');
    if (clean.length >= 2 && setA.has(clean)) shared++;
  }
  return shared;
}

function getJpBigramOverlap(a: string, b: string): number {
  const ca = a.replace(/[。、\s]/g, '');
  const cb = b.replace(/[。、\s]/g, '');
  if (ca.length < 2 || cb.length < 2) return 0;
  const bigramsA = new Set<string>();
  for (let i = 0; i < ca.length - 1; i++) bigramsA.add(ca.slice(i, i + 2));
  let hits = 0;
  for (let i = 0; i < cb.length - 1; i++) {
    if (bigramsA.has(cb.slice(i, i + 2))) hits++;
  }
  return hits;
}

/**
 * Known noun/na-adj stems ending in い so we don't mistakenly treat them as i-adjectives
 * when mutating ～です。 → ～じゃありません。
 */
const NON_I_ADJ_ENDING_WITH_I = [
  'さい',
  'がくせい',
  'かい',
  'がい',
  'ゆうめい',
  'きれい',
  'きらい',
  'よてい',
  'せんせい',
  'とけい',
  'おてあらい',
  'だい',
  'かいしゃ',
  'えい',
];

const SAFE_I_ADJ_SUFFIXES = [
  'むずかしい',
  'やさしい',
  'さむい',
  'あつい',
  'ふるい',
  'あたらしい',
  'たかい',
  'やすい',
  'おいしい',
  'まずい',
  'からい',
  'あまい',
  'はやい',
  'おそい',
  'おもしろい',
  'つまらない',
  'ながい',
  'みじかい',
  'あかるい',
  'くらい',
  'ちかい',
  'とおい',
  'おおきい',
  'ちいさい',
  'うれしい',
  'かなしい',
  'いそがしい',
  'さびしい',
  'すずしい',
  'あたたかい',
  'にくい',
  'ほしい',
  'わるい',
  'よい',
  'ひどい',
  'すくない',
  'おおい',
  'おもい',
  'かるい',
  'ひろい',
  'せまい',
  'つよい',
  'よわい',
  'ねむい',
  'いたく',
  'いたい',
];

function generateJpEndingMutations(fullJp: string): string[] {
  const results: string[] = [];
  const push = (s: string) => {
    if (s && s !== fullJp && !results.includes(s)) results.push(s);
  };

  // Ordered from most specific to most general
  const exactRules: { suffix: string; alts: string[] }[] = [
    { suffix: 'じゃありませんでした。', alts: ['じゃありません。', 'でした。', 'です。'] },
    { suffix: 'じゃありません。', alts: ['です。', 'じゃありませんでした。', 'でした。', 'ですか。'] },
    { suffix: 'ありませんでした。', alts: ['ありました。', 'ありません。', 'あります。'] },
    { suffix: 'ありません。', alts: ['あります。', 'ありませんでした。', 'ありました。', 'ありますか。'] },
    { suffix: 'ありました。', alts: ['ありませんでした。', 'あります。', 'ありません。', 'ありましたか。'] },
    { suffix: 'あります。', alts: ['ありません。', 'ありました。', 'ありませんでした。', 'ありますか。'] },
    { suffix: 'いませんでした。', alts: ['いました。', 'いません。', 'います。'] },
    { suffix: 'ていませんでした。', alts: ['ていました。', 'ていません。', 'ています。'] },
    { suffix: 'ていません。', alts: ['ています。', 'ていました。', 'てください。', 'ていますか。'] },
    { suffix: 'ていました。', alts: ['ています。', 'ていません。', 'ていませんでした。'] },
    { suffix: 'ていますか。', alts: ['ています。', 'ていません。', 'ていましたか。'] },
    { suffix: 'ています。', alts: ['ていました。', 'ていません。', 'てください。', 'ていますか。'] },
    { suffix: 'てください。', alts: ['ています。', 'ていました。', 'てもいいですか。', 'てはいけません。'] },
    { suffix: 'ないでください。', alts: ['なければなりません。', 'なくてもいいです。', 'ませんか。'] },
    { suffix: 'てもいいですか。', alts: ['てはいけません。', 'てください。', 'てもいいです。'] },
    { suffix: 'てもいいです。', alts: ['てはいけません。', 'てもいいですか。', 'てください。'] },
    { suffix: 'なくてもいいです。', alts: ['なければなりません。', 'てもいいです。', 'なくてはいけません。'] },
    { suffix: 'なければなりません。', alts: ['なくてもいいです。', 'ないでください。', 'てはいけません。'] },
    { suffix: 'てはいけません。', alts: ['てもいいです。', 'てください。', 'てもいいですか。'] },
    { suffix: 'たくなかったです。', alts: ['たかったです。', 'たくないです。', 'たいです。'] },
    { suffix: 'たかったです。', alts: ['たくなかったです。', 'たいです。', 'たくないです。'] },
    { suffix: 'たくないです。', alts: ['たいです。', 'たくなかったです。', 'たかったです。'] },
    { suffix: 'たいです。', alts: ['たくないです。', 'たかったです。', 'たくなかったです。', 'たいですか。'] },
    { suffix: 'ことができませんでした。', alts: ['ことができました。', 'ことができません。', 'ことができます。'] },
    { suffix: 'ことができません。', alts: ['ことができます。', 'ことができました。', 'ことができませんでした。'] },
    { suffix: 'ことができました。', alts: ['ことができませんでした。', 'ことができます。', 'ことができません。'] },
    { suffix: 'ことができます。', alts: ['ことができません。', 'ことができました。', 'ことができませんでした。'] },
    { suffix: 'たことがあります。', alts: ['たことがありません。', 'たことがありますか。', 'ていません。'] },
    { suffix: 'たことがありません。', alts: ['たことがあります。', 'たことがありますか。', 'ています。'] },
    { suffix: 'かもしれません。', alts: ['とおもいます。', 'でしょう。', 'はずです。'] },
    { suffix: 'とおもいます。', alts: ['とおもいません。', 'とおもいました。', 'かもしれません。'] },
    { suffix: 'ませんか。', alts: ['ますか。', 'ましょうか。', 'ません。', 'ましょう。'] },
    { suffix: 'ましょうか。', alts: ['ましょう。', 'ませんか。', 'ますか。'] },
    { suffix: 'ましょう。', alts: ['ましょうか。', 'ませんか。', 'ました。'] },
    { suffix: 'ませんでした。', alts: ['ました。', 'ません。', 'ます。', 'ませんでしたか。'] },
    { suffix: 'ましたか。', alts: ['ますか。', 'ました。', 'ませんでしたか。', 'ませんか。'] },
    { suffix: 'ました。', alts: ['ませんでした。', 'ます。', 'ません。', 'ましたか。'] },
    { suffix: 'ますか。', alts: ['ましたか。', 'ませんか。', 'ます。', 'ました。'] },
    { suffix: 'ません。', alts: ['ます。', 'ませんでした。', 'ました。', 'ませんか。'] },
    { suffix: 'ます。', alts: ['ません。', 'ました。', 'ませんでした。', 'ましょう。'] },
    { suffix: 'でしたか。', alts: ['ですか。', 'でした。', 'じゃありませんでした。'] },
    { suffix: 'でした。', alts: ['です。', 'でしたか。', 'じゃありませんでした。'] },
    { suffix: 'ですか。', alts: ['です。', 'でしたか。', 'じゃありません。'] },
    { suffix: 'ないほうがいいです。', alts: ['ないほうがいいですか。', 'ないほうがいいですよ。'] },
    { suffix: 'たほうがいいです。', alts: ['たほうがいいですか。', 'たほうがいいですよ。'] },
  ];

  for (const rule of exactRules) {
    if (fullJp.endsWith(rule.suffix)) {
      const stem = fullJp.slice(0, -rule.suffix.length);
      rule.alts.forEach((alt) => push(stem + alt));
      return results;
    }
  }

  // Handle ～くないです。
  if (fullJp.endsWith('くないです。')) {
    const stem = fullJp.slice(0, -'くないです。'.length);
    push(stem + 'くなかったです。');
    push(stem + 'くないですか。');
    if (stem === 'よく') {
      push('いいです。');
    } else if (stem.endsWith('よく')) {
      push(stem.slice(0, -2) + 'いいです。');
    } else {
      push(stem + 'いです。');
    }
    return results;
  }

  // Handle ～いいです。
  if (fullJp.endsWith('いいです。')) {
    const stem = fullJp.slice(0, -'いいです。'.length);
    push(stem + 'よくないです。');
    push(stem + 'よかったです。');
    push(stem + 'いいですか。');
    return results;
  }

  // General ～です。
  if (fullJp.endsWith('です。')) {
    const stem = fullJp.slice(0, -3);
    const isIAdj = SAFE_I_ADJ_SUFFIXES.some((adj) => stem.endsWith(adj));
    const isNounEndingI = NON_I_ADJ_ENDING_WITH_I.some((w) => stem.endsWith(w));

    if (isIAdj && !isNounEndingI) {
      const root = stem.slice(0, -1);
      push(root + 'くないです。');
      push(root + 'かったです。');
      push(root + 'くなかったです。');
      push(stem + 'ですか。');
    } else if (!stem.endsWith('い') || isNounEndingI) {
      push(stem + 'じゃありません。');
      push(stem + 'でした。');
      push(stem + 'ですか。');
      push(stem + 'じゃありませんでした。');
    } else {
      push(stem + 'でした。');
      push(stem + 'ですか。');
    }
  }

  return results;
}

const NON_PARTICLE_CHUNKS = new Set([
  'ちょっと',
  'ずっと',
  'きっと',
  'やっと',
  'もっと',
  'ほんとう',
  'もともと',
  'あとで',
  'ひとりで',
  'ぜんぶで',
  'みんなで',
  'なんども',
  'いつでも',
  'どこでも',
  'だれでも',
  'とても',
  'もうすぐ',
  'やっぱり',
  'たぶん',
  'やはり',
  'もし',
  'でも',
  'だから',
  'ですから',
  'それから',
  'あとから',
  'いまから',
  'これから',
  'いままで',
]);

/**
 * Generates surgical single-particle swaps on chunks that sound distinct in audio.
 * Never swaps は↔わ, へ↔え, を↔お (homophones) or に↔へ (ambiguous movement).
 */
function generateJpParticleSwaps(chunks: string[], fullJp: string): string[] {
  const swaps: [string, string[]][] = [
    ['から', ['まで', 'で']],
    ['まで', ['から', 'に']],
    ['も', ['は', 'が']],
    ['は', ['も']],
    ['を', ['が', 'に']],
    ['で', ['から', 'と', 'まで']],
    ['と', ['から', 'で']],
    ['へ', ['から', 'まで']],
  ];

  const out: string[] = [];
  for (let i = 0; i < chunks.length - 1; i++) {
    const chunk = chunks[i];
    if (chunk.length < 3 || NON_PARTICLE_CHUNKS.has(chunk)) continue;
    for (const [particle, alts] of swaps) {
      if (chunk.endsWith(particle) && chunk.length > particle.length) {
        for (const alt of alts) {
          const mutated = [...chunks];
          mutated[i] = chunk.slice(0, -particle.length) + alt;
          const joined = mutated.join('');
          if (joined !== fullJp && !out.includes(joined)) {
            out.push(joined);
          }
        }
        break;
      }
    }
  }
  return shuffle(out);
}

/**
 * Replaces a single non-final chunk with a different chunk from the same lesson/level
 * that shares the exact same trailing particle and similar length.
 */
function generateJpChunkSwaps(
  item: SentenceItem,
  samePool: SentenceItem[],
  fullJp: string
): string[] {
  const particles = ['から', 'まで', 'より', 'では', 'には', 'へ', 'で', 'と', 'を', 'に', 'は', 'が', 'も'];
  const out: string[] = [];

  for (let i = 0; i < item.chunks.length - 1; i++) {
    const targetChunk = item.chunks[i];
    if (
      targetChunk.length < 3 ||
      targetChunk.includes('、') ||
      NON_PARTICLE_CHUNKS.has(targetChunk)
    ) {
      continue;
    }
    const p = particles.find((pt) => targetChunk.endsWith(pt) && targetChunk.length > pt.length);
    if (!p) continue;

    // Avoid swapping を objects (can produce nonsensical verb+object pairs like かさをききながら)
    if (p === 'を') continue;

    const candidates: string[] = [];
    for (const other of samePool) {
      if (other.chunks.join('') === fullJp) continue;
      for (const oc of other.chunks.slice(0, -1)) {
        if (
          oc !== targetChunk &&
          oc.length >= 3 &&
          !oc.includes('、') &&
          !NON_PARTICLE_CHUNKS.has(oc) &&
          oc.endsWith(p) &&
          Math.abs(oc.length - targetChunk.length) <= 3 &&
          !candidates.includes(oc)
        ) {
          candidates.push(oc);
        }
      }
    }

    for (const repl of shuffle(candidates).slice(0, 3)) {
      const mutated = [...item.chunks];
      mutated[i] = repl;
      const joined = mutated.join('');
      if (joined !== fullJp && !out.includes(joined)) out.push(joined);
    }
  }
  return shuffle(out);
}

/**
 * Produces strictly grammatical, clearly-distinct Vietnamese minimal-pair flips.
 * Conservative, mutually exclusive rules only — never invents awkward Vietnamese!
 */
function generateViMinimalPairs(vi: string): string[] {
  const trimmed = vi.trim();
  const out: string[] = [];
  const push = (s: string) => {
    const cleaned = s.trim();
    if (
      cleaned &&
      normalizeForCompare(cleaned) !== normalizeForCompare(trimmed) &&
      !out.some((x) => normalizeForCompare(x) === normalizeForCompare(cleaned))
    ) {
      out.push(cleaned);
    }
  };

  // Time reference swaps (always natural & very effective in listening!)
  const timeSwaps: [string, string[]][] = [
    ['Hôm qua', ['Hôm nay', 'Ngày mai']],
    ['Ngày mai', ['Hôm nay', 'Hôm qua']],
    ['Hôm nay', ['Hôm qua', 'Ngày mai']],
    ['Tuần trước', ['Tuần này', 'Tuần sau']],
    ['Tuần sau', ['Tuần trước', 'Tuần này']],
    ['Chủ nhật', ['Thứ bảy', 'Thứ hai']],
    ['Sáng nay', ['Tối nay', 'Chiều nay']],
    ['Mỗi ngày', ['Mỗi tuần', 'Cuối tuần']],
    ['cùng với bạn', ['một mình', 'cùng với gia đình']],
    ['cùng tôi', ['một mình', 'cùng bạn ấy']],
  ];
  for (const [phrase, alts] of timeSwaps) {
    if (trimmed.includes(phrase)) {
      alts.forEach((alt) => push(trimmed.replace(phrase, alt)));
      break;
    }
  }

  // Strictly mutually-exclusive polarity / tense / mood flips
  if (trimmed.includes('không phải là ')) {
    push(trimmed.replace('không phải là ', 'là '));
    push(trimmed.replace('không phải là ', 'đã từng là '));
    if (trimmed.endsWith('.')) {
      push(trimmed.slice(0, -1).replace('không phải là ', 'có phải là ') + ' không?');
    }
  } else if (/có phải.+không\?$/i.test(trimmed)) {
    const stmt = trimmed.replace(/có phải\s*/i, '').replace(/\s*không\?$/i, '.');
    push(stmt);
    push(trimmed.replace(/có phải/i, 'không phải').replace(/\s*không\?$/i, '.'));
  } else if (trimmed.startsWith('Xin hãy ')) {
    push('Xin đừng ' + trimmed.slice('Xin hãy '.length));
  } else if (trimmed.startsWith('Xin đừng ')) {
    push('Xin hãy ' + trimmed.slice('Xin đừng '.length));
    push('Bạn có thể ' + trimmed.slice('Xin đừng '.length));
  } else if (trimmed.includes('không biết ')) {
    push(trimmed.replace('không biết ', 'đã biết rõ '));
    push(trimmed.replace('không biết ', 'rất muốn biết '));
  } else if (trimmed.includes(' đã không ')) {
    push(trimmed.replace(' đã không ', ' đã '));
    push(trimmed.replace(' đã không ', ' sẽ không '));
  } else if (trimmed.includes(' sẽ không ')) {
    push(trimmed.replace(' sẽ không ', ' sẽ '));
    push(trimmed.replace(' sẽ không ', ' đã không '));
  } else if (trimmed.includes(' không muốn ')) {
    push(trimmed.replace(' không muốn ', ' muốn '));
    push(trimmed.replace(' không muốn ', ' đã muốn '));
  } else if (trimmed.includes(' muốn ')) {
    push(trimmed.replace(' muốn ', ' không muốn '));
    push(trimmed.replace(' muốn ', ' đã muốn '));
  } else if (trimmed.includes(' không thể ')) {
    push(trimmed.replace(' không thể ', ' có thể '));
    push(trimmed.replace(' không thể ', ' chưa thể '));
  } else if (trimmed.includes(' có thể ')) {
    push(trimmed.replace(' có thể ', ' không thể '));
    push(trimmed.replace(' có thể ', ' sắp có thể '));
  } else if (trimmed.includes(' cũng là ')) {
    push(trimmed.replace(' cũng là ', ' là '));
    push(trimmed.replace(' cũng là ', ' không phải là '));
  } else if (trimmed.includes(' là ') && trimmed.endsWith('.')) {
    push(trimmed.replace(' là ', ' không phải là '));
    push(trimmed.replace(' là ', ' đã từng là '));
  } else if (trimmed.includes(' đã ')) {
    push(trimmed.replace(' đã ', ' chưa '));
    push(trimmed.replace(' đã ', ' không '));
    push(trimmed.replace(' đã ', ' sẽ '));
  } else if (trimmed.includes(' đang ')) {
    push(trimmed.replace(' đang ', ' đã '));
    push(trimmed.replace(' đang ', ' sẽ '));
    push(trimmed.replace(' đang ', ' không '));
  } else if (
    trimmed.includes(' không ') &&
    trimmed.endsWith('.') &&
    !/(sẽ|đã|chưa|lắm đâu|nữa|bao giờ)/i.test(trimmed)
  ) {
    push(trimmed.replace(' không ', ' '));
    push(trimmed.replace(' không ', ' đã '));
    push(trimmed.replace(' không ', ' sẽ '));
  } else if (trimmed.includes(' sẽ ')) {
    push(trimmed.replace(' sẽ ', ' đã '));
    push(trimmed.replace(' sẽ ', ' không '));
  }

  return shuffle(out);
}

/**
 * Generates 3 hard, plausible, unambiguous distractors for a listening sentence question.
 */
export function buildSentenceDistractors(
  item: SentenceItem,
  lessonSentencePool: SentenceItem[],
  answerMode: ListeningAnswerMode
): string[] {
  const fullJp = item.chunks.join('');
  const correct = answerMode === 'vi' ? item.vi : fullJp;
  const correctNorm = normalizeForCompare(correct);

  const chosen: string[] = [];
  const usedNorm = new Set<string>([correctNorm]);

  const tryAdd = (cand: string): boolean => {
    const clean = cand.trim();
    const norm = normalizeForCompare(clean);
    if (!clean || usedNorm.has(norm)) return false;
    usedNorm.add(norm);
    chosen.push(clean);
    return true;
  };

  // Build broader same-level pool for chunk swaps and similarity ranking
  const levelPool = getAllLevelSentences(item.id);
  const sameLessonPool = lessonSentencePool.length > 0 ? lessonSentencePool : levelPool;

  if (answerMode === 'jp') {
    // Mix surgical mutations: prioritize ending flips + particle/chunk swap so choices feel ultra-close!
    const endingMuts = shuffle(generateJpEndingMutations(fullJp));
    const particleMuts = generateJpParticleSwaps(item.chunks, fullJp);
    const chunkMuts = generateJpChunkSwaps(item, sameLessonPool, fullJp);

    // Take up to 2 ending mutations + 1 particle/chunk swap (or fill with remaining mutations)
    if (endingMuts[0]) tryAdd(endingMuts[0]);
    if (chunkMuts[0] && chosen.length < 3) tryAdd(chunkMuts[0]);
    else if (particleMuts[0] && chosen.length < 3) tryAdd(particleMuts[0]);
    if (endingMuts[1] && chosen.length < 3) tryAdd(endingMuts[1]);
    if (particleMuts[0] && chosen.length < 3) tryAdd(particleMuts[0]);
    for (const m of [...chunkMuts, ...endingMuts, ...particleMuts]) {
      if (chosen.length >= 3) break;
      tryAdd(m);
    }
  } else {
    // Vietnamese mode: up to 2 clean minimal-pair meaning flips + highest-similarity real sentences
    const viMuts = generateViMinimalPairs(item.vi);
    for (const m of viMuts.slice(0, 2)) {
      if (chosen.length >= 2) break;
      tryAdd(m);
    }
  }

  // Fallback / remaining slots: rank real sentences from same lesson + same level by similarity
  if (chosen.length < 3) {
    const targetIsQ = answerMode === 'vi' ? isQuestionSentenceVi(item.vi) : isQuestionSentenceJp(fullJp);
    const targetKeywords = extractViKeywords(item.vi);
    const targetOpening = getViOpening(item.vi);
    const targetLen = correct.length;

    const mergedMap = new Map<string, SentenceItem>();
    for (const s of [...sameLessonPool, ...levelPool]) {
      const sJp = s.chunks.join('');
      if (sJp === fullJp) continue;
      if (!mergedMap.has(sJp)) mergedMap.set(sJp, s);
    }

    const scored = [...mergedMap.values()].map((cand) => {
      const cJp = cand.chunks.join('');
      const cText = answerMode === 'vi' ? cand.vi : cJp;
      const cIsQ = answerMode === 'vi' ? isQuestionSentenceVi(cand.vi) : isQuestionSentenceJp(cJp);

      let score = 0;
      if (cand.id === item.id) score += 28;
      if (item.gp && cand.gp === item.gp) score += 35;
      if (cIsQ === targetIsQ) score += 40;

      // Length similarity (strong anti-guess signal!)
      const lenDiff = Math.abs(cText.length - targetLen);
      score += Math.max(0, 25 - lenDiff * 2);

      if (answerMode === 'vi') {
        if (getViOpening(cand.vi) === targetOpening) score += 22;
        const cKeywords = extractViKeywords(cand.vi);
        let sharedKw = 0;
        cKeywords.forEach((kw) => {
          if (targetKeywords.has(kw)) sharedKw++;
        });
        score += Math.min(45, sharedKw * 15);
      } else {
        score += Math.min(40, countSharedChunks(item.chunks, cand.chunks) * 18);
        score += Math.min(30, getJpBigramOverlap(fullJp, cJp) * 4);
      }

      // Tiny jitter so ties vary across sessions
      score += Math.random() * 6;
      return { text: cText, score };
    });

    scored.sort((a, b) => b.score - a.score);
    for (const s of scored) {
      if (chosen.length >= 3) break;
      tryAdd(s.text);
    }
  }

  return shuffle([correct, ...chosen.slice(0, 3)]);
}

function getAllLevelVocab(lessonId: string): { id: string; entry: VocabTuple }[] {
  const isN4 = Number(lessonId) >= 26;
  const start = isN4 ? 26 : 1;
  const end = isN4 ? 50 : 25;
  const out: { id: string; entry: VocabTuple }[] = [];
  for (let n = start; n <= end; n++) {
    const id = String(n);
    const vocab = DATA[id]?.vocab;
    if (!vocab) continue;
    vocab.forEach((entry) => out.push({ id, entry }));
  }
  return out;
}

function scoreVocabSimilarity(
  target: ActiveVocabItem,
  candLessonId: string,
  cand: VocabTuple,
  answerMode: ListeningAnswerMode
): number {
  const [tJp, tKanji, tVi] = target.v;
  const [cJp, cKanji] = cand;
  let score = 0;

  if (candLessonId === target.id) score += 22;

  // Same script (katakana loanwords vs hiragana native words)
  if (isKatakanaOnly(tJp) && isKatakanaOnly(cJp)) score += 32;
  else if (isHiraganaOnly(tJp) && isHiraganaOnly(cJp)) score += 14;

  // Similar mora/character length
  score += Math.max(0, 20 - Math.abs(tJp.length - cJp.length) * 5);

  // Shared phonetic prefix / suffix
  if (tJp[0] && tJp[0] === cJp[0]) score += 28;
  if (tJp.length >= 2 && cJp.length >= 2 && tJp.slice(0, 2) === cJp.slice(0, 2)) score += 36;
  if (tJp.slice(-1) === cJp.slice(-1)) score += 18;
  if (tJp.length >= 2 && cJp.length >= 2 && tJp.slice(-2) === cJp.slice(-2)) score += 26;

  // Shared Japanese bigrams (catches minimal pairs like びょういん / びよういん)
  score += Math.min(35, getJpBigramOverlap(tJp, cJp) * 12);

  // Shared Kanji character when choosing Japanese text
  if (answerMode === 'jp' && tKanji && cKanji) {
    for (const ch of tKanji) {
      if (ch.charCodeAt(0) > 0x4e00 && cKanji.includes(ch)) {
        score += 30;
        break;
      }
    }
  }

  // Similar Vietnamese meaning length so learners can't pick the outlier length
  if (answerMode === 'vi') {
    score += Math.max(0, 12 - Math.abs(tVi.length - cand[2].length));
  }

  // Light jitter to keep variety on replays
  score += Math.random() * 8;
  return score;
}

/**
 * Generates 3 phonetically/visually similar, strictly unambiguous distractors for word listening.
 */
export function buildWordDistractors(
  item: ActiveVocabItem,
  answerMode: ListeningAnswerMode
): string[] {
  const [jp, kanji, vi] = item.v;
  const correct = answerMode === 'vi' ? vi : kanji ? `${kanji} (${jp})` : jp;

  const lessonVocab = (DATA[item.id]?.vocab || []).map((entry) => ({ id: item.id, entry }));
  const levelVocab = getAllLevelVocab(item.id);
  const candidates = [...lessonVocab, ...levelVocab];

  const scored = candidates
    .filter(({ entry }) => entry[0] !== jp && entry[2] !== vi)
    .map(({ id, entry }) => ({
      entry,
      score: scoreVocabSimilarity(item, id, entry, answerMode),
    }))
    .sort((a, b) => b.score - a.score);

  const choices = [correct];
  const usedJp = new Set<string>([jp]);
  const usedVi = new Set<string>([vi]);
  const usedKanji = new Set<string>(kanji ? [kanji] : []);

  for (const { entry } of scored) {
    if (choices.length >= 4) break;
    if (usedJp.has(entry[0]) || usedVi.has(entry[2]) || (entry[1] && usedKanji.has(entry[1]))) {
      continue;
    }
    const cand = answerMode === 'vi' ? entry[2] : entry[1] ? `${entry[1]} (${entry[0]})` : entry[0];
    if (!choices.includes(cand)) {
      choices.push(cand);
      usedJp.add(entry[0]);
      usedVi.add(entry[2]);
      if (entry[1]) usedKanji.add(entry[1]);
    }
  }

  return shuffle(choices);
}
