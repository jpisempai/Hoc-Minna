import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Flame,
  Grid2x2,
  Headphones,
  Layers,
  ListChecks,
  Mic,
  PenTool,
  Puzzle,
  Search,
  Star,
} from 'lucide-react';
import { DATA } from '../data/minnaData';
import type { ListeningType, StudyMode } from '../types';
import type { DailyMissionStats } from '../utils/srs';

const HERO_IMAGE_PATH = '/src/assets/images/kaze_academy_hero_1798600603791.jpg';

interface HomePageProps {
  currentLessonId: string;
  totalVocabCount: number;
  knownCount: number;
  starredCount: number;
  srsDueCount: number;
  srsTotalCount: number;
  dailyMission: DailyMissionStats;
  onStartMode: (mode: StudyMode, listeningType?: ListeningType) => void;
  onOpenStarred: () => void;
  onOpenSearch: () => void;
}

interface LauncherItem {
  id: string;
  title: string;
  hook: string;
  stat: string;
  icon: typeof Mic;
  iconBoxClass: string;
  cardClass: string;
  arrowClass: string;
  onClick: () => void;
}

export function HomePage({
  currentLessonId,
  totalVocabCount,
  knownCount,
  starredCount,
  srsDueCount,
  srsTotalCount,
  dailyMission,
  onStartMode,
  onOpenStarred,
  onOpenSearch,
}: HomePageProps) {
  const [heroError, setHeroError] = useState(false);
  const lessonInfo = DATA[currentLessonId];
  const progressPct =
    totalVocabCount > 0 ? Math.min(100, Math.round((knownCount / totalVocabCount) * 100)) : 0;

  const isDueMission = dailyMission.status === 'due';
  const missionCurrent = isDueMission
    ? dailyMission.srsReviewedToday
    : dailyMission.status === 'done'
      ? Math.max(dailyMission.dailyGoal, dailyMission.reviewedToday)
      : dailyMission.reviewedToday;
  const missionTotal = isDueMission
    ? Math.max(1, dailyMission.srsTargetTotal)
    : Math.max(1, dailyMission.dailyGoal);
  const missionPct = Math.min(100, Math.round((missionCurrent / missionTotal) * 100));
  const remainingPractice = Math.max(1, dailyMission.dailyGoal - dailyMission.reviewedToday);

  const standoutLaunchers: LauncherItem[] = [
    {
      id: 'shadowing',
      title: 'Shadowing & Ghi âm',
      hook: 'Tập nói trôi chảy, phản xạ mở miệng nhanh hơn',
      stat: 'Luyện nói',
      icon: Mic,
      iconBoxClass:
        'bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-[0_6px_16px_-4px_rgba(244,63,94,0.45)]',
      cardClass:
        'bg-gradient-to-br from-white via-white to-rose-50/70 border-rose-200/80 hover:border-rose-300 hover:shadow-[0_12px_28px_-12px_rgba(225,29,72,0.22)]',
      arrowClass: 'bg-rose-100/80 text-rose-600 group-hover:bg-rose-500 group-hover:text-white',
      onClick: () => onStartMode('listening', 'shadowing'),
    },
    {
      id: 'listening-sentence',
      title: 'Nghe câu thực chiến',
      hook: 'Rèn phản xạ nghe hiểu cả câu, tránh đoán mẹo',
      stat: '500 câu',
      icon: Headphones,
      iconBoxClass:
        'bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.45)]',
      cardClass:
        'bg-gradient-to-br from-white via-white to-sky-50/80 border-sky-200/80 hover:border-sky-300 hover:shadow-[0_12px_28px_-12px_rgba(2,132,199,0.22)]',
      arrowClass: 'bg-sky-100/80 text-sky-700 group-hover:bg-blue-600 group-hover:text-white',
      onClick: () => onStartMode('listening', 'sentence'),
    },
    {
      id: 'srs',
      title: 'Sổ lỗi sai & SRS',
      hook: 'Khắc phục triệt để câu hay sai nhờ lặp lại thông minh',
      stat:
        srsDueCount > 0
          ? `${srsDueCount} cần ôn hôm nay`
          : dailyMission.todayCompleted && srsTotalCount > 0
            ? 'Đã xong hôm nay'
            : srsTotalCount > 0
              ? `${srsTotalCount} đang lưu`
              : 'Chưa có thẻ',
      icon: Brain,
      iconBoxClass:
        'bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-[0_6px_16px_-4px_rgba(16,185,129,0.42)]',
      cardClass:
        'bg-gradient-to-br from-white via-white to-emerald-50/75 border-emerald-200/80 hover:border-emerald-300 hover:shadow-[0_12px_28px_-12px_rgba(5,150,105,0.22)]',
      arrowClass:
        'bg-emerald-100/80 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white',
      onClick: () => onStartMode('srs'),
    },
  ];

  const compactLaunchers: LauncherItem[] = [
    {
      id: 'flashcard',
      title: 'Flashcard',
      hook: 'Phân loại từ & icon minh họa',
      stat: `${totalVocabCount.toLocaleString('vi-VN')} từ`,
      icon: Layers,
      iconBoxClass: 'bg-indigo-100 text-indigo-700 group-hover:bg-indigo-600 group-hover:text-white',
      cardClass:
        'bg-white border-slate-200/90 hover:border-indigo-300 hover:shadow-[0_10px_24px_-14px_rgba(79,70,229,0.28)]',
      arrowClass: 'text-slate-400 group-hover:text-indigo-600',
      onClick: () => onStartMode('flashcard'),
    },
    {
      id: 'quiz',
      title: 'Quiz & Trợ từ',
      hook: 'Từ vựng, Kanji, chia thể 2 chiều',
      stat: '1.180 câu',
      icon: ListChecks,
      iconBoxClass: 'bg-blue-100 text-blue-700 group-hover:bg-blue-600 group-hover:text-white',
      cardClass:
        'bg-white border-slate-200/90 hover:border-blue-300 hover:shadow-[0_10px_24px_-14px_rgba(37,99,235,0.28)]',
      arrowClass: 'text-slate-400 group-hover:text-blue-600',
      onClick: () => onStartMode('quiz'),
    },
    {
      id: 'scramble',
      title: 'Ghép câu',
      hook: 'Xếp cụm từ theo 3 mức dễ–khó',
      stat: '50 bài',
      icon: PenTool,
      iconBoxClass: 'bg-amber-100 text-amber-700 group-hover:bg-amber-500 group-hover:text-white',
      cardClass:
        'bg-white border-slate-200/90 hover:border-amber-300 hover:shadow-[0_10px_24px_-14px_rgba(217,119,6,0.28)]',
      arrowClass: 'text-slate-400 group-hover:text-amber-600',
      onClick: () => onStartMode('scramble'),
    },
    {
      id: 'matching',
      title: 'Nối từ',
      hook: 'Bấm giờ nối nhanh Nhật – Việt',
      stat: 'Tốc độ',
      icon: Puzzle,
      iconBoxClass: 'bg-violet-100 text-violet-700 group-hover:bg-violet-600 group-hover:text-white',
      cardClass:
        'bg-white border-slate-200/90 hover:border-violet-300 hover:shadow-[0_10px_24px_-14px_rgba(124,58,237,0.28)]',
      arrowClass: 'text-slate-400 group-hover:text-violet-600',
      onClick: () => onStartMode('matching'),
    },
    {
      id: 'memory',
      title: 'Lật hình',
      hook: 'Ghép cặp Kanji – Hiragana',
      stat: 'Trí nhớ',
      icon: Grid2x2,
      iconBoxClass: 'bg-fuchsia-100 text-fuchsia-700 group-hover:bg-fuchsia-600 group-hover:text-white',
      cardClass:
        'bg-white border-slate-200/90 hover:border-fuchsia-300 hover:shadow-[0_10px_24px_-14px_rgba(192,38,211,0.26)]',
      arrowClass: 'text-slate-400 group-hover:text-fuchsia-600',
      onClick: () => onStartMode('memory'),
    },
    {
      id: 'list',
      title: 'Từ điển & NP',
      hook: 'Tra không dấu, Romaji, Kanji',
      stat: 'Tức thì',
      icon: BookOpen,
      iconBoxClass: 'bg-cyan-100 text-cyan-700 group-hover:bg-cyan-600 group-hover:text-white',
      cardClass:
        'bg-white border-slate-200/90 hover:border-cyan-300 hover:shadow-[0_10px_24px_-14px_rgba(8,145,178,0.28)]',
      arrowClass: 'text-slate-400 group-hover:text-cyan-600',
      onClick: () => onStartMode('list'),
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Modern Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#0F2440] via-[#1E3A5F] to-[#2563EB] text-white shadow-[0_16px_38px_-18px_rgba(30,58,95,0.5)]">
        {/* Blended right-side visual on tablet/desktop */}
        {!heroError && (
          <div className="hidden md:block absolute inset-y-0 right-0 w-[38%] lg:w-[40%] pointer-events-none">
            <img
              src={HERO_IMAGE_PATH}
              alt="Góc học tiếng Nhật hiện đại của Kaze Academy"
              referrerPolicy="no-referrer"
              onError={() => setHeroError(true)}
              className="w-full h-full object-cover opacity-80"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#1E3A5F] via-[#1E3A5F]/55 to-transparent" />
          </div>
        )}

        <div className="relative z-10 p-5 sm:px-7 sm:py-6 flex flex-col gap-4 max-w-3xl">
          <div className="space-y-1.5">
            <p className="text-[11px] sm:text-xs font-semibold text-sky-200 tracking-wide">
              Kaze Academy · Minna no Nihongo N5 &amp; N4
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight tracking-tight text-balance">
              Học tiếng Nhật hiện đại, nghe nói tự tin hơn
            </h1>
          </div>

          {/* Primary action row */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onStartMode('flashcard')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#1E3A5F] hover:bg-sky-50 text-sm font-bold shadow-[0_6px_18px_-6px_rgba(15,23,42,0.45)] transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#1E3A5F]"
            >
              <span>
                {knownCount > 0 ? `Tiếp tục Bài ${currentLessonId}` : `Bắt đầu Bài ${currentLessonId}`}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onStartMode('listening', 'shadowing')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 hover:from-rose-400 hover:to-orange-400 text-white text-sm font-bold shadow-[0_6px_18px_-6px_rgba(244,63,94,0.55)] transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200"
            >
              <Mic className="w-4 h-4" />
              <span>Shadowing</span>
            </button>

            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-white text-sm font-semibold border border-white/15 backdrop-blur-sm transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>Tra từ</span>
            </button>
          </div>

          {/* Slim inline progress strip */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-sky-100/90">
            <span className="tabular-nums font-medium">
              Bài {currentLessonId} ({lessonInfo?.level})
            </span>
            <span aria-hidden="true" className="text-white/30">·</span>
            <div className="inline-flex items-center gap-2">
              <div className="w-20 sm:w-28 h-1.5 rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-300 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="tabular-nums font-semibold text-white">
                {knownCount}/{totalVocabCount.toLocaleString('vi-VN')} từ ({progressPct}%)
              </span>
            </div>
            {srsDueCount > 0 && (
              <>
                <span aria-hidden="true" className="text-white/30">·</span>
                <button
                  type="button"
                  onClick={() => onStartMode('srs')}
                  className="tabular-nums font-semibold text-amber-200 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  {srsDueCount} SRS cần ôn
                </button>
              </>
            )}
            {starredCount > 0 && (
              <>
                <span aria-hidden="true" className="text-white/30">·</span>
                <button
                  type="button"
                  onClick={onOpenStarred}
                  className="inline-flex items-center gap-1 tabular-nums font-semibold text-white hover:text-sky-200 cursor-pointer"
                >
                  <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
                  <span>{starredCount} từ khó</span>
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Compact Today's Mission Strip (directly ties SRS due queue + daily streak) */}
      <section
        aria-label="Nhiệm vụ hôm nay"
        className={`rounded-2xl border px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 shadow-sm ${
          dailyMission.status === 'due'
            ? 'bg-gradient-to-r from-amber-50/90 via-white to-rose-50/60 border-amber-200/90'
            : dailyMission.status === 'done'
              ? 'bg-gradient-to-r from-emerald-50/90 via-white to-teal-50/60 border-emerald-200/90'
              : 'bg-white border-slate-200/90'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0">
          <div
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold tabular-nums shrink-0 ${
              dailyMission.streakDays > 0
                ? 'bg-amber-100 text-amber-800'
                : 'bg-slate-100 text-slate-500'
            }`}
            title="Số ngày liên tiếp bạn hoàn thành nhiệm vụ học"
          >
            <Flame
              className={`w-3.5 h-3.5 ${
                dailyMission.streakDays > 0 ? 'text-orange-500 fill-orange-400' : 'text-slate-400'
              }`}
            />
            <span>{dailyMission.streakDays} ngày</span>
          </div>

          <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm">
            {dailyMission.status === 'done' ? (
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Hoàn thành nhiệm vụ hôm nay!</span>
              </span>
            ) : dailyMission.status === 'due' ? (
              <span className="font-bold text-slate-900">
                Nhiệm vụ hôm nay:{' '}
                <span className="text-[#D9534F] tabular-nums">
                  {dailyMission.dueNow} thẻ SRS đến hạn
                </span>
              </span>
            ) : dailyMission.status === 'empty' ? (
              <span className="font-bold text-slate-800">
                Nhiệm vụ hôm nay: làm{' '}
                <span className="text-[#1E3A5F] tabular-nums">{dailyMission.dailyGoal} câu</span>{' '}
                hoặc nạp từ vào SRS
              </span>
            ) : (
              <span className="font-bold text-slate-800">
                Hôm nay hết thẻ SRS · luyện thêm{' '}
                <span className="text-[#1E3A5F] tabular-nums">{remainingPractice} lượt</span>
              </span>
            )}
          </div>

          <div className="inline-flex items-center gap-2 shrink-0">
            <div className="w-20 sm:w-24 h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  dailyMission.status === 'done'
                    ? 'bg-emerald-500'
                    : dailyMission.status === 'due'
                      ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                      : 'bg-gradient-to-r from-[#1E3A5F] to-blue-500'
                }`}
                style={{ width: `${dailyMission.status === 'done' ? 100 : missionPct}%` }}
              />
            </div>
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              {dailyMission.status === 'due'
                ? `${dailyMission.srsReviewedToday}/${dailyMission.srsTargetTotal}`
                : dailyMission.status === 'done'
                  ? `${dailyMission.reviewedToday} lượt`
                  : `${dailyMission.reviewedToday}/${dailyMission.dailyGoal}`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {dailyMission.status === 'due' ? (
            <button
              type="button"
              onClick={() => onStartMode('srs')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#D9534F] hover:bg-red-600 text-white text-xs font-bold shadow-sm transition active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <span>Ôn SRS ngay ({dailyMission.dueNow})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : dailyMission.status === 'done' ? (
            <button
              type="button"
              onClick={() => onStartMode('srs')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1 px-3.5 py-1.5 rounded-xl border border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-700 text-xs font-bold transition active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <span>Xem Sổ SRS</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onStartMode('quiz')}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-bold transition active:scale-[0.98] whitespace-nowrap cursor-pointer"
              >
                <span>Luyện {remainingPractice} câu</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              {dailyMission.status === 'empty' && (
                <button
                  type="button"
                  onClick={() => onStartMode('srs')}
                  className="inline-flex items-center justify-center px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[#1E3A5F] text-xs font-bold transition whitespace-nowrap cursor-pointer"
                >
                  Nạp SRS
                </button>
              )}
            </>
          )}
        </div>
      </section>

      {/* Above-the-fold Bento Launcher Grid */}
      <section aria-labelledby="launcher-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 id="launcher-heading" className="text-sm font-bold text-[#1E3A5F]">
            Điểm nổi bật &amp; Chế độ luyện tập
          </h2>
          <span className="text-xs text-gray-500 tabular-nums">
            50 bài · 2.010 từ · 500 câu
          </span>
        </div>

        {/* Row 1: 3 Flagship Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {standoutLaunchers.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`group text-left rounded-2xl border p-4 flex items-center justify-between gap-3 transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${item.cardClass}`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${item.iconBoxClass}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <h3 className="text-[15px] font-bold text-slate-900 truncate">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-600 leading-snug mt-0.5 line-clamp-2">
                      {item.hook}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-500 mt-1.5 tabular-nums">
                      {item.stat}
                    </p>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors duration-150 ${item.arrowClass}`}
                >
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </button>
            );
          })}
        </div>

        {/* Row 2: 6 Compact Modern Launcher Buttons */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3">
          {compactLaunchers.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`group text-left rounded-2xl border p-3.5 sm:p-4 flex items-center gap-3 transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${item.cardClass}`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors duration-150 ${item.iconBoxClass}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {item.title}
                    </h3>
                    <ArrowRight
                      aria-hidden="true"
                      className={`w-3.5 h-3.5 shrink-0 transition-all duration-150 group-hover:translate-x-0.5 ${item.arrowClass}`}
                    />
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-500 truncate mt-0.5">
                    {item.hook}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact Horizontal FAQ Row (keeps scroll minimal & matches SEO JSON-LD) */}
      <section aria-labelledby="faq-heading" className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
        <h2 id="faq-heading" className="sr-only">
          Câu hỏi thường gặp về Kaze Academy
        </h2>
        <details className="group bg-white border border-slate-200/80 rounded-xl px-4 py-3 hover:border-slate-300 transition-colors">
          <summary className="list-none flex items-center justify-between gap-2 text-xs font-bold text-[#1E3A5F] cursor-pointer">
            <span>Shadowing hoạt động thế nào?</span>
            <span className="text-[10px] text-slate-400 transition-transform group-open:rotate-180">
              ▼
            </span>
          </summary>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            Nghe từng cụm hoặc cả câu (0.65×–1.1×), tự lặp 1–3× hoặc vô hạn, ẩn hiện Kanji/nghĩa và ghi âm giọng đọc để so sánh.
          </p>
        </details>

        <details className="group bg-white border border-slate-200/80 rounded-xl px-4 py-3 hover:border-slate-300 transition-colors">
          <summary className="list-none flex items-center justify-between gap-2 text-xs font-bold text-[#1E3A5F] cursor-pointer">
            <span>Sổ lỗi sai có xóa tay được không?</span>
            <span className="text-[10px] text-slate-400 transition-transform group-open:rotate-180">
              ▼
            </span>
          </summary>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            Không. Mọi câu sai tự lưu vào sổ và chỉ gỡ khi bạn trả lời đúng liên tiếp 3 lần ở 3 phiên ôn tách biệt.
          </p>
        </details>

        <details className="group bg-white border border-slate-200/80 rounded-xl px-4 py-3 hover:border-slate-300 transition-colors">
          <summary className="list-none flex items-center justify-between gap-2 text-xs font-bold text-[#1E3A5F] cursor-pointer">
            <span>Có đọc đúng trợ từ は, へ, を?</span>
            <span className="text-[10px] text-slate-400 transition-transform group-open:rotate-180">
              ▼
            </span>
          </summary>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            Có. Hệ thống chuẩn hóa phát âm trợ từ sang わ, え, お mà vẫn giữ nguyên các từ vựng thường như へや, はは.
          </p>
        </details>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 px-0.5 pb-1">
        <span>© {new Date().getFullYear()} Kaze Academy</span>
        <span>Minna no Nihongo N5 &amp; N4 · Tự học tương tác</span>
      </footer>
    </div>
  );
}
