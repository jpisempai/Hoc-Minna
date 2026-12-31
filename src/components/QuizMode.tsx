import { useCallback, useEffect, useRef, useState } from 'react';
import { DATA } from '../data/minnaData';
import type {
  ActiveVocabItem,
  ConjugationWordType,
  QuizDirection,
  QuizInputMode,
  QuizLengthOption,
} from '../types';
import { speak } from '../utils/audio';
import {
  buildContextFormQuestionsForLessons,
  getContextFormCountsForLessons,
} from '../utils/contextFormQuiz';
import { buildVocabRubyMarkup, FuriganaText } from '../utils/furigana';
import {
  buildGrammarQuestionsForLessons,
  buildParticleQuestionsForLessons,
} from '../utils/grammarQuiz';
import {
  convertReadingInputToHira,
  isKanjiReadingMatch,
  isPureHiragana,
} from '../utils/hiragana';
import {
  makeSessionId,
  type NotebookKind,
  recordAttemptResult,
} from '../utils/srs';

interface QuizModeProps {
  lessonId: string;
  lessonIds: string[];
  isRangeMode: boolean;
  activeVocab: ActiveVocabItem[];
  resetKey: string;
  onNotebookChange?: () => void;
}

interface QuizChoice {
  value: string;
  label: string;
  ruby?: string;
}

interface UnifiedQuestion {
  key: string;
  dir: QuizDirection;
  lessonLabel?: string;
  prompt: string;
  promptRuby?: string;
  sub: string;
  // Shared sentence-blank fields (particle & Quiz ngữ pháp)
  beforeBlankRuby?: string;
  afterBlankRuby?: string;
  baseHintRuby?: string;
  wordTypeLabel?: string;
  clue?: string;
  // Shared metadata
  explanation?: string;
  grammarPoint?: string;
  speakText?: string;
  answer: string;
  choices: QuizChoice[];
  // Summary review display
  reviewTitle: string;
  reviewRuby?: string;
  reviewSub?: string;
  reviewMeaning: string;
  // Stable SRS / Error Notebook key
  srsKey?: string;
  srsKind?: NotebookKind;
  srsLessonId?: string;
}

const FURIGANA_STORAGE_KEY = 'minna_quiz_furigana';

const DIRECTIONS: { id: QuizDirection; label: string }[] = [
  { id: 'mixed', label: '🔀 Trộn từ + NP' },
  { id: 'jp-vi', label: 'Nhật → Việt' },
  { id: 'vi-jp', label: 'Việt → Nhật' },
  { id: 'kanji-hira', label: 'Kanji → Hira' },
  { id: 'hira-kanji', label: 'Hira → Kanji' },
  { id: 'particle', label: 'Điền trợ từ' },
  { id: 'conjugation', label: 'Quiz ngữ pháp' },
  { id: 'grammar', label: 'Ý nghĩa mẫu NP' },
];

const LENGTH_OPTIONS: { id: QuizLengthOption; label: string }[] = [
  { id: 10, label: '10 câu' },
  { id: 20, label: '20 câu' },
  { id: 30, label: '30 câu' },
  { id: 'all', label: 'Tất cả' },
];

