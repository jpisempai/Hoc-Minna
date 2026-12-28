import { DATA, SENTENCE_BANK } from '../data/minnaData';
import { annotateSentenceToRuby } from './kanjiAnnotator';

export interface ParticleQuestion {
  key: string;
  lessonId: string;
  beforeBlank: string;
  afterBlank: string;
  beforeBlankRuby: string;
  afterBlankRuby: string;
  fullSentence: string;
  fullSentenceRuby: string;
  vi: string;
  grammarPoint: string;
  explanation: string;
  answer: string;
  choices: string[];
}

export interface GrammarQuestion {
  key: string;
  lessonId: string;
  detail: string;
  answer: string;
  choices: string[];
}

const CORE_PARTICLES = [
  'からは', 'までは', 'へは', 'には', 'では', 'とは', 'にも', 'でも', 'へも',
  'から', 'まで', 'より', 'だけ', 'しか',
  'は', 'が', 'を', 'に', 'へ', 'で', 'と', 'の', 'も',
];

const SIMPLE_PARTICLE_POOL = ['は', 'が', 'を', 'に', 'へ', 'で', 'と', 'の', 'も'];
const COMPOUND_PARTICLE_POOL = ['から', 'まで', 'より', 'だけ', 'しか', 'には', 'では', 'にも', 'でも'];

const SKIP_WORDS = new Set([
  'とても', 'ちょっと', 'ずっと', 'もっと', 'やっと', 'きっと', 'ほんと', 'あっと',
  'だんだん', 'いつも', 'みんな', 'だれも', 'なにも', 'どこも', 'いちども', 'どれも',
  'どちらも', 'いつでも', 'どこでも', 'だれでも', 'なんでも', 'こと', 'ひと', 'おと',
  'あと', 'そと', 'もと', 'しごと', 'ほんとう', 'ふつう', 'じぶん', 'ようじ',
  'ことし', 'ことば', 'おとな', 'こども', 'いっしょに', 'すぐに', 'とくに',
  'じょうずに', 'へたに', 'べんりに', 'きれいに', 'しずかに', 'しんせつに',
  'たいせつに', 'まじめに', 'ねっしんに', 'じゆうに', 'ほんとに', 'きれいに',
  'まえに', 'うしろに', 'うえに', 'したに', 'なかに', 'そとに', 'となりに',
  'ちかくに', 'あいだに', 'ひだりに', 'みぎに', 'あとに', 'そうに', 'ように', 'ために',
  'すんで', 'よんで', 'のんで', 'こんで', 'あそんで', 'しんで', 'およいで', 'いそいで',
  'ぬいで', 'さわいで', 'えらんで', 'とんで', 'ふんで', 'むすんで',
  'ないで', 'とらないで', 'わすれないで', 'すわないで', 'いかないで', 'たべないで',
  'みないで', 'しないで', 'かかないで', 'はなさないで', 'みがかないで', 'いれないで', 'もたないで',
  'あそこ', 'ここ', 'そこ', 'どこ', 'いつ', 'どう', 'おなじ', 'なん', 'なに', 'だれ',
  'どの', 'この', 'その', 'あの', 'きょうと', 'にほんご', 'えいご', 'かんじ',
]);

const SKIP_STEMS = new Set([
  'だれ', 'なに', 'どこ', 'いつ', 'どう', 'おな', 'ここ', 'そこ', 'あそ',
  'こ', 'そ', 'あ', 'ど', 'き', 'し', 'なん', 'い', 'ちょっ', 'ずっ', 'もっ',
  'やっ', 'きっ', 'あっ', 'とて', 'ひと', 'こと', 'もう', 'ほん', 'そう', 'あん',
  'こん', 'そん', 'どん', 'おと', 'しご', 'みん', 'すん', 'よん', 'のん', 'こん',
  'あそん', 'しん', 'およい', 'いそい', 'ぬい', 'さわい', 'えらん', 'とん', 'ふん',
]);

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface SplitParticleResult {
  stem: string;
  particle: string;
  punct: string;
}

