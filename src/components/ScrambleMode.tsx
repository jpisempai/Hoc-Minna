import { useCallback, useEffect, useRef, useState } from 'react';
import { DATA } from '../data/minnaData';
import type { ScrambleDifficulty, ScrambleScope, SentenceItem } from '../types';
import { chunksToSpeechText, speak } from '../utils/audio';
import { buildScrambleChunks, getSentencesForLesson, getSentencesForLessons } from '../utils/scramble';
import { makeSessionId, recordAttemptResult } from '../utils/srs';

interface ScrambleModeProps {
  lessonId: string;
  lessonIds: string[];
  isRangeMode: boolean;
  onNotebookChange?: () => void;
}

interface ShuffleTile {
  id: number;
  text: string;
  used: boolean;
  isDistractor: boolean;
}

type FeedbackState =
  | { kind: 'none' }
  | { kind: 'warn'; text: string }
  | { kind: 'ok'; text: string }
  | { kind: 'err'; text: string };

const DIFFICULTIES: { id: ScrambleDifficulty; label: string; desc: string }[] = [
  { id: 'easy', label: 'Dễ', desc: 'Giữ nguyên cụm từ tự nhiên' },
  { id: 'medium', label: 'Vừa', desc: 'Tách riêng trợ từ để tự ghép' },
  { id: 'hard', label: 'Khó', desc: 'Tách nhỏ & thêm 3 từ gây nhiễu' },
];

