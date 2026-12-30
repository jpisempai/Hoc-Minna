import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Flame } from 'lucide-react';
import { DATA } from '../data/minnaData';
import type { ActiveVocabItem } from '../types';
import { speak } from '../utils/audio';
import { buildVocabRubyMarkup, FuriganaText } from '../utils/furigana';
import {
  enrollVocabIntoSrs,
  ERROR_GRADUATION_STREAK,
  formatDueLabel,
  getActiveErrorEntries,
  getDailyMissionStats,
  getDueQueue,
  getNotebookStats,
  getResolvedErrorEntries,
  makeSessionId,
  type NotebookEntry,
  type NotebookKind,
  previewIntervalLabel,
  rateSrsEntry,
  type SrsRating,
} from '../utils/srs';

interface SrsNotebookModeProps {
  activeVocab: ActiveVocabItem[];
  scopeLabel: string;
  notebookTick: number;
  onNotebookChange: () => void;
}

type SrsTab = 'review' | 'errors' | 'resolved';
type KindFilter = 'all' | NotebookKind;

const FURIGANA_STORAGE_KEY = 'minna_quiz_furigana';

const KIND_LABELS: Record<NotebookKind, string> = {
  vocab: 'Từ vựng',
  particle: 'Trợ từ',
  grammar_form: 'Ngữ pháp',
  grammar: 'Mẫu NP',
  sentence: 'Câu',
};

const KIND_BADGE_CLASSES: Record<NotebookKind, string> = {
  vocab: 'bg-blue-50 text-[#1E3A5F] border-blue-200',
  particle: 'bg-purple-50 text-purple-700 border-purple-200',
  grammar_form: 'bg-amber-50 text-amber-800 border-amber-200',
  grammar: 'bg-teal-50 text-teal-700 border-teal-200',
  sentence: 'bg-rose-50 text-rose-700 border-rose-200',
};

const FILTER_OPTIONS: { id: KindFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'vocab', label: 'Từ vựng' },
  { id: 'particle', label: 'Trợ từ' },
  { id: 'grammar_form', label: 'Ngữ pháp' },
  { id: 'grammar', label: 'Mẫu NP' },
  { id: 'sentence', label: 'Câu' },
];

function loadFuriganaPreference(): boolean {
  try {
    const raw = localStorage.getItem(FURIGANA_STORAGE_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

function formatDateShort(ts?: number): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return '';
  }
}

function StreakDots({ streak }: { streak: number }) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      title={`Đúng liên tiếp ${streak}/${ERROR_GRADUATION_STREAK} lượt ôn khác nhau để tự chuyển sang Đã khắc phục`}
    >
      {Array.from({ length: ERROR_GRADUATION_STREAK }).map((_, i) => (
        <span
          key={i}
          className={`w-2 h-2 rounded-full border ${
            i < streak
              ? 'bg-emerald-500 border-emerald-600'
              : 'bg-gray-100 border-gray-300'
          }`}
        />
      ))}
      <span className="ml-1 text-[10px] font-bold text-gray-600">
        {streak}/{ERROR_GRADUATION_STREAK}
      </span>
    </span>
  );
}

