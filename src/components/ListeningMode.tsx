import { useCallback, useEffect, useRef, useState } from 'react';
import { DATA } from '../data/minnaData';
import type { ActiveVocabItem, ListeningAnswerMode, ListeningType, SentenceItem } from '../types';
import { chunksToSpeechText, speak, stopAllAudio } from '../utils/audio';
import { buildSentenceDistractors, buildWordDistractors } from '../utils/listeningDistractors';
import { getSentencesForLesson, getSentencesForLessons } from '../utils/scramble';
import { makeSessionId, type NotebookKind, recordAttemptResult } from '../utils/srs';
import { ShadowingPanel } from './ShadowingPanel';

interface ListeningModeProps {
  lessonId: string;
  lessonIds: string[];
  isRangeMode: boolean;
  activeVocab: ActiveVocabItem[];
  resetKey: string;
  initialType?: ListeningType;
  initialTypeTick?: number;
  onNotebookChange?: () => void;
}

interface ListeningQuestion {
  key: string;
  speakText: string;
  jpDisplay: string;
  kanaSub: string;
  viMeaning: string;
  grammarPoint?: string;
  explanation?: string;
  answer: string;
  choices: string[];
  lessonLabel: string;
  srsKey?: string;
  srsKind?: NotebookKind;
  srsLessonId?: string;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildWordQuestion(item: ActiveVocabItem, answerMode: ListeningAnswerMode): ListeningQuestion {
  const [jp, kanji, vi] = item.v;
  const correct = answerMode === 'vi' ? vi : kanji ? `${kanji} (${jp})` : jp;
  const choices = buildWordDistractors(item, answerMode);

  return {
    key: item.key,
    speakText: jp,
    jpDisplay: kanji || jp,
    kanaSub: kanji && kanji !== jp ? jp : '',
    viMeaning: vi,
    answer: correct,
    choices,
    lessonLabel: `Bài ${item.id} (${DATA[item.id]?.level})`,
    srsKey: `vocab::${item.id}::${jp}`,
    srsKind: 'vocab',
    srsLessonId: item.id,
  };
}

function buildSentenceQuestion(
  item: SentenceItem,
  lessonSentencePool: SentenceItem[],
  answerMode: ListeningAnswerMode
): ListeningQuestion {
  const fullJp = item.chunks.join('');
  const correct = answerMode === 'vi' ? item.vi : fullJp;
  const choices = buildSentenceDistractors(item, lessonSentencePool, answerMode);

  return {
    key: `${item.id}::${fullJp}`,
    speakText: chunksToSpeechText(item.chunks),
    jpDisplay: item.chunks.join(' '),
    kanaSub: '',
    viMeaning: item.vi,
    grammarPoint: item.gp,
    explanation: item.exp,
    answer: correct,
    choices,
    lessonLabel: `Bài ${item.id} (${DATA[item.id]?.level})`,
    srsKey: `sentence::${item.id}::${fullJp}`,
    srsKind: 'sentence',
    srsLessonId: item.id,
  };
}

export function ListeningMode({
  lessonId,
  lessonIds,
  isRangeMode,
  activeVocab,
  resetKey,
  initialType,
  initialTypeTick,
  onNotebookChange,
}: ListeningModeProps) {
  const [listenType, setListenType] = useState<ListeningType>(initialType || 'word');
  const [answerMode, setAnswerMode] = useState<ListeningAnswerMode>('vi');
  const [autoPlay, setAutoPlay] = useState(true);

  useEffect(() => {
    if (initialType) {
      setListenType(initialType);
    }
  }, [initialType, initialTypeTick]);

  const [questions, setQuestions] = useState<ListeningQuestion[]>([]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [wrongList, setWrongList] = useState<ListeningQuestion[]>([]);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [hasPlayedOnce, setHasPlayedOnce] = useState(false);
  const [finished, setFinished] = useState(false);

  const autoPlayRef = useRef(autoPlay);
  autoPlayRef.current = autoPlay;
  const sessionIdRef = useRef<string>(makeSessionId('listen'));

  const initSession = useCallback(
    (
      nextType: ListeningType,
      nextAnswerMode: ListeningAnswerMode,
      customQuestions: ListeningQuestion[] | null = null
    ) => {
      stopAllAudio();
      let nextList: ListeningQuestion[] = [];
      if (customQuestions) {
        nextList = shuffle(customQuestions);
      } else if (nextType === 'word') {
        const shuffled = shuffle(activeVocab);
        const capped = isRangeMode ? shuffled.slice(0, 25) : shuffled;
        nextList = capped.map((item) => buildWordQuestion(item, nextAnswerMode));
      } else {
        const sPool = isRangeMode
          ? getSentencesForLessons(lessonIds)
          : getSentencesForLesson(lessonId, 'lesson');
        const capped = isRangeMode ? sPool.slice(0, 25) : sPool;
        nextList = shuffle(capped).map((item) => buildSentenceQuestion(item, sPool, nextAnswerMode));
      }

      sessionIdRef.current = makeSessionId('listen');
      setQuestions(nextList);
      setIdx(0);
      setScore(0);
      setCorrectCount(0);
      setAnsweredCount(0);
      setStreak(0);
      setBestStreak(0);
      setSelectedChoice(null);
      setHasPlayedOnce(false);
      setFinished(false);
      if (!customQuestions) setWrongList([]);
    },
    [activeVocab, lessonId, lessonIds, isRangeMode]
  );

  useEffect(() => {
    if (listenType === 'shadowing') {
      stopAllAudio();
      return;
    }
    initSession(listenType, answerMode);
    return () => {
      stopAllAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, listenType, answerMode]);

  const current = questions[idx];
  const isLastQuestion = questions.length > 0 && idx === questions.length - 1;

  // Auto-play audio when moving to a new question
  useEffect(() => {
    if (listenType === 'shadowing' || finished || !current || !autoPlayRef.current) return;
    const t = window.setTimeout(() => {
      speak(current.speakText, 0.95);
      setHasPlayedOnce(true);
    }, 220);
    return () => window.clearTimeout(t);
  }, [current?.key, idx, listenType, answerMode, finished]);

  const handlePlayNormal = () => {
    if (!current) return;
    speak(current.speakText, 0.95);
    setHasPlayedOnce(true);
  };

  const handlePlaySlow = () => {
    if (!current) return;
    speak(current.speakText, 0.7);
    setHasPlayedOnce(true);
  };

  const handleSelect = (ch: string) => {
    if (!current || selectedChoice !== null) return;
    setSelectedChoice(ch);
    setAnsweredCount((c) => c + 1);
    const isRight = ch === current.answer;
    if (isRight) {
      setScore((s) => s + 10);
      setCorrectCount((c) => c + 1);
      setStreak((s) => {
        const next = s + 1;
        setBestStreak((b) => Math.max(b, next));
        return next;
      });
    } else {
      setStreak(0);
      setWrongList((prev) => (prev.some((w) => w.key === current.key) ? prev : [...prev, current]));
    }

    if (current.srsKey && current.srsKind && current.srsLessonId) {
      const updated = recordAttemptResult(
        {
          key: current.srsKey,
          kind: current.srsKind,
          lessonId: current.srsLessonId,
          prompt: current.jpDisplay,
          answer: current.kanaSub ? `${current.jpDisplay} (${current.kanaSub})` : current.jpDisplay,
          meaning: current.viMeaning,
          clue: current.grammarPoint,
          explanation: current.explanation,
          speakText: current.speakText,
          wrongAnswer: isRight ? undefined : ch,
          sessionId: sessionIdRef.current,
        },
        isRight
      );
      if (updated) onNotebookChange?.();
    }
  };

  const handleNext = () => {
    if (questions.length === 0) return;
    if (idx >= questions.length - 1) {
      stopAllAudio();
      setFinished(true);
      return;
    }
    setSelectedChoice(null);
    setHasPlayedOnce(false);
    setIdx((prev) => prev + 1);
  };

  const handleFinishEarly = () => {
    stopAllAudio();
    setFinished(true);
  };

  const handleRetryWrong = () => {
    if (wrongList.length === 0) return;
    const retry = wrongList.map((q) => ({ ...q, choices: shuffle(q.choices) }));
    setWrongList([]);
    initSession(listenType, answerMode, retry);
  };

  // Keyboard shortcut: R to replay audio (quiz sub-tabs only; Shadowing handles its own keys)
  useEffect(() => {
    if (listenType === 'shadowing') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key.toLowerCase() === 'r' && current && !finished) {
        speak(current.speakText, 0.95);
        setHasPlayedOnce(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, finished, listenType]);

  const answered = selectedChoice !== null;
  const totalForAccuracy = answeredCount > 0 ? answeredCount : questions.length;
  const accuracy = totalForAccuracy > 0 ? Math.round((correctCount / totalForAccuracy) * 100) : 0;

  return (
    <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-[#E7E2DA] shadow-sm p-3.5 sm:p-6 flex flex-col gap-3 sm:gap-4">
      {/* Controls panel: bottom on mobile so audio + choices + Next fit first screen; top on desktop */}
      <div className="order-2 md:order-1 flex flex-col gap-2 pt-3 md:pt-0 md:pb-3.5 border-t md:border-t-0 md:border-b border-[#E7E2DA]">
        <div className="md:hidden text-[10px] font-bold uppercase tracking-wider text-gray-400">
          Chế độ nghe &amp; Tùy chọn
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1 bg-[#FAF8F5] p-1 rounded-xl border border-[#E7E2DA]">
              <button
                type="button"
                onClick={() => setListenType('word')}
                className={
                  listenType === 'word'
                    ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-[#1E3A5F] text-white transition cursor-pointer whitespace-nowrap'
                    : 'px-3 py-1.5 rounded-lg text-xs font-bold text-gray-600 hover:bg-white transition cursor-pointer whitespace-nowrap'
                }
              >
                Nghe từ
              </button>
              <button
                type="button"
                onClick={() => setListenType('sentence')}
                className={
                  listenType === 'sentence'
                    ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-[#1E3A5F] text-white transition cursor-pointer whitespace-nowrap'
                    : 'px-3 py-1.5 rounded-lg text-xs font-bold text-gray-600 hover:bg-white transition cursor-pointer whitespace-nowrap'
                }
              >
                Nghe câu
              </button>
              <button
                type="button"
                onClick={() => setListenType('shadowing')}
                className={
                  listenType === 'shadowing'
                    ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-[#D9534F] text-white transition cursor-pointer whitespace-nowrap'
                    : 'px-3 py-1.5 rounded-lg text-xs font-bold text-gray-600 hover:bg-white transition cursor-pointer whitespace-nowrap'
                }
              >
                🗣️ Shadowing
              </button>
            </div>

            {listenType !== 'shadowing' && (
              <div className="flex flex-wrap items-center gap-1 bg-[#FAF8F5] p-1 rounded-xl border border-[#E7E2DA]">
                <button
                  type="button"
                  onClick={() => setAnswerMode('vi')}
                  className={
                    answerMode === 'vi'
                      ? 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#1E3A5F] text-white transition cursor-pointer whitespace-nowrap'
                      : 'px-2.5 py-1.5 rounded-lg text-xs font-bold text-gray-600 hover:bg-white transition cursor-pointer whitespace-nowrap'
                  }
                >
                  Chọn nghĩa Việt
                </button>
                <button
                  type="button"
                  onClick={() => setAnswerMode('jp')}
                  className={
                    answerMode === 'jp'
                      ? 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#1E3A5F] text-white transition cursor-pointer whitespace-nowrap'
                      : 'px-2.5 py-1.5 rounded-lg text-xs font-bold text-gray-600 hover:bg-white transition cursor-pointer whitespace-nowrap'
                  }
                >
                  Chọn chữ Nhật
                </button>
              </div>
            )}
          </div>

          {listenType !== 'shadowing' && (
            <div className="flex items-center gap-2 text-xs font-bold flex-wrap">
              <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#E7E2DA] text-[#1E3A5F]">
                Điểm: {score}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700">
                🔥 Chuỗi: {streak}
              </span>
              {!finished && wrongList.length > 0 && (
                <button
                  type="button"
                  onClick={handleRetryWrong}
                  className="px-2.5 py-1 rounded-lg bg-[#D9534F]/10 text-[#D9534F] hover:bg-[#D9534F]/20 cursor-pointer"
                >
                  Ôn câu sai ({wrongList.length})
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Listening / Shadowing / Summary area: first on mobile so learners answer and tap Next without scrolling */}
      <div className="order-1 md:order-2">
      {listenType === 'shadowing' ? (
        <ShadowingPanel
          lessonId={lessonId}
          lessonIds={lessonIds}
          isRangeMode={isRangeMode}
          resetKey={resetKey}
        />
      ) : finished ? (
        <div className="py-4 text-center">
          <div className="text-4xl mb-2">
            {accuracy >= 80 ? '🎉' : accuracy >= 50 ? '👏' : '💪'}
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[#1E3A5F] mb-1">
            Tổng kết luyện {listenType === 'word' ? 'nghe từ' : 'nghe câu'}
          </h2>
          <p className="text-sm text-gray-500 mb-5">
            Bạn đã trả lời {answeredCount} / {questions.length} câu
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

          {wrongList.length > 0 && (
            <div className="text-left mb-6 rounded-xl bg-red-50/60 border border-red-200 p-4">
              <div className="text-xs font-bold text-[#D9534F] uppercase tracking-wider mb-2">
                Các câu cần nghe lại ({wrongList.length})
              </div>
              <div className="max-h-52 overflow-y-auto divide-y divide-red-100">
                {wrongList.map((w) => (
                  <div key={w.key} className="py-2.5 flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="jp-font font-bold text-[#1E3A5F]">{w.jpDisplay}</div>
                      <div className="text-xs text-gray-600 mt-0.5">{w.viMeaning}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => speak(w.speakText, 0.85)}
                      className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-red-200 text-[#1E3A5F] text-xs font-bold cursor-pointer hover:bg-red-50"
                    >
                      🔊
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            {wrongList.length > 0 && (
              <button
                type="button"
                onClick={handleRetryWrong}
                className="px-5 py-2.5 rounded-xl bg-[#D9534F] hover:bg-red-700 text-white text-sm font-bold transition cursor-pointer"
              >
                ↻ Ôn lại {wrongList.length} câu sai
              </button>
            )}
            <button
              type="button"
              onClick={() => initSession(listenType, answerMode)}
              className="px-5 py-2.5 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-bold transition cursor-pointer"
            >
              🔄 Làm lại từ đầu
            </button>
          </div>
        </div>
      ) : !current ? (
        <div className="py-10 text-center text-gray-500 text-sm">
          {listenType === 'word'
            ? 'Không có từ vựng nào phù hợp để luyện nghe.'
            : 'Chưa có câu luyện nghe cho bài này.'}
        </div>
      ) : (
        <div>
          {/* Progress bar */}
          <div className="w-full h-1.5 bg-[#FAF8F5] rounded-full overflow-hidden mb-3 sm:mb-4 border border-[#E7E2DA]/60">
            <div
              className="h-full bg-[#1E3A5F] transition-all duration-300"
              style={{ width: `${((idx + (answered ? 1 : 0)) / questions.length) * 100}%` }}
            />
          </div>

          {/* Listening Prompt Card */}
          <div className="text-center mb-3.5 sm:mb-5">
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-bold text-gray-400 mb-2 sm:mb-3">
              <span>
                Câu {idx + 1} / {questions.length}
              </span>
              <span>•</span>
              <span className="text-[#1E3A5F]">{current.lessonLabel}</span>
              {current.grammarPoint && answered && (
                <>
                  <span>•</span>
                  <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800">
                    {current.grammarPoint}
                  </span>
                </>
              )}
            </div>

            <div className="rounded-2xl bg-[#FAF8F5] border border-[#E7E2DA] p-3.5 sm:p-5">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handlePlayNormal}
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white font-bold text-sm sm:text-base shadow-sm active:scale-95 transition cursor-pointer"
                >
                  <span>🔊</span>
                  <span>{hasPlayedOnce ? 'Nghe lại' : 'Phát âm thanh'}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePlaySlow}
                  className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-xl bg-white border border-[#E7E2DA] hover:border-[#1E3A5F] text-[#1E3A5F] font-bold text-xs sm:text-sm transition active:scale-95 cursor-pointer"
                >
                  <span>🐢</span>
                  <span>Nghe chậm</span>
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-center gap-3 text-xs text-gray-500">
                <button
                  type="button"
                  onClick={() => setAutoPlay((v) => !v)}
                  className="inline-flex items-center gap-1.5 font-semibold text-gray-600 hover:text-[#1E3A5F] cursor-pointer"
                >
                  <span
                    className={`w-3.5 h-3.5 rounded border inline-flex items-center justify-center text-[10px] ${
                      autoPlay
                        ? 'bg-[#1E3A5F] border-[#1E3A5F] text-white'
                        : 'bg-white border-gray-300'
                    }`}
                  >
                    {autoPlay ? '✓' : ''}
                  </span>
                  <span>Tự động phát khi sang câu mới</span>
                </button>
                <span className="hidden sm:inline text-gray-300">|</span>
                <span className="hidden sm:inline text-gray-400">Phím R: nghe lại</span>
              </div>

              {answered ? (
                <div className="mt-3 pt-3 border-t border-[#E7E2DA]">
                  <div className="jp-font text-lg sm:text-2xl font-black text-[#1E3A5F] leading-snug">
                    {current.jpDisplay}
                  </div>
                  {current.kanaSub && (
                    <div className="jp-font text-sm font-semibold text-[#D9534F] mt-0.5">
                      {current.kanaSub}
                    </div>
                  )}
                  <div className="text-sm font-semibold text-gray-700 mt-1">
                    {current.viMeaning}
                  </div>
                  {current.explanation && (
                    <div className="text-xs text-gray-500 mt-0.5">{current.explanation}</div>
                  )}
                </div>
              ) : (
                <p className="mt-2.5 text-xs font-medium text-gray-400">
                  {listenType === 'word'
                    ? 'Hãy nghe từ tiếng Nhật và chọn đáp án đúng bên dưới'
                    : 'Hãy nghe cả câu tiếng Nhật và chọn đáp án đúng bên dưới'}
                </p>
              )}
            </div>
          </div>

          {/* Options */}
          <div
            className={`grid gap-2 sm:gap-2.5 mb-2.5 sm:mb-4 ${
              listenType === 'sentence' ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
            }`}
          >
            {current.choices.map((ch) => {
              const isSelected = selectedChoice === ch;
              const isCorrect = ch === current.answer;
              let cls =
                'px-3.5 sm:px-4 py-2.5 sm:py-3.5 rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] hover:bg-white hover:border-[#1E3A5F] text-left font-bold text-sm text-gray-800 transition cursor-pointer ';
              if (answered) {
                if (isCorrect) {
                  cls =
                    'px-3.5 sm:px-4 py-2.5 sm:py-3.5 rounded-xl border-2 border-emerald-500 bg-emerald-50 text-emerald-800 text-left font-bold text-sm ';
                } else if (isSelected) {
                  cls =
                    'px-3.5 sm:px-4 py-2.5 sm:py-3.5 rounded-xl border-2 border-[#D9534F] bg-red-50 text-[#D9534F] text-left font-bold text-sm ';
                } else {
                  cls =
                    'px-3.5 sm:px-4 py-2.5 sm:py-3.5 rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] text-left font-bold text-sm text-gray-400 ';
                }
              }
              if (answerMode === 'jp') cls += 'jp-font text-[15px] sm:text-base';

              return (
                <button
                  key={ch}
                  type="button"
                  disabled={answered}
                  onClick={() => handleSelect(ch)}
                  className={cls}
                >
                  {ch}
                </button>
              );
            })}
          </div>

          {/* Feedback */}
          <div
            className={`min-h-[1.5rem] text-center text-sm font-bold mb-2.5 sm:mb-3 ${
              !answered
                ? ''
                : selectedChoice === current.answer
                  ? 'text-emerald-600'
                  : 'text-[#D9534F]'
            }`}
          >
            {!answered
              ? ''
              : selectedChoice === current.answer
                ? '🎉 Chính xác!'
                : `Chưa đúng. Đáp án: "${current.answer}"`}
          </div>

          {/* Footer buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 sm:pt-3 border-t border-[#E7E2DA]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => initSession(listenType, answerMode)}
                className="px-3 py-2 rounded-xl border border-[#E7E2DA] text-xs font-bold text-gray-600 hover:bg-[#FAF8F5] cursor-pointer"
              >
                🔄 Làm lại
              </button>
              {answeredCount > 0 && !isLastQuestion && (
                <button
                  type="button"
                  onClick={handleFinishEarly}
                  className="px-3 py-2 rounded-xl border border-[#1E3A5F]/20 bg-[#1E3A5F]/5 text-xs font-bold text-[#1E3A5F] hover:bg-[#1E3A5F]/10 cursor-pointer"
                >
                  📊 Kết thúc
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2.5 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-bold transition cursor-pointer"
            >
              {isLastQuestion ? 'Xem tổng kết →' : 'Câu tiếp theo →'}
            </button>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