function trySplitParticle(chunk: string): SplitParticleResult | null {
  const m = chunk.match(/^(.+?)([。、？]+)?$/);
  if (!m) return null;
  const body = m[1].trim();
  const punct = m[2] || '';
  if (body.length <= 2 || SKIP_WORDS.has(body)) return null;

  for (const p of CORE_PARTICLES) {
    if (!body.endsWith(p) || body.length <= p.length) continue;
    const stem = body.slice(0, body.length - p.length);
    if (stem.length < 2 || SKIP_STEMS.has(stem)) continue;

    // Avoid verb te-form endings like ～ないで / ～いで
    if (p === 'で' && (body.endsWith('ないで') || body.endsWith('いで'))) continue;
    // Avoid adverbial ～に on adjective/verb stems like きれいに / そうに
    if (p === 'に' && (body.endsWith('そうに') || body.endsWith('ように') || body.endsWith('ために'))) continue;
    // Avoid stem ending in っ
    if (stem.endsWith('っ')) continue;
    // Avoid splitting ひと (person) inside words like あのひと / ゆうめいなひと
    if ((p === 'と' || p === 'とは') && stem.endsWith('ひ')) continue;

    return { stem, particle: p, punct };
  }
  return null;
}

function pickParticleChoices(correct: string): string[] {
  const isCompound = correct.length > 1;
  const primaryPool = isCompound ? COMPOUND_PARTICLE_POOL : SIMPLE_PARTICLE_POOL;
  const fallbackPool = isCompound ? SIMPLE_PARTICLE_POOL : COMPOUND_PARTICLE_POOL;

  const choices = [correct];
  // Smart confusing pairs to make the question genuinely educational
  const confusableMap: Record<string, string[]> = {
    は: ['が', 'を', 'に'],
    が: ['は', 'を', 'に'],
    を: ['が', 'に', 'で'],
    に: ['で', 'を', 'から'],
    へ: ['で', 'を', 'から'],
    で: ['に', 'を', 'と'],
    と: ['や', 'に', 'で'],
    の: ['に', 'を', 'が'],
    も: ['は', 'が', 'と'],
    から: ['まで', 'より', 'で'],
    まで: ['から', 'より', 'に'],
    より: ['から', 'まで', 'の'],
    だけ: ['しか', 'も', 'を'],
    しか: ['だけ', 'も', 'は'],
  };

  // Never pair interchangeable directional particles に and へ in the same question
  const forbidden = new Set<string>();
  if (correct === 'に') forbidden.add('へ');
  if (correct === 'へ') forbidden.add('に');

  const preferred = confusableMap[correct] || [];
  preferred.forEach((p) => {
    if (choices.length < 4 && !choices.includes(p) && !forbidden.has(p)) choices.push(p);
  });

  for (const p of shuffle(primaryPool)) {
    if (choices.length >= 4) break;
    if (!choices.includes(p) && !forbidden.has(p)) choices.push(p);
  }
  for (const p of shuffle(fallbackPool)) {
    if (choices.length >= 4) break;
    if (!choices.includes(p) && !forbidden.has(p)) choices.push(p);
  }

  return shuffle(choices);
}