export function SrsNotebookMode({
  activeVocab,
  scopeLabel,
  notebookTick,
  onNotebookChange,
}: SrsNotebookModeProps) {
  const [tab, setTab] = useState<SrsTab>('review');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [showFurigana, setShowFurigana] = useState<boolean>(loadFuriganaPreference);
  const [revealed, setRevealed] = useState(false);
  const [toast, setToast] = useState<string>('');
  const [cramMode, setCramMode] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [reviewQueue, setReviewQueue] = useState<NotebookEntry[]>(() => getDueQueue());
  const [reviewIdx, setReviewIdx] = useState(0);
  const sessionIdRef = useRef<string>(makeSessionId('srs'));

  useEffect(() => {
    try {
      localStorage.setItem(FURIGANA_STORAGE_KEY, String(showFurigana));
    } catch {
      // ignore storage errors
    }
  }, [showFurigana]);

  const stats = useMemo(() => getNotebookStats(), [notebookTick]);
  const dailyMission = useMemo(() => getDailyMissionStats(), [notebookTick]);
  const activeErrors = useMemo(() => getActiveErrorEntries(), [notebookTick]);
  const resolvedErrors = useMemo(() => getResolvedErrorEntries(), [notebookTick]);

  const filteredErrors = useMemo(
    () =>
      kindFilter === 'all'
        ? activeErrors
        : activeErrors.filter((e) => e.kind === kindFilter),
    [activeErrors, kindFilter]
  );

  const filteredResolved = useMemo(
    () =>
      kindFilter === 'all'
        ? resolvedErrors
        : resolvedErrors.filter((e) => e.kind === kindFilter),
    [resolvedErrors, kindFilter]
  );

  const refreshQueue = useCallback((useCram = false) => {
    sessionIdRef.current = makeSessionId('srs');
    const items = useCram ? getActiveErrorEntries() : getDueQueue();
    setCramMode(useCram);
    setReviewQueue(items);
    setReviewIdx(0);
    setRevealed(false);
  }, []);

  // Refresh review queue when switching into SRS tab or when new errors arrive while queue is empty
  useEffect(() => {
    if (reviewQueue.length === 0) {
      const due = getDueQueue();
      if (due.length > 0) {
        setReviewQueue(due);
        setReviewIdx(0);
        setRevealed(false);
        setCramMode(false);
      }
    }
  }, [notebookTick, reviewQueue.length]);

  const showToastMsg = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 2800);
  };

  const currentCard = reviewQueue[reviewIdx];

  const handleEnrollScopeVocab = () => {
    const added = enrollVocabIntoSrs(
      activeVocab.map((item) => {
        const [jp, kanji, vi] = item.v;
        return {
          key: `vocab::${item.id}::${jp}`,
          lessonId: item.id,
          prompt: kanji || jp,
          promptRuby: kanji && kanji !== jp ? buildVocabRubyMarkup(kanji, jp) : jp,
          answer: kanji && kanji !== jp ? `${kanji} (${jp})` : jp,
          meaning: vi,
          speakText: jp,
        };
      })
    );
    onNotebookChange();
    if (added > 0) {
      showToastMsg(`Đã nạp thêm ${added} từ vựng mới vào hàng đợi SRS!`);
      refreshQueue(false);
    } else {
      showToastMsg('Tất cả từ vựng trong phạm vi này đã có sẵn trong SRS.');
    }
  };

  const handleRate = useCallback(
    (rating: SrsRating) => {
      if (!currentCard) return;
      const updated = rateSrsEntry(currentCard.key, rating, sessionIdRef.current);
      onNotebookChange();

      if (updated) {
        if (rating === 'again') {
          showToastMsg('Đã đưa về 0/3 trong Sổ lỗi sai — sẽ nhắc lại sớm.');
        } else if (updated.resolved && currentCard.inErrorBook) {
          showToastMsg('🎉 Đúng 3/3 liên tiếp! Đã tự động chuyển sang "Đã khắc phục".');
        } else if (
          updated.inErrorBook &&
          updated.correctStreak > currentCard.correctStreak
        ) {
          showToastMsg(
            `Tốt lắm! Tiến độ khắc phục: ${updated.correctStreak}/${ERROR_GRADUATION_STREAK}`
          );
        }
      }

      if (rating === 'again') {
        // Re-append to end of current review pass so learner drills it again right away
        setReviewQueue((prev) => {
          const next = [...prev];
          if (updated) next.push(updated);
          return next;
        });
      }

      setRevealed(false);
      setReviewIdx((prev) => prev + 1);
    },
    [currentCard, onNotebookChange]
  );

  // Desktop keyboard shortcuts for SRS review
  useEffect(() => {
    if (tab !== 'review' || !currentCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setRevealed(true);
        if (currentCard.speakText) speak(currentCard.speakText);
      } else if (revealed) {
        const map: Record<string, SrsRating> = {
          '1': 'again',
          '2': 'hard',
          '3': 'good',
          '4': 'easy',
        };
        if (map[e.key]) {
          e.preventDefault();
          handleRate(map[e.key]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab, currentCard, revealed, handleRate]);

  const remainingCount = Math.max(0, reviewQueue.length - reviewIdx);
  const isMissionDue = dailyMission.status === 'due';
  const missionDoneCount = isMissionDue
    ? dailyMission.srsReviewedToday
    : dailyMission.status === 'done'
      ? Math.max(dailyMission.dailyGoal, dailyMission.reviewedToday)
      : dailyMission.reviewedToday;
  const missionTargetCount = isMissionDue
    ? Math.max(1, dailyMission.srsTargetTotal)
    : Math.max(1, dailyMission.dailyGoal);
  const missionPct =
    dailyMission.status === 'done'
      ? 100
      : Math.min(100, Math.round((missionDoneCount / missionTargetCount) * 100));

  return (
    <div className="max-w-3xl mx-auto space-y-3 sm:space-y-4">
      {/* Slim Daily Mission & Streak Bar */}
      <div
        className={`rounded-xl border px-3 py-2 sm:px-4 sm:py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm ${
          dailyMission.status === 'done'
            ? 'bg-emerald-50/90 border-emerald-200 text-emerald-800'
            : dailyMission.status === 'due'
              ? 'bg-amber-50/80 border-amber-200 text-slate-800'
              : 'bg-white border-[#E7E2DA] text-slate-700'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-bold tabular-nums ${
              dailyMission.streakDays > 0
                ? 'bg-amber-100 text-amber-800'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            <Flame
              className={`w-3.5 h-3.5 ${
                dailyMission.streakDays > 0 ? 'text-orange-500 fill-orange-400' : 'text-slate-400'
              }`}
            />
            {dailyMission.streakDays} ngày
          </span>
          {dailyMission.status === 'done' ? (
            <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              Hoàn thành nhiệm vụ hôm nay! ({dailyMission.reviewedToday} lượt)
            </span>
          ) : dailyMission.status === 'due' ? (
            <span className="font-bold">
              Nhiệm vụ hôm nay: còn{' '}
              <span className="text-[#D9534F] tabular-nums">{dailyMission.dueNow} thẻ</span> đến hạn
            </span>
          ) : (
            <span className="font-bold">
              Mục tiêu hôm nay:{' '}
              <span className="text-[#1E3A5F] tabular-nums">
                {dailyMission.reviewedToday}/{dailyMission.dailyGoal}
              </span>{' '}
              lượt
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="w-24 sm:w-28 h-1.5 rounded-full bg-black/10 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                dailyMission.status === 'done'
                  ? 'bg-emerald-500'
                  : dailyMission.status === 'due'
                    ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                    : 'bg-[#1E3A5F]'
              }`}
              style={{ width: `${missionPct}%` }}
            />
          </div>
          <span className="font-bold tabular-nums text-[11px] opacity-80">
            {dailyMission.status === 'due'
              ? `${dailyMission.srsReviewedToday}/${dailyMission.srsTargetTotal}`
              : `${missionPct}%`}
          </span>
        </div>
      </div>

      {/* Compact KPI summary */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
        <div className="bg-white rounded-xl border border-[#E7E2DA] p-2 sm:p-3 text-center shadow-sm">
          <div className="text-[10px] sm:text-xs font-bold text-gray-400">Đến hạn</div>
          <div className="text-lg sm:text-2xl font-black text-[#1E3A5F] leading-tight mt-0.5">
            {stats.dueNow}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-red-200 p-2 sm:p-3 text-center shadow-sm">
          <div className="text-[10px] sm:text-xs font-bold text-[#D9534F]">Lỗi sai</div>
          <div className="text-lg sm:text-2xl font-black text-[#D9534F] leading-tight mt-0.5">
            {stats.errorActive}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 p-2 sm:p-3 text-center shadow-sm">
          <div className="text-[10px] sm:text-xs font-bold text-emerald-600">Đã sửa</div>
          <div className="text-lg sm:text-2xl font-black text-emerald-700 leading-tight mt-0.5">
            {stats.errorResolved}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#E7E2DA] p-2 sm:p-3 text-center shadow-sm">
          <div className="text-[10px] sm:text-xs font-bold text-gray-400">Tổng SRS</div>
          <div className="text-lg sm:text-2xl font-black text-[#1E3A5F] leading-tight mt-0.5">
            {stats.totalSrs}
          </div>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-2xl border border-[#E7E2DA] shadow-sm p-3.5 sm:p-5 space-y-3">
        {/* Sub-tabs + Furigana + Enroll button */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E7E2DA]">
          <div className="flex flex-wrap items-center gap-1 bg-[#FAF8F5] p-1 rounded-xl border border-[#E7E2DA]">
            <button
              type="button"
              onClick={() => setTab('review')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                tab === 'review'
                  ? 'bg-[#1E3A5F] text-white'
                  : 'text-gray-600 hover:bg-white'
              }`}
            >
              🧠 Ôn SRS {stats.dueNow > 0 ? `(${stats.dueNow})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setTab('errors')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                tab === 'errors'
                  ? 'bg-[#D9534F] text-white'
                  : 'text-gray-600 hover:bg-white'
              }`}
            >
              📕 Sổ lỗi sai {stats.errorActive > 0 ? `(${stats.errorActive})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setTab('resolved')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                tab === 'resolved'
                  ? 'bg-emerald-600 text-white'
                  : 'text-gray-600 hover:bg-white'
              }`}
            >
              🏆 Đã khắc phục {stats.errorResolved > 0 ? `(${stats.errorResolved})` : ''}
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              aria-expanded={showHelp}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                showHelp
                  ? 'bg-amber-500 border-amber-500 text-white'
                  : 'bg-[#FAF8F5] border-[#E7E2DA] text-gray-600 hover:bg-white'
              }`}
            >
              ? Cách hoạt động
            </button>
            <button
              type="button"
              onClick={() => setShowFurigana((v) => !v)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                showFurigana
                  ? 'bg-[#1E3A5F] border-[#1E3A5F] text-white'
                  : 'bg-[#FAF8F5] border-[#E7E2DA] text-gray-600 hover:bg-white'
              }`}
            >
              あ Furi: {showFurigana ? 'Bật' : 'Tắt'}
            </button>
            <button
              type="button"
              onClick={handleEnrollScopeVocab}
              className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[#1E3A5F] hover:bg-blue-100 text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
              title={`Nạp từ vựng trong ${scopeLabel} vào hàng đợi SRS`}
            >
              + Nạp từ ({activeVocab.length})
            </button>
          </div>
        </div>

        {/* Collapsible How It Works guide */}
        {showHelp && (
          <div className="rounded-xl bg-[#FAF8F5] border border-[#E7E2DA] p-3 text-xs text-gray-700 space-y-2 leading-relaxed">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-[#1E3A5F]">
                Cách hoạt động của SRS &amp; Sổ lỗi sai
              </span>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="text-[11px] font-bold text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                Đóng ✕
              </button>
            </div>
            <ul className="space-y-1.5 list-disc pl-4">
              <li>
                <strong>Tự động ghi lỗi sai:</strong> Mọi câu làm sai trong Quiz, Nghe &amp; Chọn,
                Ghép Câu hoặc chọn <strong>Lại</strong> khi ôn SRS đều tự động lưu vào{' '}
                <strong>Sổ lỗi sai</strong>.
              </li>
              <li>
                <strong>Không gỡ thủ công:</strong> Mỗi mục chỉ tự chuyển sang{' '}
                <strong>Đã khắc phục</strong> sau khi bạn trả lời đúng liên tiếp{' '}
                <strong>{ERROR_GRADUATION_STREAK} lần ở 3 lượt ôn khác nhau</strong> (ôn lại ngay
                trong cùng 1 lượt không được tính thêm; làm sai lại sẽ reset về 0/
                {ERROR_GRADUATION_STREAK}).
              </li>
              <li>
                <strong>4 mức chấm SRS:</strong>{' '}
                <span className="font-bold text-[#D9534F]">Lại</span> (10 phút, reset 0/
                {ERROR_GRADUATION_STREAK}) •{' '}
                <span className="font-bold text-amber-700">Khó</span> (nhắc sớm hơn, giữ nguyên
                chuỗi) • <span className="font-bold text-emerald-700">Tốt</span> &amp;{' '}
                <span className="font-bold text-[#1E3A5F]">Dễ</span> (giãn ngày ôn dần và +1
                chuỗi).
              </li>
              <li>
                <strong>Chủ động ôn trước:</strong> Bấm <strong>+ Nạp từ</strong> để đưa từ vựng
                của bài hoặc phạm vi đang chọn vào hàng đợi SRS mà không cần làm sai trước.
              </li>
            </ul>
          </div>
        )}

        {/* Inline Toast Feedback */}
        {toast && (
          <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold text-center">
            {toast}
          </div>
        )}

        {/* TAB 1: Active SRS Review */}
        {tab === 'review' && (
          <div>
            {currentCard ? (
              <div className="space-y-3">
                {/* Progress strip */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-bold">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md bg-[#FAF8F5] border border-[#E7E2DA] text-[#1E3A5F]">
                      Còn {remainingCount} thẻ {cramMode ? '(ôn Sổ lỗi)' : ''}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border ${KIND_BADGE_CLASSES[currentCard.kind]}`}
                    >
                      {KIND_LABELS[currentCard.kind]}
                    </span>
                    <span className="text-gray-500">
                      Bài {currentCard.lessonId} ({DATA[currentCard.lessonId]?.level})
                    </span>
                  </div>
                  {currentCard.inErrorBook && !currentCard.resolved && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[#D9534F]">Sai ×{currentCard.wrongCount}</span>
                      <StreakDots streak={currentCard.correctStreak} />
                    </div>
                  )}
                </div>

                {/* Card face */}
                <div className="rounded-2xl bg-[#FAF8F5] border border-[#E7E2DA] px-4 py-5 sm:px-6 sm:py-7 text-center space-y-3">
                  {/* Question prompt */}
                  {currentCard.kind === 'particle' || currentCard.kind === 'grammar_form' ? (
                    <div className="jp-font text-lg sm:text-2xl font-black text-[#1E3A5F] leading-loose flex flex-wrap items-center justify-center gap-x-1 gap-y-1">
                      <FuriganaText
                        text={currentCard.beforeBlankRuby || ''}
                        showFurigana={showFurigana}
                      />
                      <span
                        className={`inline-flex items-center justify-center min-w-[3.2rem] px-2.5 py-0.5 rounded-lg border-2 text-base sm:text-xl leading-normal ${
                          revealed
                            ? 'bg-emerald-100 border-emerald-500 text-emerald-800'
                            : 'bg-white border-dashed border-[#1E3A5F] text-[#1E3A5F]/40'
                        }`}
                      >
                        {revealed ? currentCard.answer : '？'}
                      </span>
                      <FuriganaText
                        text={currentCard.afterBlankRuby || ''}
                        showFurigana={showFurigana}
                      />
                    </div>
                  ) : currentCard.kind === 'grammar' ? (
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                        Mẫu ngữ pháp nào có nghĩa sau?
                      </div>
                      <div className="text-lg sm:text-2xl font-extrabold text-[#1E3A5F] leading-snug">
                        {currentCard.meaning}
                      </div>
                    </div>
                  ) : currentCard.kind === 'sentence' ? (
                    <div className="text-base sm:text-xl font-extrabold text-[#1E3A5F] leading-relaxed">
                      {currentCard.meaning}
                    </div>
                  ) : (
                    <div className="jp-font text-3xl sm:text-4xl font-black text-[#1E3A5F] leading-relaxed">
                      {currentCard.promptRuby ? (
                        <FuriganaText
                          text={currentCard.promptRuby}
                          showFurigana={showFurigana}
                        />
                      ) : (
                        currentCard.prompt
                      )}
                    </div>
                  )}

                  {/* Optional audio button on front */}
                  {currentCard.speakText &&
                    (currentCard.kind === 'vocab' || revealed) && (
                      <div>
                        <button
                          type="button"
                          onClick={() => speak(currentCard.speakText || '')}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white border border-[#E7E2DA] text-xs font-bold text-[#1E3A5F] hover:bg-gray-50 cursor-pointer"
                        >
                          🔊 Nghe
                        </button>
                      </div>
                    )}

                  {/* Revealed answer panel */}
                  {revealed && (
                    <div className="pt-3 border-t border-[#E7E2DA] space-y-2 text-center">
                      {currentCard.kind === 'vocab' ? (
                        <div className="text-lg sm:text-xl font-black text-emerald-700">
                          {currentCard.meaning}
                        </div>
                      ) : (
                        <>
                          <div className="jp-font text-lg sm:text-xl font-black text-emerald-700">
                            {currentCard.answer}
                          </div>
                          {currentCard.kind !== 'grammar' && (
                            <div className="text-xs sm:text-sm font-semibold text-gray-700">
                              {currentCard.meaning}
                            </div>
                          )}
                        </>
                      )}

                      {(currentCard.clue || currentCard.explanation) && (
                        <div className="text-xs text-gray-600 leading-relaxed max-w-xl mx-auto">
                          {currentCard.clue && (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-bold mr-1.5">
                              {currentCard.clue}
                            </span>
                          )}
                          {currentCard.explanation}
                        </div>
                      )}

                      {currentCard.inErrorBook && currentCard.lastWrongAnswer && (
                        <div className="text-[11px] font-semibold text-[#D9534F]">
                          Lần sai gần nhất bạn chọn/gõ: &quot;{currentCard.lastWrongAnswer}&quot;
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Action buttons: Reveal or 4 SM-2 ratings */}
                {!revealed ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRevealed(true);
                      if (currentCard.speakText) speak(currentCard.speakText);
                    }}
                    className="w-full py-3 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-bold shadow-sm transition cursor-pointer"
                  >
                    Hiện đáp án
                  </button>
                ) : (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                      {(
                        [
                          {
                            id: 'again' as SrsRating,
                            label: 'Lại',
                            cls: 'bg-red-50 border-red-200 text-[#D9534F] hover:bg-red-100',
                            sub: currentCard.inErrorBook ? 'Reset 0/3' : 'Ghi lỗi sai',
                          },
                          {
                            id: 'hard' as SrsRating,
                            label: 'Khó',
                            cls: 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100',
                            sub: 'Giữ chuỗi',
                          },
                          {
                            id: 'good' as SrsRating,
                            label: 'Tốt',
                            cls: 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100',
                            sub: currentCard.inErrorBook ? '+1 chuỗi' : 'Nhớ tốt',
                          },
                          {
                            id: 'easy' as SrsRating,
                            label: 'Dễ',
                            cls: 'bg-blue-50 border-blue-200 text-[#1E3A5F] hover:bg-blue-100',
                            sub: currentCard.inErrorBook ? '+1 chuỗi' : 'Rất nhớ',
                          },
                        ] as const
                      ).map((btn) => (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={() => handleRate(btn.id)}
                          className={`flex flex-col items-center justify-center py-2.5 px-1 rounded-xl border font-bold transition cursor-pointer active:scale-95 ${btn.cls}`}
                        >
                          <span className="text-xs sm:text-sm">{btn.label}</span>
                          <span className="text-[10px] opacity-80 mt-0.5">
                            {previewIntervalLabel(currentCard, btn.id)}
                          </span>
                          <span className="hidden sm:inline text-[9px] opacity-70 mt-0.5">
                            {btn.sub}
                          </span>
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-gray-400 text-center hidden md:block">
                      Phím tắt: Space hiện đáp án • 1–4 chấm mức nhớ
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-8 text-center space-y-3">
                <div className="text-4xl">
                  {stats.totalSrs === 0 ? '🧠' : '🎉'}
                </div>
                <h3 className="text-lg font-black text-[#1E3A5F]">
                  {stats.totalSrs === 0
                    ? 'Hàng đợi SRS đang trống'
                    : dailyMission.todayCompleted
                      ? 'Hoàn thành nhiệm vụ hôm nay!'
                      : 'Bạn đã ôn xong toàn bộ thẻ đến hạn!'}
                </h3>
                <p className="text-xs sm:text-sm text-gray-500 max-w-md mx-auto">
                  {stats.totalSrs === 0
                    ? 'Hãy làm Quiz / Nghe / Ghép câu — mọi câu sai sẽ tự động ghi vào Sổ lỗi sai. Hoặc nạp từ vựng để ôn SRS ngay!'
                    : dailyMission.streakDays > 0
                      ? `Hôm nay bạn đã ôn ${dailyMission.reviewedToday} lượt và duy trì chuỗi ${dailyMission.streakDays} ngày liên tiếp. Các thẻ sẽ tự quay lại đúng ngày hẹn.`
                      : 'Các thẻ đã chấm sẽ tự động xuất hiện lại đúng ngày hẹn. Bạn cũng có thể nạp thêm từ mới hoặc ôn trước các mục trong Sổ lỗi sai.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleEnrollScopeVocab}
                    className="px-4 py-2.5 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-bold transition cursor-pointer"
                  >
                    + Nạp từ vựng {scopeLabel} ({activeVocab.length})
                  </button>
                  {stats.errorActive > 0 && (
                    <button
                      type="button"
                      onClick={() => refreshQueue(true)}
                      className="px-4 py-2.5 rounded-xl bg-[#D9534F] hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer"
                    >
                      Ôn lại Sổ lỗi sai ({stats.errorActive})
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Active Error Notebook (NO manual deletion!) */}
        {tab === 'errors' && (
          <div className="space-y-3">
            <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
              <strong>Quy tắc tự động:</strong> Không hỗ trợ gỡ thủ công. Mỗi mục chỉ tự
              chuyển sang <strong>Đã khắc phục</strong> khi bạn trả lời đúng liên tiếp{' '}
              <strong>{ERROR_GRADUATION_STREAK} lần ở các lượt ôn khác nhau</strong> (làm sai
              lại sẽ reset về 0/{ERROR_GRADUATION_STREAK}).
            </div>

            {activeErrors.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {FILTER_OPTIONS.map((opt) => {
                  const count =
                    opt.id === 'all'
                      ? activeErrors.length
                      : activeErrors.filter((e) => e.kind === opt.id).length;
                  if (opt.id !== 'all' && count === 0) return null;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setKindFilter(opt.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        kindFilter === opt.id
                          ? 'bg-[#D9534F] border-[#D9534F] text-white'
                          : 'bg-[#FAF8F5] border-[#E7E2DA] text-gray-600 hover:bg-white'
                      }`}
                    >
                      {opt.label} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {filteredErrors.length === 0 ? (
              <div className="py-8 text-center text-sm text-gray-500">
                {activeErrors.length === 0
                  ? 'Chưa có mục nào trong Sổ lỗi sai. Khi làm sai ở Quiz, Nghe hoặc Ghép câu, mục đó sẽ tự động hiện ở đây!'
                  : 'Không có lỗi sai nào thuộc nhóm này.'}
              </div>
            ) : (
              <div className="divide-y divide-[#E7E2DA] border border-[#E7E2DA] rounded-xl overflow-hidden">
                {filteredErrors.map((entry) => (
                  <div
                    key={entry.key}
                    className="p-3 bg-white hover:bg-[#FAF8F5]/60 transition flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${KIND_BADGE_CLASSES[entry.kind]}`}
                        >
                          {KIND_LABELS[entry.kind]}
                        </span>
                        <span className="text-[10px] font-bold text-gray-500">
                          Bài {entry.lessonId} ({DATA[entry.lessonId]?.level})
                        </span>
                        <span className="text-[10px] font-bold text-[#D9534F]">
                          Sai ×{entry.wrongCount}
                        </span>
                        <span className="text-[10px] font-semibold text-gray-400">
                          • {formatDueLabel(entry.dueAt)}
                        </span>
                      </div>
                      <div className="jp-font text-sm sm:text-base font-bold text-[#1E3A5F] break-words">
                        {entry.promptRuby ? (
                          <FuriganaText
                            text={entry.promptRuby}
                            showFurigana={showFurigana}
                          />
                        ) : (
                          entry.prompt
                        )}
                      </div>
                      <div className="text-xs text-gray-700">
                        <span className="font-bold text-emerald-700">
                          Đáp án: {entry.answer}
                        </span>
                        {entry.kind !== 'grammar' && ` • ${entry.meaning}`}
                      </div>
                      {entry.lastWrongAnswer && (
                        <div className="text-[11px] text-[#D9534F]">
                          Gần nhất: &quot;{entry.lastWrongAnswer}&quot;
                        </div>
                      )}
                    </div>

                    <div className="shrink-0 flex flex-col items-end gap-2">
                      <StreakDots streak={entry.correctStreak} />
                      {entry.speakText && (
                        <button
                          type="button"
                          onClick={() => speak(entry.speakText || '')}
                          className="px-2 py-1 rounded-lg bg-[#FAF8F5] border border-[#E7E2DA] text-xs font-bold text-[#1E3A5F] hover:bg-gray-100 cursor-pointer"
                        >
                          🔊
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeErrors.length > 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    refreshQueue(true);
                    setTab('review');
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#D9534F] hover:bg-red-700 text-white text-xs sm:text-sm font-bold transition cursor-pointer"
                >
                  Ôn ngay toàn bộ Sổ lỗi sai ({activeErrors.length} mục)
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Resolved / Graduated Archive */}
        {tab === 'resolved' && (
          <div className="space-y-3">
            {resolvedErrors.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {FILTER_OPTIONS.map((opt) => {
                  const count =
                    opt.id === 'all'
                      ? resolvedErrors.length
                      : resolvedErrors.filter((e) => e.kind === opt.id).length;
                  if (opt.id !== 'all' && count === 0) return null;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setKindFilter(opt.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        kindFilter === opt.id
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-[#FAF8F5] border-[#E7E2DA] text-gray-600 hover:bg-white'
                      }`}
                    >
                      {opt.label} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {filteredResolved.length === 0 ? (
              <div className="py-8 text-center text-sm text-gray-500">
                Chưa có mục nào hoàn thành 3/3. Khi bạn trả lời đúng liên tiếp 3 lượt ôn khác
                nhau, mục đó sẽ tự động chuyển về đây!
              </div>
            ) : (
              <div className="divide-y divide-emerald-100 border border-emerald-200 rounded-xl overflow-hidden">
                {filteredResolved.map((entry) => (
                  <div
                    key={entry.key}
                    className="p-3 bg-emerald-50/40 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${KIND_BADGE_CLASSES[entry.kind]}`}
                        >
                          {KIND_LABELS[entry.kind]}
                        </span>
                        <span className="text-[10px] font-bold text-gray-500">
                          Bài {entry.lessonId}
                        </span>
                        <span className="text-[10px] font-bold text-emerald-700">
                          ✓ 3/3 ngày {formatDateShort(entry.resolvedAt)}
                        </span>
                        <span className="text-[10px] text-gray-400">
                          • Ôn lại: {formatDueLabel(entry.dueAt)}
                        </span>
                      </div>
                      <div className="jp-font text-sm font-bold text-[#1E3A5F] break-words">
                        {entry.promptRuby ? (
                          <FuriganaText
                            text={entry.promptRuby}
                            showFurigana={showFurigana}
                          />
                        ) : (
                          entry.prompt
                        )}
                      </div>
                      <div className="text-xs text-gray-700">
                        <span className="font-bold text-emerald-700">{entry.answer}</span>
                        {entry.kind !== 'grammar' && ` • ${entry.meaning}`}
                      </div>
                    </div>
                    {entry.speakText && (
                      <button
                        type="button"
                        onClick={() => speak(entry.speakText || '')}
                        className="shrink-0 px-2 py-1 rounded-lg bg-white border border-emerald-200 text-xs font-bold text-[#1E3A5F] hover:bg-emerald-50 cursor-pointer"
                      >
                        🔊
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