const WORD_TYPES: { id: ConjugationWordType; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'verb', label: 'Động từ' },
  { id: 'adj', label: 'Tính từ' },
  { id: 'noun', label: 'Danh từ' },
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function loadFuriganaPreference(): boolean {
  try {
    const raw = localStorage.getItem(FURIGANA_STORAGE_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

function buildVocabQuestion(q: ActiveVocabItem, dir: QuizDirection): UnifiedQuestion {
  const [jp, kanji, vi] = q.v;
  const isJpVi = dir === 'jp-vi';
  const isViJp = dir === 'vi-jp';
  const isKanjiHira = dir === 'kanji-hira';

  const correctValue = isJpVi
    ? vi
    : isViJp
      ? kanji
        ? `${kanji} (${jp})`
        : jp
      : isKanjiHira
        ? jp
        : kanji || jp;

  const makeChoice = (r: [string, string, string, string]): QuizChoice => {
    const [rJp, rKanji, rVi] = r;
    if (isJpVi) {
      return { value: rVi, label: rVi };
    }
    if (isViJp) {
      const val = rKanji ? `${rKanji} (${rJp})` : rJp;
      const ruby = rKanji && rKanji !== rJp ? buildVocabRubyMarkup(rKanji, rJp) : rJp;
      return { value: val, label: rKanji || rJp, ruby };
    }
    if (isKanjiHira) {
      return { value: rJp, label: rJp };
    }
    // hira-kanji
    const val = rKanji || rJp;
    return { value: val, label: val };
  };

  const lessonPool = DATA[q.id]?.vocab || [];
  const distractorPool =
    isKanjiHira || dir === 'hira-kanji'
      ? lessonPool.filter((r) => r[1] && r[1] !== r[0])
      : lessonPool;
  const finalPool = distractorPool.length >= 4 ? distractorPool : lessonPool;

  const nextChoices: QuizChoice[] = [makeChoice(q.v)];
  const usedJp = new Set<string>([jp]);
  const usedVi = new Set<string>([vi]);
  const usedKanji = new Set<string>(kanji ? [kanji] : []);
  let guard = 0;
  while (nextChoices.length < 4 && guard < 160 && finalPool.length > 0) {
    guard++;
    const r = finalPool[Math.floor(Math.random() * finalPool.length)];
    // Never pick a distractor that shares the same reading, meaning, or kanji
    if (usedJp.has(r[0]) || usedVi.has(r[2]) || (r[1] && usedKanji.has(r[1]))) continue;
    const cand = makeChoice(r);
    if (!nextChoices.some((c) => c.value === cand.value)) {
      nextChoices.push(cand);
      usedJp.add(r[0]);
      usedVi.add(r[2]);
      if (r[1]) usedKanji.add(r[1]);
    }
  }

  let prompt = '';
  let promptRuby: string | undefined;
  let sub = '';
  if (isJpVi) {
    prompt = kanji || jp;
    promptRuby = kanji && kanji !== jp ? buildVocabRubyMarkup(kanji, jp) : jp;
    sub = '';
  } else if (isViJp) {
    prompt = vi;
    sub = '';
  } else if (isKanjiHira) {
    prompt = kanji || jp;
    sub = `Nghĩa: ${vi}`;
  } else {
    prompt = jp;
    sub = `Nghĩa: ${vi}`;
  }

  return {
    key: `${dir}::${q.key}`,
    dir,
    lessonLabel: `Bài ${q.id} (${DATA[q.id]?.level})`,
    prompt,
    promptRuby,
    sub,
    speakText: isViJp ? undefined : jp,
    answer: correctValue,
    choices: shuffle(nextChoices),
    reviewTitle: kanji || jp,
    reviewRuby: kanji && kanji !== jp ? buildVocabRubyMarkup(kanji, jp) : jp,
    reviewSub: kanji && kanji !== jp ? jp : undefined,
    reviewMeaning: vi,
    srsKey: `vocab::${q.id}::${jp}`,
    srsKind: 'vocab',
    srsLessonId: q.id,
  };
}

export function QuizMode({
  lessonId,
  lessonIds,
  isRangeMode,
  activeVocab,
  resetKey,
  onNotebookChange,
}: QuizModeProps) {
  const [quizDir, setQuizDir] = useState<QuizDirection>('jp-vi');
  const [inputMode, setInputMode] = useState<QuizInputMode>('choice');
  const [wordTypeFilter, setWordTypeFilter] = useState<ConjugationWordType>('all');
  const [questionLimit, setQuestionLimit] = useState<QuizLengthOption>(isRangeMode ? 20 : 'all');
  const [showFurigana, setShowFurigana] = useState<boolean>(loadFuriganaPreference);
  // Default OFF per user preference: learner reads the sentence first without spoilers
  const [showBaseHint, setShowBaseHint] = useState<boolean>(false);
  const [showViMeaning, setShowViMeaning] = useState<boolean>(false);
  const [peekHint, setPeekHint] = useState<boolean>(false);

  const [totalAvailable, setTotalAvailable] = useState(0);
  const [questions, setQuestions] = useState<UnifiedQuestion[]>([]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [wrong, setWrong] = useState<UnifiedQuestion[]>([]);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [typedInput, setTypedInput] = useState('');
  const [typeWarning, setTypeWarning] = useState('');
  const [finished, setFinished] = useState(false);

  const isComposingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const sessionIdRef = useRef<string>(makeSessionId('quiz'));

  const scrollQuizTopMobile = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      requestAnimationFrame(() => {
        cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(FURIGANA_STORAGE_KEY, String(showFurigana));
    } catch {
      // ignore storage errors
    }
  }, [showFurigana]);

  const contextCounts = getContextFormCountsForLessons(lessonIds);
  const showConjugationControls = quizDir === 'conjugation' || quizDir === 'mixed';
  const showMeaningToggle = showConjugationControls || quizDir === 'kanji-hira';
  const showTypingControls =
    quizDir === 'kanji-hira' ||
    quizDir === 'particle' ||
    quizDir === 'conjugation' ||
    quizDir === 'mixed';
  const showFuriganaControl =
    quizDir !== 'grammar' && quizDir !== 'kanji-hira' && quizDir !== 'hira-kanji';

  const initQuiz = useCallback(
    (
      dir: QuizDirection,
      nextWordType: ConjugationWordType = wordTypeFilter,
      nextLimit: QuizLengthOption = questionLimit,
      customQuestions: UnifiedQuestion[] | null = null
    ) => {
      let nextList: UnifiedQuestion[] = [];
      let availableCount = 0;

      const mapParticle = (p: ReturnType<typeof buildParticleQuestionsForLessons>[number]): UnifiedQuestion => ({
        key: p.key,
        dir: 'particle',
        lessonLabel: `Bài ${p.lessonId} (${DATA[p.lessonId]?.level})`,
        prompt: `${p.beforeBlank} [ ___ ] ${p.afterBlank}`,
        sub: p.vi,
        beforeBlankRuby: p.beforeBlankRuby,
        afterBlankRuby: p.afterBlankRuby,
        grammarPoint: p.grammarPoint,
        explanation: p.explanation,
        speakText: p.fullSentence,
        answer: p.answer,
        choices: p.choices.map((ch) => ({ value: ch, label: ch })),
        reviewTitle: p.fullSentence,
        reviewRuby: p.fullSentenceRuby,
        reviewMeaning: p.vi,
        srsKey: `particle::${p.lessonId}::${p.beforeBlank}___${p.afterBlank}`,
        srsKind: 'particle',
        srsLessonId: p.lessonId,
      });

      const mapContextForm = (
        c: ReturnType<typeof buildContextFormQuestionsForLessons>[number]
      ): UnifiedQuestion => ({
        key: c.key,
        dir: 'conjugation',
        lessonLabel: `Bài ${c.lessonId} (${DATA[c.lessonId]?.level})`,
        prompt: `${c.beforeBlank} [ ___ ] ${c.afterBlank}`,
        sub: c.vi,
        beforeBlankRuby: c.beforeBlankRuby,
        afterBlankRuby: c.afterBlankRuby,
        baseHintRuby: c.baseHintRuby,
        wordTypeLabel: c.wordTypeLabel,
        clue: c.clue,
        explanation: c.explanation,
        speakText: c.fullSentence,
        answer: c.answer,
        choices: c.choices.map((ch) => ({ value: ch, label: ch })),
        reviewTitle: c.fullSentence,
        reviewRuby: `${c.beforeBlankRuby}${c.answer}${c.afterBlankRuby}`,
        reviewSub: c.clue,
        reviewMeaning: c.vi,
        srsKey: `grammar_form::${c.lessonId}::${c.beforeBlank}___${c.afterBlank}`,
        srsKind: 'grammar_form',
        srsLessonId: c.lessonId,
      });

      const mapGrammar = (g: ReturnType<typeof buildGrammarQuestionsForLessons>[number]): UnifiedQuestion => ({
        key: g.key,
        dir: 'grammar',
        lessonLabel: `Bài ${g.lessonId} (${DATA[g.lessonId]?.level})`,
        prompt: g.detail,
        sub: `Chọn mẫu ngữ pháp phù hợp (Bài ${g.lessonId})`,
        answer: g.answer,
        choices: g.choices.map((ch) => ({ value: ch, label: ch })),
        reviewTitle: g.answer,
        reviewMeaning: g.detail,
        srsKey: `grammar::${g.lessonId}::${g.answer}`,
        srsKind: 'grammar',
        srsLessonId: g.lessonId,
      });

      const buildMixedVocab = (): UnifiedQuestion[] =>
        shuffle(activeVocab).map((item) => {
          const hasKanji = Boolean(item.v[1] && item.v[1] !== item.v[0]);
          const pool: QuizDirection[] = hasKanji
            ? ['jp-vi', 'vi-jp', 'kanji-hira', 'hira-kanji']
            : ['jp-vi', 'vi-jp'];
          const pickedDir = pool[Math.floor(Math.random() * pool.length)];
          return buildVocabQuestion(item, pickedDir);
        });

      if (customQuestions) {
        nextList = shuffle(customQuestions).map((q) => ({ ...q, choices: shuffle(q.choices) }));
        availableCount = nextList.length;
      } else if (dir === 'mixed') {
        const vocabPool = buildMixedVocab();
        const grammarPool = shuffle([
          ...buildParticleQuestionsForLessons(lessonIds).map(mapParticle),
          ...buildContextFormQuestionsForLessons(lessonIds, 'all').map(mapContextForm),
          ...buildGrammarQuestionsForLessons(lessonIds).map(mapGrammar),
        ]);
        availableCount = vocabPool.length + grammarPool.length;
        if (nextLimit === 'all') {
          nextList = shuffle([...vocabPool, ...grammarPool]);
        } else {
          // Balanced mix (~50% vocab, ~50% grammar/particles)
          const half = Math.ceil(nextLimit / 2);
          const takeGrammar = Math.min(grammarPool.length, half);
          const takeVocab = Math.min(vocabPool.length, nextLimit - takeGrammar);
          const remaining = nextLimit - takeGrammar - takeVocab;
          const finalVocab = vocabPool.slice(0, takeVocab);
          const finalGrammar = grammarPool.slice(
            0,
            takeGrammar + Math.min(remaining, Math.max(0, grammarPool.length - takeGrammar))
          );
          nextList = shuffle([...finalVocab, ...finalGrammar]);
        }
      } else if (dir === 'particle') {
        const full = buildParticleQuestionsForLessons(lessonIds).map(mapParticle);
        availableCount = full.length;
        nextList = nextLimit === 'all' ? full : full.slice(0, nextLimit);
      } else if (dir === 'conjugation') {
        const full = buildContextFormQuestionsForLessons(lessonIds, nextWordType).map(mapContextForm);
        availableCount = full.length;
        nextList = nextLimit === 'all' ? full : full.slice(0, nextLimit);
      } else if (dir === 'grammar') {
        const full = buildGrammarQuestionsForLessons(lessonIds).map(mapGrammar);
        availableCount = full.length;
        nextList = nextLimit === 'all' ? full : full.slice(0, nextLimit);
      } else {
        let source = activeVocab;
        if (dir === 'kanji-hira' || dir === 'hira-kanji') {
          const kanjiItems = source.filter((x) => x.v[1] && x.v[1] !== x.v[0]);
          if (kanjiItems.length > 0) source = kanjiItems;
        }
        const full = shuffle(source).map((item) => buildVocabQuestion(item, dir));
        availableCount = full.length;
        nextList = nextLimit === 'all' ? full : full.slice(0, nextLimit);
      }

      sessionIdRef.current = makeSessionId('quiz');
      setTotalAvailable(availableCount);
      setQuestions(nextList);
      setIdx(0);
      setScore(0);
      setCorrectCount(0);
      setAnsweredCount(0);
      setStreak(0);
      setBestStreak(0);
      setSelectedChoice(null);
      setTypedInput('');
      setTypeWarning('');
      setPeekHint(false);
      setFinished(false);
      if (!customQuestions) setWrong([]);
    },
    [activeVocab, lessonIds, wordTypeFilter, questionLimit]
  );

  useEffect(() => {
    if (quizDir === 'conjugation' && wordTypeFilter !== 'all' && contextCounts[wordTypeFilter] === 0) {
      setWordTypeFilter('all');
      return;
    }
    initQuiz(quizDir, wordTypeFilter, questionLimit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, quizDir, lessonId, wordTypeFilter, questionLimit]);

  // Auto-switch sensible default question count when entering/exiting range or mixed mode
  useEffect(() => {
    setQuestionLimit(isRangeMode || quizDir === 'mixed' ? 20 : 'all');
  }, [isRangeMode, quizDir]);

  const current = questions[idx];
  const currentDir: QuizDirection = current?.dir ?? quizDir;
  const supportsTyping =
    currentDir === 'kanji-hira' ||
    currentDir === 'particle' ||
    currentDir === 'conjugation';
  const activeInputMode: QuizInputMode = supportsTyping ? inputMode : 'choice';
  const isFuriganaLockedOff = currentDir === 'kanji-hira' || currentDir === 'hira-kanji';
  const effectiveFurigana = isFuriganaLockedOff ? false : showFurigana;
  const isLastQuestion = questions.length > 0 && idx === questions.length - 1;
  const answered = selectedChoice !== null;

  useEffect(() => {
    if (!finished && !answered && activeInputMode === 'type') {
      inputRef.current?.focus();
    }
  }, [idx, finished, answered, activeInputMode, currentDir]);

  const handleRetryWrong = () => {
    if (wrong.length === 0) return;
    const retryPool = [...wrong];
    setWrong([]);
    initQuiz(quizDir, wordTypeFilter, 'all', retryPool);
  };

  const evaluateAnswer = (val: string) => {
    if (answered || !current) return;
    setSelectedChoice(val);
    setTypeWarning('');
    setAnsweredCount((c) => c + 1);
    const isRight = val === current.answer;
    if (isRight) {
      setScore((s) => s + 10);
      setCorrectCount((c) => c + 1);
      setStreak((s) => {
        const next = s + 1;
        setBestStreak((b) => Math.max(b, next));
        return next;
      });
      if ((current.dir === 'particle' || current.dir === 'conjugation') && current.speakText) {
        speak(current.speakText);
      } else if (current.dir === 'kanji-hira' && current.answer) {
        speak(current.answer);
      }
    } else {
      setStreak(0);
      setWrong((prev) => (prev.some((w) => w.key === current.key) ? prev : [...prev, current]));
    }

    if (current.srsKey && current.srsKind && current.srsLessonId) {
      const updated = recordAttemptResult(
        {
          key: current.srsKey,
          kind: current.srsKind,
          lessonId: current.srsLessonId,
          prompt: current.reviewTitle,
          promptRuby: current.reviewRuby,
          answer: current.answer,
          meaning: current.reviewMeaning,
          clue: current.clue || current.grammarPoint,
          explanation: current.explanation,
          speakText: current.speakText,
          beforeBlankRuby: current.beforeBlankRuby,
          afterBlankRuby: current.afterBlankRuby,
          baseHintRuby: current.baseHintRuby,
          wrongAnswer: isRight ? undefined : val,
          sessionId: sessionIdRef.current,
        },
        isRight
      );
      if (updated) onNotebookChange?.();
    }
  };

  const handleTypedSubmit = () => {
    if (answered) {
      handleNext();
      return;
    }
    const cleaned = typedInput.trim();
    if (!cleaned) {
      setTypeWarning('⚠️ Bạn chưa nhập câu trả lời!');
      return;
    }
    if (currentDir === 'kanji-hira') {
      const converted = convertReadingInputToHira(cleaned);
      if (!converted) {
        setTypeWarning(
          '⚠️ Hãy nhập cách đọc bằng Hiragana hoặc Romaji (ví dụ: せんせい hoặc sensei), không dùng Kanji hay dấu tiếng Việt.'
        );
        return;
      }
      if (isKanjiReadingMatch(cleaned, current.answer)) {
        evaluateAnswer(current.answer);
      } else {
        evaluateAnswer(converted);
      }
      return;
    }
    if (!isPureHiragana(cleaned)) {
      setTypeWarning(
        currentDir === 'particle'
          ? '⚠️ Chỉ chấp nhận Hiragana (ví dụ: は, が, を, に, で, から...). Hãy chuyển bàn phím sang Hiragana rồi thử lại!'
          : '⚠️ Chỉ chấp nhận Hiragana (không dùng Romaji hoặc Kanji). Hãy chuyển bàn phím sang Hiragana rồi thử lại!'
      );
      return;
    }
    evaluateAnswer(cleaned);
  };

  const handleNext = useCallback(() => {
    if (questions.length === 0) return;
    if (idx >= questions.length - 1) {
      setFinished(true);
      return;
    }
    setSelectedChoice(null);
    setTypedInput('');
    setTypeWarning('');
    setPeekHint(false);
    setIdx((prev) => prev + 1);
  }, [idx, questions.length]);

  // Desktop keyboard shortcuts: 1-4 pick option, Enter / ArrowRight go to next question
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (finished || !current || isComposingRef.current) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (!answered && activeInputMode === 'choice') {
        const keyNum = Number(e.key);
        if (keyNum >= 1 && keyNum <= 4 && current.choices[keyNum - 1]) {
          e.preventDefault();
          evaluateAnswer(current.choices[keyNum - 1].value);
        }
      } else if (answered && (e.key === 'Enter' || e.key === 'ArrowRight')) {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const totalForAccuracy = answeredCount > 0 ? answeredCount : questions.length;
  const accuracy = totalForAccuracy > 0 ? Math.round((correctCount / totalForAccuracy) * 100) : 0;

  const isGrammarPattern = currentDir === 'grammar';
  const isParticle = currentDir === 'particle';
  const isGrammarQuiz = currentDir === 'conjugation';
  const isSentenceBlank = isParticle || isGrammarQuiz;
  const isJpChoices = currentDir !== 'jp-vi';

  const shouldShowBaseHint = answered || showBaseHint || peekHint;
  const shouldShowViMeaning = isParticle || answered || showViMeaning || peekHint;
  const canPeekHint = isGrammarQuiz && !answered && (!showBaseHint || !showViMeaning) && !peekHint;

  const quizTitleMap: Record<QuizDirection, string> = {
    mixed: 'Quiz Trộn từ + NP',
    'jp-vi': 'Quiz Nhật → Việt',
    'vi-jp': 'Quiz Việt → Nhật',
    'kanji-hira': 'Quiz Kanji → Hira',
    'hira-kanji': 'Quiz Hira → Kanji',
    particle: 'Quiz Điền trợ từ',
    conjugation: 'Quiz ngữ pháp',
    grammar: 'Quiz Ý nghĩa mẫu NP',
  };

  const isKanjiHiraTyping = activeInputMode === 'type' && currentDir === 'kanji-hira';
  const kanjiHiraPreview =
    isKanjiHiraTyping && !answered && typedInput.trim().length > 0 && !isPureHiragana(typedInput.trim())
      ? convertReadingInputToHira(typedInput.trim())
      : '';
  const showNonHiraganaHint =
    activeInputMode === 'type' &&
    !answered &&
    typedInput.trim().length > 0 &&
    !isPureHiragana(typedInput.trim()) &&
    !(isKanjiHiraTyping && kanjiHiraPreview.length > 0);

  return (
    <div
      ref={cardRef}
      className="max-w-2xl mx-auto scroll-mt-16 bg-white rounded-2xl border border-[#E7E2DA] shadow-sm p-3 sm:p-5 flex flex-col gap-3"
    >
      {/* Controls panel: bottom on mobile so question + choices + Next fit first screen; top on desktop */}
      <div className="order-2 md:order-1 flex flex-col gap-2 pt-3 md:pt-0 md:pb-3 border-t md:border-t-0 md:border-b border-[#E7E2DA]">
        <div className="md:hidden text-[10px] font-bold uppercase tracking-wider text-gray-400">
          Tùy chọn hiển thị &amp; Dạng Quiz
        </div>

        {/* Display toggles (Furigana / Từ gốc / Nghĩa / Chọn-Gõ / Số câu) */}
        <div className="order-1 md:order-2 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          {showFuriganaControl && (
            <button
              type="button"
              onClick={() => {
                setShowFurigana((v) => !v);
                scrollQuizTopMobile();
              }}
              className={`px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                showFurigana
                  ? 'bg-[#1E3A5F] border-[#1E3A5F] text-white'
                  : 'bg-[#FAF8F5] border-[#E7E2DA] text-gray-600 hover:bg-white'
              }`}
              title="Bật/tắt cách đọc Hiragana phía trên Kanji"
            >
              あ Furi: {showFurigana ? 'Bật' : 'Tắt'}
            </button>
          )}
          {showConjugationControls && (
            <button
              type="button"
              onClick={() => {
                setShowBaseHint((v) => !v);
                scrollQuizTopMobile();
              }}
              className={`px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                showBaseHint
                  ? 'bg-[#1E3A5F]/10 border-[#1E3A5F]/30 text-[#1E3A5F]'
                  : 'bg-white border-[#E7E2DA] text-gray-500 hover:border-gray-400'
              }`}
            >
              {showBaseHint ? '👁' : '🙈'} Từ gốc
            </button>
          )}
          {showMeaningToggle && (
            <button
              type="button"
              onClick={() => {
                setShowViMeaning((v) => !v);
                scrollQuizTopMobile();
              }}
              className={`px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                showViMeaning
                  ? 'bg-[#1E3A5F]/10 border-[#1E3A5F]/30 text-[#1E3A5F]'
                  : 'bg-white border-[#E7E2DA] text-gray-500 hover:border-gray-400'
              }`}
              title="Bật/tắt nghĩa tiếng Việt"
            >
              {showViMeaning ? '👁' : '🙈'} Nghĩa
            </button>
          )}

          {showTypingControls && (
            <div className="flex flex-wrap items-center gap-1 bg-[#FAF8F5] p-0.5 rounded-lg border border-[#E7E2DA]">
              <button
                type="button"
                onClick={() => {
                  setInputMode('choice');
                  setTypeWarning('');
                  scrollQuizTopMobile();
                }}
                className={
                  inputMode === 'choice'
                    ? 'px-2.5 py-1 rounded-md text-[11px] font-bold bg-[#1E3A5F] text-white transition cursor-pointer whitespace-nowrap'
                    : 'px-2.5 py-1 rounded-md text-[11px] font-bold text-gray-600 hover:bg-white transition cursor-pointer whitespace-nowrap'
                }
              >
                Chọn
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputMode('type');
                  setTypeWarning('');
                  scrollQuizTopMobile();
                }}
                className={
                  inputMode === 'type'
                    ? 'px-2.5 py-1 rounded-md text-[11px] font-bold bg-[#D9534F] text-white transition cursor-pointer whitespace-nowrap'
                    : 'px-2.5 py-1 rounded-md text-[11px] font-bold text-gray-600 hover:bg-white transition cursor-pointer whitespace-nowrap'
                }
              >
                {quizDir === 'kanji-hira' ? '⌨️ Tự gõ' : '⌨️ Gõ Hira'}
              </button>
            </div>
          )}

          {(totalAvailable > 10 || isRangeMode || quizDir === 'mixed') && (
            <div className="flex flex-wrap items-center gap-0.5 bg-[#FAF8F5] p-0.5 rounded-lg border border-[#E7E2DA]">
              {LENGTH_OPTIONS.map((opt) => (
                <button
                  key={String(opt.id)}
                  type="button"
                  onClick={() => {
                    setQuestionLimit(opt.id);
                    scrollQuizTopMobile();
                  }}
                  className={
                    questionLimit === opt.id
                      ? 'px-2 py-1 rounded-md text-[10px] font-bold bg-[#1E3A5F] text-white transition cursor-pointer whitespace-nowrap'
                      : 'px-2 py-1 rounded-md text-[10px] font-bold text-gray-600 hover:bg-white transition cursor-pointer whitespace-nowrap'
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Word type filters for Quiz ngữ pháp */}
        {quizDir === 'conjugation' && (
          <div className="order-2 md:order-3 flex flex-wrap items-center gap-1 bg-[#FAF8F5] p-0.5 rounded-lg border border-[#E7E2DA] w-fit">
            {WORD_TYPES.map((wt) => {
              const count = contextCounts[wt.id];
              const disabled = count === 0;
              return (
                <button
                  key={wt.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setWordTypeFilter(wt.id);
                    scrollQuizTopMobile();
                  }}
                  className={
                    wordTypeFilter === wt.id
                      ? 'px-2 py-1 rounded-md text-[11px] font-bold bg-[#1E3A5F] text-white transition cursor-pointer whitespace-nowrap'
                      : disabled
                        ? 'px-2 py-1 rounded-md text-[11px] font-bold text-gray-300 cursor-not-allowed whitespace-nowrap'
                        : 'px-2 py-1 rounded-md text-[11px] font-bold text-gray-600 hover:bg-white transition cursor-pointer whitespace-nowrap'
                  }
                >
                  {wt.label} ({count})
                </button>
              );
            })}
          </div>
        )}

        {/* Quiz type tabs: clean wrapped rows so zero buttons ever clip */}
        <div className="order-3 md:order-1 flex flex-wrap items-center gap-1 bg-[#FAF8F5] p-1 rounded-xl border border-[#E7E2DA]">
          {DIRECTIONS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setQuizDir(d.id);
                scrollQuizTopMobile();
              }}
              className={
                quizDir === d.id
                  ? 'px-2 py-1.5 sm:px-2.5 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap bg-[#1E3A5F] text-white transition cursor-pointer'
                  : 'px-2 py-1.5 sm:px-2.5 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap text-gray-600 hover:bg-white transition cursor-pointer'
              }
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Quiz / Summary area: first on mobile so learners answer and tap Next without scrolling */}
      <div className="order-1 md:order-2">

      {finished ? (
        <div className="py-4 text-center">
          <div className="text-4xl mb-2">
            {accuracy >= 80 ? '🎉' : accuracy >= 50 ? '👏' : '💪'}
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[#1E3A5F] mb-1">
            Tổng kết {quizTitleMap[quizDir]}
          </h2>
          <p className="text-sm text-gray-500 mb-5">
            Bạn đã trả lời {answeredCount} / {questions.length} câu hỏi
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E7E2DA]">
              <div className="text-xs font-bold text-gray-400">Điểm số</div>
              <div className="text-2xl font-black text-[#1E3A5F] mt-0.5">{score}</div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-xs font-bold text-emerald-600">Đúng</div>
              <div className="text-2xl font-black text-emerald-700 mt-0.5">
                {correctCount}/{totalForAccuracy}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
              <div className="text-xs font-bold text-blue-600">Tỉ lệ đúng</div>
              <div className="text-2xl font-black text-blue-700 mt-0.5">{accuracy}%</div>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-xs font-bold text-amber-600">Chuỗi cao nhất</div>
              <div className="text-2xl font-black text-amber-700 mt-0.5">🔥 {bestStreak}</div>
            </div>
          </div>

          {wrong.length > 0 && (
            <div className="text-left mb-6 rounded-xl bg-red-50/60 border border-red-200 p-4">
              <div className="text-xs font-bold text-[#D9534F] uppercase tracking-wider mb-2">
                Các câu cần ôn lại ({wrong.length})
              </div>
              <div className="max-h-52 overflow-y-auto divide-y divide-red-100">
                {wrong.map((w) => (
                  <div key={w.key} className="py-2.5 flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <span className="jp-font font-bold text-[#1E3A5F]">
                        {w.reviewRuby ? (
                          <FuriganaText text={w.reviewRuby} showFurigana={effectiveFurigana} />
                        ) : (
                          w.reviewTitle
                        )}
                      </span>
                      {w.reviewSub && (
                        <span className="text-xs text-gray-500 ml-1.5">({w.reviewSub})</span>
                      )}
                      <div className="text-xs text-gray-600 mt-0.5">
                        {w.dir === 'particle' || w.dir === 'conjugation'
                          ? `Đáp án đúng: "${w.answer}" • `
                          : ''}
                        {w.reviewMeaning}
                      </div>
                    </div>
                    {w.speakText && (
                      <button
                        type="button"
                        onClick={() => speak(w.speakText || '')}
                        className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-red-200 text-[#1E3A5F] text-xs font-bold cursor-pointer hover:bg-red-50"
                      >
                        🔊
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            {wrong.length > 0 && (
              <button
                type="button"
                onClick={handleRetryWrong}
                className="px-5 py-2.5 rounded-xl bg-[#D9534F] hover:bg-red-700 text-white text-sm font-bold transition cursor-pointer"
              >
                ↻ Ôn lại {wrong.length} câu sai
              </button>
            )}
            <button
              type="button"
              onClick={() => initQuiz(quizDir, wordTypeFilter)}
              className="px-5 py-2.5 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-bold transition cursor-pointer"
            >
              🔄 Làm lại từ đầu
            </button>
          </div>
        </div>
      ) : !current ? (
        <div className="py-10 text-center space-y-3">
          <div className="text-gray-500 text-sm">
            Chưa có câu hỏi phù hợp cho {isRangeMode ? 'phạm vi đang chọn' : `Bài ${lessonId}`}.
          </div>
          {quizDir === 'conjugation' && wordTypeFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setWordTypeFilter('all')}
              className="px-4 py-2 rounded-xl bg-[#1E3A5F] text-white text-xs font-bold cursor-pointer hover:bg-[#162C49]"
            >
              Xem tất cả câu ({contextCounts.all})
            </button>
          )}
        </div>
      ) : (
        <div>
          {/* Slim top status row: progress + lesson/type + score/streak/retry wrong */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-bold mb-1.5">
            <div className="flex flex-wrap items-center gap-1.5 text-gray-500">
              <span className="text-[#1E3A5F]">
                {idx + 1}/{questions.length}
              </span>
              {current.lessonLabel && (
                <>
                  <span className="text-gray-300">•</span>
                  <span className="text-[#1E3A5F]">{current.lessonLabel}</span>
                </>
              )}
              {quizDir === 'mixed' && (
                <span className="px-1.5 py-0.5 rounded bg-[#D9534F]/10 border border-[#D9534F]/20 text-[#D9534F] text-[10px]">
                  {currentDir === 'jp-vi'
                    ? 'Nhật→Việt'
                    : currentDir === 'vi-jp'
                      ? 'Việt→Nhật'
                      : currentDir === 'kanji-hira'
                        ? 'Kanji→Hira'
                        : currentDir === 'hira-kanji'
                          ? 'Hira→Kanji'
                          : currentDir === 'particle'
                            ? 'Trợ từ'
                            : currentDir === 'conjugation'
                              ? 'Ngữ pháp'
                              : 'Mẫu NP'}
                </span>
              )}
              {isGrammarQuiz && current.wordTypeLabel && (
                <span className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-[#1E3A5F] text-[10px]">
                  {current.wordTypeLabel}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <span className="px-1.5 py-0.5 rounded-md bg-[#FAF8F5] border border-[#E7E2DA] text-[#1E3A5F]">
                {score}đ
              </span>
              <span className="px-1.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700">
                🔥{streak}
              </span>
              {wrong.length > 0 && (
                <button
                  type="button"
                  onClick={handleRetryWrong}
                  className="px-1.5 py-0.5 rounded-md bg-[#D9534F]/10 text-[#D9534F] hover:bg-[#D9534F]/20 cursor-pointer"
                >
                  Sai ({wrong.length})
                </button>
              )}
            </div>
          </div>

          {/* Progress bar */}
          <div className="w-full h-1.5 bg-[#FAF8F5] rounded-full overflow-hidden mb-2.5 border border-[#E7E2DA]/60">
            <div
              className="h-full bg-[#1E3A5F] transition-all duration-300"
              style={{ width: `${((idx + (answered ? 1 : 0)) / questions.length) * 100}%` }}
            />
          </div>

          <div className="text-center mb-3 sm:mb-4">
            {isSentenceBlank ? (
              <div className="rounded-xl bg-[#FAF8F5] border border-[#E7E2DA] px-3 py-2.5 sm:px-5 sm:py-4">
                <div className="jp-font text-lg sm:text-2xl font-black text-[#1E3A5F] leading-loose flex flex-wrap items-center justify-center gap-x-1 gap-y-1.5">
                  <FuriganaText
                    text={current.beforeBlankRuby || ''}
                    showFurigana={effectiveFurigana}
                  />
                  <span
                    className={`inline-flex items-center justify-center min-w-[3.2rem] px-2.5 py-0.5 rounded-lg border-2 text-base sm:text-xl leading-normal ${
                      answered
                        ? selectedChoice === current.answer
                          ? 'bg-emerald-100 border-emerald-500 text-emerald-800'
                          : 'bg-red-100 border-[#D9534F] text-[#D9534F]'
                        : 'bg-white border-dashed border-[#1E3A5F] text-[#1E3A5F]/40'
                    }`}
                  >
                    {answered ? current.answer : '？'}
                  </span>
                  <FuriganaText
                    text={current.afterBlankRuby || ''}
                    showFurigana={effectiveFurigana}
                  />
                </div>

                {isGrammarQuiz && current.baseHintRuby && shouldShowBaseHint && (
                  <div className="mt-2 text-xs font-bold text-[#1E3A5F]">
                    Từ gốc:{' '}
                    <span className="jp-font px-2 py-0.5 rounded-md bg-white border border-[#E7E2DA] inline-block">
                      <FuriganaText
                        text={current.baseHintRuby}
                        showFurigana={effectiveFurigana}
                      />
                    </span>
                  </div>
                )}

                {shouldShowViMeaning && (
                  <div className="text-xs sm:text-sm font-semibold text-gray-700 mt-2">
                    {current.sub}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2 mt-2 empty:hidden">
                  {canPeekHint && (
                    <button
                      type="button"
                      onClick={() => setPeekHint(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#E7E2DA] text-[11px] font-bold text-gray-600 hover:border-[#1E3A5F] hover:text-[#1E3A5F] transition cursor-pointer"
                    >
                      💡 Gợi ý
                    </button>
                  )}
                  {current.speakText && (!isGrammarQuiz || answered) && (
                    <button
                      type="button"
                      onClick={() => speak(current.speakText || '')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#E7E2DA] text-[11px] font-bold text-[#1E3A5F] hover:bg-gray-50 cursor-pointer"
                    >
                      🔊 Nghe câu
                    </button>
                  )}
                </div>

                {answered && current.explanation && (
                  <div className="mt-2.5 pt-2.5 border-t border-[#E7E2DA] text-[11px] sm:text-xs text-gray-700 leading-relaxed">
                    {(current.grammarPoint || current.clue) && (
                      <span className="inline-block px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-bold mr-1.5">
                        {current.grammarPoint || `Dấu hiệu: ${current.clue}`}
                      </span>
                    )}
                    {current.explanation}
                  </div>
                )}
              </div>
            ) : isGrammarPattern ? (
              <div className="rounded-xl bg-[#FAF8F5] border border-[#E7E2DA] px-4 py-3.5 sm:p-5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                  Chọn mẫu ngữ pháp đúng với ý nghĩa sau:
                </div>
                <div className="text-lg sm:text-2xl font-extrabold text-[#1E3A5F] leading-snug">
                  {current.prompt}
                </div>
                <div className="text-[11px] text-gray-500 mt-1.5">{current.sub}</div>
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <div className="jp-font text-3xl sm:text-4xl font-black text-[#1E3A5F] mb-1 leading-relaxed">
                  {current.promptRuby ? (
                    <FuriganaText text={current.promptRuby} showFurigana={effectiveFurigana} />
                  ) : (
                    current.prompt
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 min-h-[24px]">
                  {current.sub && (currentDir !== 'kanji-hira' || shouldShowViMeaning) && (
                    <span className="jp-font text-xs sm:text-sm font-medium text-[#D9534F]">
                      {current.sub}
                    </span>
                  )}
                  {current.speakText && (currentDir !== 'kanji-hira' || answered) && (
                    <button
                      type="button"
                      onClick={() => speak(current.speakText || '')}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FAF8F5] border border-[#E7E2DA] text-[11px] font-bold text-[#1E3A5F] hover:bg-gray-100 cursor-pointer"
                    >
                      🔊 Nghe
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Input Area: Hiragana Typing or Multiple Choice */}
          {activeInputMode === 'type' ? (
            <div className="mb-3 max-w-md mx-auto">
              <label className="block text-[11px] font-bold text-gray-500 mb-1.5 text-center">
                {isParticle
                  ? 'Nhập trợ từ bằng Hiragana:'
                  : currentDir === 'kanji-hira'
                    ? 'Nhập cách đọc bằng Hiragana hoặc Romaji:'
                    : 'Nhập dạng đúng của từ bằng Hiragana:'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  lang={currentDir === 'kanji-hira' ? undefined : 'ja'}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={answered}
                  value={typedInput}
                  onChange={(e) => {
                    setTypedInput(e.target.value);
                    if (typeWarning) setTypeWarning('');
                  }}
                  onCompositionStart={() => {
                    isComposingRef.current = true;
                  }}
                  onCompositionEnd={() => {
                    isComposingRef.current = false;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isComposingRef.current) {
                      e.preventDefault();
                      handleTypedSubmit();
                    }
                  }}
                  placeholder={
                    isParticle
                      ? 'は, が, を, に...'
                      : currentDir === 'kanji-hira'
                        ? 'せんせい hoặc sensei...'
                        : 'たべました, いかない...'
                  }
                  className={`flex-1 jp-font text-center text-base sm:text-lg font-bold px-3 py-2.5 rounded-xl border-2 focus:outline-none transition ${
                    answered
                      ? selectedChoice === current.answer
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                        : 'border-[#D9534F] bg-red-50 text-[#D9534F]'
                      : showNonHiraganaHint
                        ? 'border-amber-400 bg-amber-50 text-amber-900'
                        : 'border-[#E7E2DA] bg-[#FAF8F5] focus:bg-white focus:border-[#1E3A5F] text-[#1E3A5F]'
                  }`}
                />
                {!answered && (
                  <button
                    type="button"
                    onClick={handleTypedSubmit}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition cursor-pointer shrink-0"
                  >
                    Kiểm tra
                  </button>
                )}
              </div>

              {kanjiHiraPreview && !answered && !typeWarning && (
                <div className="mt-2 px-3 py-1 rounded-xl bg-blue-50 border border-blue-200/80 text-[#1E3A5F] text-xs font-semibold text-center">
                  Hiểu là:{' '}
                  <span className="jp-font font-extrabold text-sm">{kanjiHiraPreview}</span>
                </div>
              )}

              {(typeWarning || showNonHiraganaHint) && !answered && (
                <div className="mt-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold text-center">
                  {typeWarning ||
                    (isKanjiHiraTyping
                      ? 'Nhập cách đọc bằng Hiragana hoặc Romaji hợp lệ trước khi bấm Kiểm tra.'
                      : 'Chỉ chấp nhận ký tự Hiragana — hãy chuyển bàn phím sang Hiragana trước khi bấm Kiểm tra.')}
                </div>
              )}
            </div>
          ) : (
            <div
              className={`grid gap-2 sm:gap-2.5 mb-3 ${
                isGrammarPattern
                  ? 'grid-cols-1'
                  : isParticle
                    ? 'grid-cols-4'
                    : 'grid-cols-1 sm:grid-cols-2'
              }`}
            >
              {current.choices.map((ch, cIdx) => {
                const isSelected = selectedChoice === ch.value;
                const isCorrect = ch.value === current.answer;
                const baseCls = isParticle
                  ? 'px-1.5 sm:px-2 py-2.5 sm:py-3 rounded-xl text-center text-base sm:text-xl font-bold flex items-center justify-center gap-1'
                  : 'px-3 sm:px-3.5 py-2.5 sm:py-3 rounded-xl text-left text-sm font-bold flex items-center gap-2';
                let cls = `${baseCls} border border-[#E7E2DA] bg-[#FAF8F5] hover:bg-white hover:border-[#1E3A5F] text-gray-800 transition cursor-pointer `;
                if (answered) {
                  if (isCorrect) {
                    cls = `${baseCls} border-2 border-emerald-500 bg-emerald-50 text-emerald-800 `;
                  } else if (isSelected) {
                    cls = `${baseCls} border-2 border-[#D9534F] bg-red-50 text-[#D9534F] `;
                  } else {
                    cls = `${baseCls} border border-[#E7E2DA] bg-[#FAF8F5] text-gray-400 `;
                  }
                }
                if (isJpChoices) cls += isParticle ? 'jp-font' : 'jp-font text-sm sm:text-base leading-relaxed';

                return (
                  <button
                    key={ch.value}
                    type="button"
                    disabled={answered}
                    onClick={() => evaluateAnswer(ch.value)}
                    className={cls}
                  >
                    {!isParticle && (
                      <span className="hidden md:inline-flex w-5 h-5 rounded-md bg-white border border-[#E7E2DA] text-[10px] font-bold text-gray-400 items-center justify-center shrink-0">
                        {cIdx + 1}
                      </span>
                    )}
                    <span className="min-w-0">
                      {ch.ruby ? (
                        <FuriganaText text={ch.ruby} showFurigana={effectiveFurigana} />
                      ) : (
                        ch.label
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Feedback (only occupies space when answered) */}
          {answered && (
            <div
              className={`text-center text-xs sm:text-sm font-bold mb-2.5 ${
                selectedChoice === current.answer ? 'text-emerald-600' : 'text-[#D9534F]'
              }`}
            >
              {selectedChoice === current.answer
                ? '🎉 Chính xác!'
                : `Chưa đúng. Đáp án đúng là: "${current.answer}"`}
            </div>
          )}

          {/* Action row right under choices/feedback so learners tap Next without scrolling */}
          <div className="pt-2 sm:pt-3 border-t border-[#E7E2DA] flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => initQuiz(quizDir, wordTypeFilter)}
                className="px-2.5 sm:px-3.5 py-2 rounded-xl border border-[#E7E2DA] text-xs font-bold text-gray-600 hover:bg-[#FAF8F5] cursor-pointer whitespace-nowrap"
                title="Làm lại"
              >
                <span className="sm:hidden">🔄</span>
                <span className="hidden sm:inline">🔄 Làm lại</span>
              </button>
              {answeredCount > 0 && !isLastQuestion && (
                <button
                  type="button"
                  onClick={() => setFinished(true)}
                  className="px-2.5 sm:px-3.5 py-2 rounded-xl border border-[#1E3A5F]/20 bg-[#1E3A5F]/5 text-xs font-bold text-[#1E3A5F] hover:bg-[#1E3A5F]/10 cursor-pointer whitespace-nowrap"
                >
                  📊 Tổng kết
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={handleNext}
              className={`px-4 sm:px-5 py-2 rounded-xl text-white text-xs sm:text-sm font-bold transition cursor-pointer whitespace-nowrap shadow-sm shrink-0 ${
                answered
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-[#1E3A5F] hover:bg-[#162C49]'
              }`}
            >
              {isLastQuestion ? 'Tổng kết →' : 'Câu tiếp →'}
            </button>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