export function ScrambleMode({
  lessonId,
  lessonIds,
  isRangeMode,
  onNotebookChange,
}: ScrambleModeProps) {
  const [scope, setScope] = useState<ScrambleScope>('lesson');
  const [difficulty, setDifficulty] = useState<ScrambleDifficulty>('medium');
  const [showMeaning, setShowMeaning] = useState(true);

  const [pool, setPool] = useState<SentenceItem[]>([]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [solvedKeys, setSolvedKeys] = useState<Set<string>>(() => new Set());
  const [wrongItems, setWrongItems] = useState<SentenceItem[]>([]);
  const [targetTokens, setTargetTokens] = useState<string[]>([]);
  const [shuffled, setShuffled] = useState<ShuffleTile[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [displayVi, setDisplayVi] = useState('');
  const [feedback, setFeedback] = useState<FeedbackState>({ kind: 'none' });
  const [shaking, setShaking] = useState(false);
  const [finished, setFinished] = useState(false);
  const sessionIdRef = useRef<string>(makeSessionId('scramble'));

  const loadItem = useCallback(
    (items: SentenceItem[], itemIdx: number, diff: ScrambleDifficulty) => {
      setFeedback({ kind: 'none' });
      setShaking(false);
      if (items.length === 0) {
        setTargetTokens([]);
        setShuffled([]);
        setPicked([]);
        setDisplayVi('');
        return;
      }
      const safeIdx = itemIdx >= items.length ? 0 : itemIdx;
      const item = items[safeIdx];
      const built = buildScrambleChunks(item, diff, items);
      setDisplayVi(built.vi);
      setTargetTokens([...built.targetChunks]);
      setShuffled(
        built.bankChunks.map((c, i) => ({
          id: i,
          text: c.text,
          used: false,
          isDistractor: c.isDistractor,
        }))
      );
      setPicked([]);
    },
    []
  );

  const restartSession = useCallback(
    (customPool: SentenceItem[] | null = null) => {
      const rawPool =
        customPool ||
        (isRangeMode
          ? getSentencesForLessons(lessonIds).slice(0, 25)
          : getSentencesForLesson(lessonId, scope));
      sessionIdRef.current = makeSessionId('scramble');
      setPool(rawPool);
      setIdx(0);
      setScore(0);
      setSolvedKeys(new Set());
      setWrongItems([]);
      setFinished(false);
      loadItem(rawPool, 0, difficulty);
    },
    [lessonId, lessonIds, isRangeMode, scope, difficulty, loadItem]
  );

  useEffect(() => {
    restartSession();
  }, [restartSession]);

  const currentItem = pool[idx];
  const currentKey = currentItem ? `${currentItem.id}::${currentItem.chunks.join('')}` : '';
  const isLastQuestion = pool.length > 0 && idx === pool.length - 1;

  const handlePick = (tileId: number) => {
    setShuffled((prev) => prev.map((t) => (t.id === tileId ? { ...t, used: true } : t)));
    setPicked((prev) => [...prev, tileId]);
    setFeedback({ kind: 'none' });
  };

  const handleUnpick = (tileId: number) => {
    setShuffled((prev) => prev.map((t) => (t.id === tileId ? { ...t, used: false } : t)));
    setPicked((prev) => prev.filter((id) => id !== tileId));
    setFeedback({ kind: 'none' });
  };

  const handleReset = () => {
    setShuffled((prev) => prev.map((t) => ({ ...t, used: false })));
    setPicked([]);
    setFeedback({ kind: 'none' });
    setShaking(false);
  };

  const handleHint = () => {
    if (targetTokens.length === 0) return;
    const nextPos = picked.length;
    if (nextPos >= targetTokens.length) return;
    const expectedText = targetTokens[nextPos];
    const found =
      shuffled.find((t) => !t.used && !t.isDistractor && t.text === expectedText) ||
      shuffled.find((t) => !t.used && t.text === expectedText);
    if (found) {
      handlePick(found.id);
    } else {
      const first =
        shuffled.find((t) => !t.isDistractor && t.text === targetTokens[0]) ||
        shuffled.find((t) => t.text === targetTokens[0]);
      if (first) {
        setShuffled((prev) => prev.map((t) => ({ ...t, used: t.id === first.id })));
        setPicked([first.id]);
        setFeedback({ kind: 'none' });
      }
    }
  };

  const handleCheck = () => {
    if (targetTokens.length === 0 || !currentItem) return;
    if (picked.length < targetTokens.length) {
      setFeedback({
        kind: 'warn',
        text: `⚠️ Bạn chưa ghép đủ các cụm từ trong câu (${picked.length}/${targetTokens.length})!`,
      });
      return;
    }
    if (picked.length > targetTokens.length) {
      setFeedback({
        kind: 'warn',
        text: `⚠️ Bạn đã chọn dư từ gây nhiễu! Câu này chỉ cần ${targetTokens.length} cụm (bạn đang chọn ${picked.length}).`,
      });
      return;
    }

    const userChunks = picked.map((id) => shuffled.find((t) => t.id === id)?.text || '');
    const userStr = userChunks.join('');
    const targetStr = targetTokens.join('');

    const isRight = userStr === targetStr;
    if (isRight) {
      setFeedback({ kind: 'ok', text: `🎉 Chính xác! ${targetTokens.join(' ')}` });
      if (!solvedKeys.has(currentKey)) {
        setSolvedKeys((prev) => new Set(prev).add(currentKey));
        setScore((s) => s + 1);
      }
      speak(chunksToSpeechText(targetTokens));
    } else {
      const wrongPos = userChunks.findIndex((t, i) => t !== targetTokens[i]);
      setShaking(true);
      window.setTimeout(() => setShaking(false), 300);
      setWrongItems((prev) =>
        prev.some((w) => `${w.id}::${w.chunks.join('')}` === currentKey) ? prev : [...prev, currentItem]
      );
      setFeedback({
        kind: 'err',
        text: `Chưa đúng ở vị trí số ${wrongPos + 1}. Gợi ý cụm đúng ở vị trí đó: "${targetTokens[wrongPos]}"`,
      });
    }

    const updated = recordAttemptResult(
      {
        key: `sentence::${currentItem.id}::${currentItem.chunks.join('')}`,
        kind: 'sentence',
        lessonId: currentItem.id,
        prompt: currentItem.vi,
        answer: currentItem.chunks.join(' '),
        meaning: currentItem.vi,
        clue: currentItem.gp,
        explanation: currentItem.exp,
        speakText: chunksToSpeechText(currentItem.chunks),
        wrongAnswer: isRight ? undefined : userChunks.join(' '),
        sessionId: sessionIdRef.current,
      },
      isRight
    );
    if (updated) onNotebookChange?.();
  };

  const handleNext = () => {
    if (pool.length === 0) return;
    if (idx >= pool.length - 1) {
      setFinished(true);
      return;
    }
    const nextIdx = idx + 1;
    setIdx(nextIdx);
    loadItem(pool, nextIdx, difficulty);
  };

  const handleRetryWrong = () => {
    if (wrongItems.length === 0) return;
    restartSession([...wrongItems]);
  };

  const activeDiffInfo = DIFFICULTIES.find((d) => d.id === difficulty);
  const isSolved = feedback.kind === 'ok';
  const showGrammarHints = difficulty !== 'hard' || isSolved;
  const accuracy = pool.length > 0 ? Math.round((score / pool.length) * 100) : 0;

  let ansZoneCls =
    'min-h-[82px] p-3.5 rounded-2xl border-2 border-dashed flex flex-wrap items-center justify-center gap-2 transition ';
  if (feedback.kind === 'ok') {
    ansZoneCls += 'border-emerald-400 bg-emerald-50';
  } else if (feedback.kind === 'err') {
    ansZoneCls += `border-[#D9534F] bg-red-50 ${shaking ? 'animate-shake' : ''}`;
  } else {
    ansZoneCls += 'bg-[#FAF8F5] border-[#D6CFC2]';
  }

  return (
    <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-[#E7E2DA] shadow-sm p-5 sm:p-7">
      {/* Controls header */}
      <div className="space-y-3 pb-4 mb-5 border-b border-[#E7E2DA]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-[#1E3A5F] text-white text-xs font-bold">
              {currentItem
                ? `Ghép câu • Bài ${currentItem.id} (${DATA[currentItem.id]?.level})`
                : `Ghép câu • Bài ${lessonId}`}
            </span>
            {currentItem && showGrammarHints && !finished && (
              <span className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                {currentItem.gp}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#E7E2DA] text-[#1E3A5F]">
              Câu: {pool.length > 0 ? Math.min(idx + 1, pool.length) : 0} / {pool.length}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700">
              Đúng: {score}
            </span>
          </div>
        </div>

        {/* Scope + Difficulty + Toggle Meaning */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-[#FAF8F5] p-1 rounded-xl border border-[#E7E2DA]">
              {DIFFICULTIES.map((d) => {
                const isActive = difficulty === d.id;
                const activeColor =
                  d.id === 'easy'
                    ? 'bg-emerald-600 text-white'
                    : d.id === 'medium'
                      ? 'bg-[#1E3A5F] text-white'
                      : 'bg-[#D9534F] text-white';
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDifficulty(d.id)}
                    title={d.desc}
                    className={
                      isActive
                        ? `px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${activeColor}`
                        : 'px-2.5 py-1 rounded-lg text-[11px] font-bold text-gray-600 hover:bg-white transition cursor-pointer'
                    }
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>

            {isRangeMode ? (
              <span className="px-2.5 py-1 rounded-xl bg-[#D9534F]/10 border border-[#D9534F]/25 text-[#D9534F] text-[11px] font-bold">
                🔀 Trộn {lessonIds.length} bài
              </span>
            ) : (
              <div className="flex items-center gap-1 bg-[#FAF8F5] p-1 rounded-xl border border-[#E7E2DA]">
                <button
                  type="button"
                  onClick={() => setScope('lesson')}
                  className={
                    scope === 'lesson'
                      ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#1E3A5F] text-white transition cursor-pointer'
                      : 'px-2.5 py-1 rounded-lg text-[11px] font-bold text-gray-600 hover:bg-white transition cursor-pointer'
                  }
                >
                  Chỉ bài này
                </button>
                <button
                  type="button"
                  onClick={() => setScope('cumulative')}
                  className={
                    scope === 'cumulative'
                      ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#1E3A5F] text-white transition cursor-pointer'
                      : 'px-2.5 py-1 rounded-lg text-[11px] font-bold text-gray-600 hover:bg-white transition cursor-pointer'
                  }
                >
                  Ôn lũy kế
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowMeaning((v) => !v)}
            className={
              showMeaning
                ? 'px-3 py-1.5 rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] hover:bg-white text-[#1E3A5F] text-[11px] font-bold transition cursor-pointer'
                : 'px-3 py-1.5 rounded-xl border border-[#1E3A5F] bg-[#1E3A5F] text-white text-[11px] font-bold transition cursor-pointer'
            }
          >
            {showMeaning ? '🙈 Ẩn nghĩa Việt' : '👁 Hiện nghĩa Việt'}
          </button>
        </div>

        {activeDiffInfo && !finished && (
          <div className="text-[11px] text-gray-500 font-medium">
            Chế độ <span className="font-bold text-[#1E3A5F]">{activeDiffInfo.label}</span>: {activeDiffInfo.desc}
            {difficulty === 'hard' && ` • Cần chọn đúng ${targetTokens.length} / ${shuffled.length} cụm`}
          </div>
        )}
      </div>

      {finished ? (
        <div className="py-4 text-center">
          <div className="text-4xl mb-2">
            {accuracy >= 80 ? '🎉' : accuracy >= 50 ? '👏' : '💪'}
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[#1E3A5F] mb-1">
            Tổng kết phần Ghép Câu
          </h2>
          <p className="text-sm text-gray-500 mb-5">
            Bạn đã hoàn thành bộ câu ở chế độ <span className="font-bold">{activeDiffInfo?.label}</span>
          </p>

          <div className="grid grid-cols-3 gap-3 mb-6 max-w-md mx-auto">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-xs font-bold text-emerald-600">Ghép đúng</div>
              <div className="text-2xl font-black text-emerald-700 mt-0.5">
                {score}/{pool.length}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
              <div className="text-xs font-bold text-blue-600">Tỉ lệ hoàn thành</div>
              <div className="text-2xl font-black text-blue-700 mt-0.5">{accuracy}%</div>
            </div>
            <div className="p-3 rounded-xl bg-red-50 border border-red-200">
              <div className="text-xs font-bold text-[#D9534F]">Câu từng sai</div>
              <div className="text-2xl font-black text-[#D9534F] mt-0.5">{wrongItems.length}</div>
            </div>
          </div>

          {wrongItems.length > 0 && (
            <div className="text-left mb-6 rounded-xl bg-red-50/60 border border-red-200 p-4">
              <div className="text-xs font-bold text-[#D9534F] uppercase tracking-wider mb-2">
                Các câu cần luyện lại ({wrongItems.length})
              </div>
              <div className="max-h-52 overflow-y-auto divide-y divide-red-100">
                {wrongItems.map((w) => (
                  <div
                    key={`${w.id}::${w.chunks.join('')}`}
                    className="py-2.5 flex items-start justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="jp-font font-bold text-[#1E3A5F]">{w.chunks.join(' ')}</div>
                      <div className="text-xs text-gray-600 mt-0.5">{w.vi}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => speak(chunksToSpeechText(w.chunks), 0.85)}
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
            {wrongItems.length > 0 && (
              <button
                type="button"
                onClick={handleRetryWrong}
                className="px-5 py-2.5 rounded-xl bg-[#D9534F] hover:bg-red-700 text-white text-sm font-bold transition cursor-pointer"
              >
                ↻ Luyện lại {wrongItems.length} câu từng sai
              </button>
            )}
            <button
              type="button"
              onClick={() => restartSession()}
              className="px-5 py-2.5 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-bold transition cursor-pointer"
            >
              🔄 Làm lại từ đầu
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Progress bar */}
          {pool.length > 0 && (
            <div className="w-full h-1.5 bg-[#FAF8F5] rounded-full overflow-hidden mb-5 border border-[#E7E2DA]/60">
              <div
                className="h-full bg-[#1E3A5F] transition-all duration-300"
                style={{ width: `${((idx + (isSolved ? 1 : 0)) / pool.length) * 100}%` }}
              />
            </div>
          )}

          {/* Prompt area */}
          <div className="text-center mb-6">
            <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">
              {showMeaning || isSolved
                ? 'Hãy ghép các cụm từ sau thành câu tiếng Nhật đúng:'
                : 'Hãy nghe câu và ghép các cụm từ theo đúng thứ tự:'}
            </div>

            {currentItem ? (
              showMeaning || isSolved ? (
                <>
                  <div className="text-xl sm:text-2xl font-extrabold text-gray-900 leading-snug mb-2">
                    {displayVi}
                  </div>
                  <div className="text-xs text-gray-500 min-h-[1rem]">
                    {showGrammarHints && currentItem.exp ? `Gợi ý ngữ pháp: ${currentItem.exp}` : ''}
                  </div>
                </>
              ) : (
                <div className="my-2 px-4 py-3 rounded-xl bg-[#FAF8F5] border border-dashed border-[#D6CFC2] text-sm font-semibold text-gray-500">
                  Nghĩa tiếng Việt đang ẩn — bấm nút nghe bên dưới hoặc bấm &quot;Hiện nghĩa Việt&quot;
                </div>
              )
            ) : (
              <div className="text-xl sm:text-2xl font-extrabold text-gray-900 leading-snug mb-2">
                Chưa có câu ghép cho bài này
              </div>
            )}

            {currentItem && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => speak(chunksToSpeechText(targetTokens), 0.95)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1E3A5F]/5 hover:bg-[#1E3A5F]/15 text-[#1E3A5F] text-xs font-bold transition cursor-pointer"
                >
                  🔊 Nghe câu hoàn chỉnh
                </button>
                <button
                  type="button"
                  onClick={() => speak(chunksToSpeechText(targetTokens), 0.7)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-[#E7E2DA] hover:border-[#1E3A5F] text-[#1E3A5F] text-xs font-bold transition cursor-pointer"
                >
                  🐢 Nghe chậm
                </button>
              </div>
            )}
          </div>

          {/* Answer area */}
          <div className="mb-5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">
              Câu của bạn ({picked.length}/{targetTokens.length} cụm — bấm để bỏ chọn):
            </div>
            <div className={ansZoneCls}>
              {picked.length === 0 ? (
                <span className="text-xs text-gray-400 font-medium">
                  Bấm các cụm từ bên dưới để ghép thành câu...
                </span>
              ) : (
                picked.map((tileId) => {
                  const tile = shuffled.find((t) => t.id === tileId);
                  if (!tile) return null;
                  return (
                    <button
                      key={tileId}
                      type="button"
                      onClick={() => handleUnpick(tileId)}
                      className="jp-font px-4 py-2.5 rounded-xl bg-[#1E3A5F] text-white font-bold text-sm sm:text-base shadow-sm hover:bg-[#162C49] transition cursor-pointer"
                    >
                      {tile.text}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Shuffled word bank */}
          <div className="mb-5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">
              Ngân hàng từ (bấm cụm từ để ghép vào câu):
            </div>
            <div className="min-h-[76px] p-3.5 rounded-2xl bg-white border border-[#E7E2DA] flex flex-wrap items-center justify-center gap-2">
              {shuffled.map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  disabled={tile.used}
                  onClick={() => handlePick(tile.id)}
                  className={
                    tile.used
                      ? 'jp-font px-4 py-2.5 rounded-xl bg-gray-100 border border-gray-200 text-gray-300 font-bold text-sm sm:text-base cursor-not-allowed'
                      : 'jp-font px-4 py-2.5 rounded-xl bg-white border-2 border-[#E7E2DA] hover:border-[#1E3A5F] hover:bg-[#FAF8F5] text-[#1E3A5F] font-bold text-sm sm:text-base shadow-sm transition cursor-pointer'
                  }
                >
                  {tile.text}
                </button>
              ))}
            </div>
          </div>

          {/* Feedback */}
          {feedback.kind !== 'none' && (
            <div
              className={`min-h-[2.25rem] text-center text-sm font-bold mb-4 px-3 py-2 rounded-xl border ${
                feedback.kind === 'ok'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : feedback.kind === 'warn'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-red-50 text-[#D9534F] border-red-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E7E2DA]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleHint}
                className="px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-bold transition cursor-pointer"
              >
                💡 Gợi ý
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="px-3.5 py-2 rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] hover:bg-gray-100 text-gray-700 text-xs font-bold transition cursor-pointer"
              >
                ↺ Xếp lại
              </button>
              {(score > 0 || wrongItems.length > 0) && !isLastQuestion && (
                <button
                  type="button"
                  onClick={() => setFinished(true)}
                  className="px-3.5 py-2 rounded-xl border border-[#1E3A5F]/20 bg-[#1E3A5F]/5 text-xs font-bold text-[#1E3A5F] hover:bg-[#1E3A5F]/10 cursor-pointer"
                >
                  📊 Tổng kết
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCheck}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                ✓ Kiểm tra
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="px-4 py-2 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                {isLastQuestion ? 'Xem tổng kết →' : 'Câu tiếp →'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