export function buildParticleQuestions(lessonId: string): ParticleQuestion[] {
  const sentences = SENTENCE_BANK[lessonId] || [];
  const questions: ParticleQuestion[] = [];

  sentences.forEach((s, sIdx) => {
    const [vi, grammarPoint, chunks, explanation] = s;
    // Collect all splittable particle positions in this sentence
    const candidates: { chunkIdx: number; split: SplitParticleResult }[] = [];
    chunks.forEach((ch, cIdx) => {
      const split = trySplitParticle(ch);
      if (split) candidates.push({ chunkIdx: cIdx, split });
    });

    if (candidates.length === 0) return;

    // Prefer non-は particle occasionally so learners practice を/に/で/へ/が/の too
    const nonWa = candidates.filter((c) => c.split.particle !== 'は');
    const chosenList = nonWa.length > 0 ? nonWa : candidates;
    const picked = chosenList[Math.floor(Math.random() * chosenList.length)];

    const beforeParts = chunks.slice(0, picked.chunkIdx);
    const afterParts = chunks.slice(picked.chunkIdx + 1);

    const beforeBlank = [...beforeParts, picked.split.stem].join(' ').replace(/\s+$/g, '');
    const afterBlank = [picked.split.punct, ...afterParts].filter(Boolean).join(' ');
    const fullSentence = chunks.join('');
    const beforeBlankRuby = [...beforeParts, picked.split.stem]
      .map((part) => annotateSentenceToRuby(part))
      .join(' ')
      .replace(/\s+$/g, '');
    const afterBlankRuby = [picked.split.punct, ...afterParts.map((part) => annotateSentenceToRuby(part))]
      .filter(Boolean)
      .join(' ');
    const fullSentenceRuby = chunks.map((part) => annotateSentenceToRuby(part)).join('');

    questions.push({
      key: `p::${lessonId}::${sIdx}::${picked.split.particle}`,
      lessonId,
      beforeBlank,
      afterBlank,
      beforeBlankRuby,
      afterBlankRuby,
      fullSentence,
      fullSentenceRuby,
      vi,
      grammarPoint,
      explanation,
      answer: picked.split.particle,
      choices: pickParticleChoices(picked.split.particle),
    });
  });

  return shuffle(questions);
}

export function buildGrammarQuestions(lessonId: string): GrammarQuestion[] {
  const lesson = DATA[lessonId];
  if (!lesson || lesson.grammar.length === 0) return [];

  const isN4 = Number(lessonId) >= 26;
  const start = isN4 ? 26 : 1;
  const end = isN4 ? 50 : 25;

  const levelEntries: { title: string; detail: string }[] = [];
  for (let n = start; n <= end; n++) {
    const l = DATA[String(n)];
    if (!l) continue;
    l.grammar.forEach((g) => {
      if (!levelEntries.some((e) => e.title === g[0])) {
        levelEntries.push({ title: g[0], detail: g[1] });
      }
    });
  }

  const lessonEntries = lesson.grammar.map((g) => ({ title: g[0], detail: g[1] }));

  const questions: GrammarQuestion[] = lesson.grammar.map((g, idx) => {
    const [title, detail] = g;
    const normDetail = detail.trim().toLowerCase();
    const choices = [title];

    // Prefer distractors from same lesson first, excluding identical meaning descriptions
    for (const item of shuffle(lessonEntries)) {
      if (choices.length >= 4) break;
      if (item.detail.trim().toLowerCase() === normDetail) continue;
      if (!choices.includes(item.title)) choices.push(item.title);
    }
    // Fill up to 4 with same-level grammar patterns (also excluding identical meanings)
    for (const item of shuffle(levelEntries)) {
      if (choices.length >= 4) break;
      if (item.detail.trim().toLowerCase() === normDetail) continue;
      if (!choices.includes(item.title)) choices.push(item.title);
    }

    return {
      key: `g::${lessonId}::${idx}`,
      lessonId,
      detail,
      answer: title,
      choices: shuffle(choices),
    };
  });

  return shuffle(questions);
}

export function buildParticleQuestionsForLessons(lessonIds: string[]): ParticleQuestion[] {
  const combined: ParticleQuestion[] = [];
  for (const id of lessonIds) {
    combined.push(...buildParticleQuestions(id));
  }
  return shuffle(combined);
}

export function buildGrammarQuestionsForLessons(lessonIds: string[]): GrammarQuestion[] {
  const combined: GrammarQuestion[] = [];
  for (const id of lessonIds) {
    combined.push(...buildGrammarQuestions(id));
  }
  return shuffle(combined);
}
