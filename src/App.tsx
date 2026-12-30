import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Home } from 'lucide-react';
import { FlashcardMode } from './components/FlashcardMode';
import { HomePage } from './components/HomePage';
import { ListGrammarMode } from './components/ListGrammarMode';
import { ListeningMode } from './components/ListeningMode';
import { MatchingMode } from './components/MatchingMode';
import { MemoryMode } from './components/MemoryMode';
import { QuizMode } from './components/QuizMode';
import { ScrambleMode } from './components/ScrambleMode';
import { SrsNotebookMode } from './components/SrsNotebookMode';
import { ALL_LESSON_IDS, DATA } from './data/minnaData';
import type {
  ActiveVocabItem,
  LevelFilter,
  ListeningType,
  SearchScope,
  StudyMode,
  StudyScope,
} from './types';
import { makeVocabKey } from './types';
import { speak, stopAllAudio } from './utils/audio';
import { getDailyMissionStats, getNotebookStats } from './utils/srs';
import { searchVocabInLessons } from './utils/vocabSearch';

const STAR_KEY = 'minna_v8_starred';
const KNOWN_KEY = 'minna_v8_known';
const RANGE_KEY = 'minna_v9_review_range';

function loadRangeState(): { scope: StudyScope; from: number; to: number } {
  try {
    const raw = localStorage.getItem(RANGE_KEY);
    if (!raw) return { scope: 'lesson', from: 1, to: 5 };
    const parsed = JSON.parse(raw);
    const scope: StudyScope = parsed?.scope === 'range' ? 'range' : 'lesson';
    const from = Math.min(50, Math.max(1, Number(parsed?.from) || 1));
    const to = Math.min(50, Math.max(from, Number(parsed?.to) || Math.min(50, from + 4)));
    return { scope, from, to };
  } catch {
    return { scope: 'lesson', from: 1, to: 5 };
  }
}

function loadSetFromStorage(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

const DESKTOP_TABS: { id: StudyMode; label: string }[] = [
  { id: 'home', label: 'Trang chủ' },
  { id: 'flashcard', label: 'Flashcard' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'listening', label: 'Nghe & Shadowing' },
  { id: 'matching', label: 'Nối từ' },
  { id: 'scramble', label: 'Ghép câu' },
  { id: 'memory', label: 'Lật hình' },
  { id: 'srs', label: 'SRS & Lỗi sai' },
  { id: 'list', label: 'Từ vựng & NP' },
];

const MOBILE_TABS: { id: StudyMode; icon: string; label: string }[] = [
  { id: 'flashcard', icon: '🎴', label: 'Thẻ' },
  { id: 'quiz', icon: '✅', label: 'Quiz' },
  { id: 'listening', icon: '🎧', label: 'Nghe' },
  { id: 'matching', icon: '🧩', label: 'Nối' },
  { id: 'scramble', icon: '✍️', label: 'Ghép' },
  { id: 'memory', icon: '🃏', label: 'Lật' },
  { id: 'srs', icon: '🧠', label: 'SRS' },
  { id: 'list', icon: '📖', label: 'Từ/NP' },
];

export default function App() {
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [starredMode, setStarredMode] = useState(false);
  const [lessonId, setLessonId] = useState('1');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<SearchScope>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [mode, setMode] = useState<StudyMode>('home');
  const [listeningInitialType, setListeningInitialType] = useState<ListeningType | undefined>(undefined);
  const [listeningInitialTick, setListeningInitialTick] = useState(0);
  const [fcIndex, setFcIndex] = useState(0);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [starred, setStarred] = useState<Set<string>>(() => loadSetFromStorage(STAR_KEY));
  const [known, setKnown] = useState<Set<string>>(() => loadSetFromStorage(KNOWN_KEY));
  const [initialRange] = useState(loadRangeState);
  const [studyScope, setStudyScope] = useState<StudyScope>(initialRange.scope);
  const [rangeFrom, setRangeFrom] = useState<number>(initialRange.from);
  const [rangeTo, setRangeTo] = useState<number>(initialRange.to);
  const [notebookTick, setNotebookTick] = useState(0);

  const totalVocabCount = useMemo(
    () => ALL_LESSON_IDS.reduce((sum, id) => sum + (DATA[id]?.vocab.length || 0), 0),
    []
  );

  // Dynamic SEO canonical URL, og:url, and per-view document title
  useEffect(() => {
    const modeTitles: Record<StudyMode, string> = {
      home: 'Kaze Academy – Học Tiếng Nhật N5 & N4 (50 Bài)',
      flashcard: `Flashcard Bài ${lessonId} | Kaze Academy`,
      quiz: `Quiz Ngữ Pháp & Từ Vựng | Kaze Academy`,
      listening: `Luyện Nghe & Shadowing | Kaze Academy`,
      matching: `Game Nối Từ Nhật–Việt | Kaze Academy`,
      scramble: `Ghép Câu Tiếng Nhật | Kaze Academy`,
      memory: `Game Lật Hình Kanji | Kaze Academy`,
      srs: `Sổ Lỗi Sai & SRS Tự Động | Kaze Academy`,
      list: `Từ Vựng & Ngữ Pháp 50 Bài | Kaze Academy`,
    };
    document.title = modeTitles[mode] || modeTitles.home;

    const canonicalUrl = window.location.origin + window.location.pathname;
    let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    let ogUrlMeta = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrlMeta) {
      ogUrlMeta = document.createElement('meta');
      ogUrlMeta.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrlMeta);
    }
    ogUrlMeta.setAttribute('content', canonicalUrl);
  }, [mode, lessonId]);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  const handleNotebookChange = () => {
    setNotebookTick((t) => t + 1);
  };

  const srsStats = useMemo(() => getNotebookStats(), [notebookTick]);
  const dailyMission = useMemo(() => getDailyMissionStats(), [notebookTick]);

  useEffect(() => {
    try {
      localStorage.setItem(
        RANGE_KEY,
        JSON.stringify({ scope: studyScope, from: rangeFrom, to: rangeTo })
      );
    } catch {
      // ignore storage errors
    }
  }, [studyScope, rangeFrom, rangeTo]);

  useEffect(() => {
    try {
      localStorage.setItem(STAR_KEY, JSON.stringify([...starred]));
    } catch {
      // ignore storage errors
    }
  }, [starred]);

  useEffect(() => {
    try {
      localStorage.setItem(KNOWN_KEY, JSON.stringify([...known]));
    } catch {
      // ignore storage errors
    }
  }, [known]);

  const filteredLessonIds = useMemo(() => {
    if (levelFilter === 'N5') return ALL_LESSON_IDS.filter((id) => Number(id) <= 25);
    if (levelFilter === 'N4') return ALL_LESSON_IDS.filter((id) => Number(id) >= 26);
    return ALL_LESSON_IDS;
  }, [levelFilter]);

  const currentLessonId = filteredLessonIds.includes(lessonId)
    ? lessonId
    : filteredLessonIds[0] || '1';
  const currentLesson = DATA[currentLessonId];

  const isRangeActive = !starredMode && studyScope === 'range';

  const activeLessonIds = useMemo<string[]>(() => {
    if (starredMode) {
      const idsWithStar = new Set<string>();
      ALL_LESSON_IDS.forEach((id) => {
        DATA[id].vocab.forEach((v) => {
          if (starred.has(makeVocabKey(id, v))) idsWithStar.add(id);
        });
      });
      return idsWithStar.size > 0 ? ALL_LESSON_IDS.filter((id) => idsWithStar.has(id)) : [currentLessonId];
    }
    if (studyScope === 'range') {
      const start = Math.min(rangeFrom, rangeTo);
      const end = Math.max(rangeFrom, rangeTo);
      return ALL_LESSON_IDS.filter((id) => {
        const n = Number(id);
        return n >= start && n <= end;
      });
    }
    return [currentLessonId];
  }, [starredMode, starred, studyScope, rangeFrom, rangeTo, currentLessonId]);

  const activeVocab = useMemo<ActiveVocabItem[]>(() => {
    let list: ActiveVocabItem[] = [];
    if (starredMode) {
      ALL_LESSON_IDS.forEach((id) => {
        DATA[id].vocab.forEach((v) => {
          const key = makeVocabKey(id, v);
          if (starred.has(key)) list.push({ id, v, key });
        });
      });
    } else if (studyScope === 'range') {
      activeLessonIds.forEach((id) => {
        DATA[id].vocab.forEach((v) => {
          list.push({ id, v, key: makeVocabKey(id, v) });
        });
      });
    } else {
      const l = DATA[currentLessonId];
      list = l.vocab.map((v) => ({ id: currentLessonId, v, key: makeVocabKey(currentLessonId, v) }));
    }
    return list;
  }, [starredMode, starred, studyScope, activeLessonIds, currentLessonId]);

  const trimmedSearch = searchQuery.trim();

  const searchResults = useMemo<ActiveVocabItem[]>(() => {
    if (!trimmedSearch) return [];
    const targetLessonIds =
      searchScope === 'all' ? ALL_LESSON_IDS : activeLessonIds;
    return searchVocabInLessons(trimmedSearch, targetLessonIds);
  }, [trimmedSearch, searchScope, activeLessonIds]);

  const allLessonsSearchCount = useMemo<number>(() => {
    if (!trimmedSearch || searchScope === 'all') return searchResults.length;
    return searchVocabInLessons(trimmedSearch, ALL_LESSON_IDS).length;
  }, [trimmedSearch, searchScope, searchResults.length]);

  const listVocab = useMemo<ActiveVocabItem[]>(() => {
    if (trimmedSearch) return searchResults;
    return activeVocab;
  }, [trimmedSearch, searchResults, activeVocab]);

  const rangeLabel =
    rangeFrom === rangeTo ? `Bài ${rangeFrom}` : `Bài ${rangeFrom}–${rangeTo}`;

  const gameResetKey = `${levelFilter}|${starredMode}|${studyScope}|${rangeFrom}-${rangeTo}|${currentLessonId}`;

  const handleSetLevelFilter = (lvl: LevelFilter) => {
    setLevelFilter(lvl);
    setStarredMode(false);
    const nextIds =
      lvl === 'N5'
        ? ALL_LESSON_IDS.filter((id) => Number(id) <= 25)
        : lvl === 'N4'
          ? ALL_LESSON_IDS.filter((id) => Number(id) >= 26)
          : ALL_LESSON_IDS;
    if (!nextIds.includes(currentLessonId) && nextIds.length > 0) {
      setLessonId(nextIds[0]);
    }
    setFcIndex(0);
  };

  const handleToggleStarredMode = () => {
    setStarredMode((prev) => !prev);
    setFcIndex(0);
  };

  const handleChangeLesson = (id: string) => {
    setLessonId(id);
    setStudyScope('lesson');
    setStarredMode(false);
    setFcIndex(0);
  };

  const applyRangePreset = (from: number, to: number) => {
    setStudyScope('range');
    setStarredMode(false);
    setRangeFrom(from);
    setRangeTo(to);
    setFcIndex(0);
  };

  const handlePrevLesson = () => {
    const idx = filteredLessonIds.indexOf(currentLessonId);
    if (idx > 0) handleChangeLesson(filteredLessonIds[idx - 1]);
  };

  const handleNextLesson = () => {
    const idx = filteredLessonIds.indexOf(currentLessonId);
    if (idx !== -1 && idx < filteredLessonIds.length - 1) {
      handleChangeLesson(filteredLessonIds[idx + 1]);
    }
  };

  const handleSwitchMode = (nextMode: StudyMode, targetListeningType?: ListeningType) => {
    stopAllAudio();
    if (nextMode === 'listening' && targetListeningType) {
      setListeningInitialType(targetListeningType);
      setListeningInitialTick((t) => t + 1);
    }
    setMode(nextMode);
    if (nextMode === 'home' || nextMode === 'srs') {
      setNotebookTick((t) => t + 1);
    }
    if (nextMode === 'home') {
      setMobileFiltersOpen(false);
    }
  };

  const handleToggleStar = (key: string) => {
    setStarred((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleToggleKnown = (key: string) => {
    setKnown((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Header */}
      <header className="bg-white border-b border-[#E7E2DA] sticky top-0 z-40 shadow-sm">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 py-2 sm:py-3 space-y-0 md:space-y-3">
          {/* Brand + Mobile Quick Action + Desktop Level Filter */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleSwitchMode('home')}
              className="flex items-center gap-2.5 sm:gap-3 min-w-0 text-left cursor-pointer shrink-0"
              title="Về Trang chủ Kaze Academy"
            >
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#1E3A5F] text-white flex items-center justify-center font-black jp-font text-base shadow-sm shrink-0">
                風
              </div>
              <span className="text-[15px] sm:text-lg font-extrabold text-[#1E3A5F] tracking-tight whitespace-nowrap shrink-0">
                Kaze Academy{' '}
                <span
                  className={`${
                    mode === 'home' ? 'inline' : 'hidden sm:inline'
                  } font-bold text-[#2563EB]`}
                >
                  - N5 &amp; N4
                </span>
              </span>
            </button>

            {/* Mobile Quick Action Buttons */}
            <div className="flex md:hidden items-center gap-1.5 shrink-0">
              {mode !== 'home' && (
                <button
                  type="button"
                  onClick={() => handleSwitchMode('home')}
                  title="Về Trang chủ"
                  aria-label="Về Trang chủ"
                  className="w-9 h-9 rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] text-[#1E3A5F] hover:bg-[#1E3A5F] hover:text-white flex items-center justify-center shrink-0 active:scale-95 transition"
                >
                  <Home className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (mode === 'home') {
                    handleSwitchMode('list');
                  }
                  setMobileFiltersOpen(true);
                  setSearchOpen(true);
                  window.setTimeout(() => searchInputRef.current?.focus(), 60);
                }}
                title="Tìm kiếm từ vựng"
                aria-label="Tìm kiếm từ vựng"
                className={`w-9 h-9 rounded-xl border text-sm font-bold flex items-center justify-center active:scale-95 transition ${
                  trimmedSearch
                    ? 'bg-blue-50 border-blue-300 text-[#1E3A5F]'
                    : 'bg-[#FAF8F5] border-[#E7E2DA] text-gray-600'
                }`}
              >
                🔍
              </button>
              <button
                type="button"
                onClick={() => {
                  handleToggleStarredMode();
                  if (mode === 'home') setMode('flashcard');
                }}
                title="Ôn từ khó"
                aria-label="Ôn từ khó"
                className={`w-9 h-9 rounded-xl border text-xs font-extrabold flex items-center justify-center active:scale-95 transition ${
                  starredMode
                    ? 'bg-[#D9534F] border-[#D9534F] text-white'
                    : 'bg-red-50 border-red-100 text-[#D9534F]'
                }`}
              >
                ★
              </button>
              {mode !== 'home' && (
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 h-9 rounded-xl bg-[#1E3A5F] text-white text-xs font-bold shadow-sm whitespace-nowrap active:scale-95 transition"
                >
                  <span>Bài {currentLessonId}</span>
                  <span className="text-[9px]">{mobileFiltersOpen ? '▲' : '▼'}</span>
                </button>
              )}
            </div>

            {/* Desktop Level filter tabs */}
            <div className="hidden md:flex flex-wrap items-center gap-1.5 bg-[#FAF8F5] p-1 rounded-xl border border-[#E7E2DA]">
              <button
                type="button"
                onClick={() => handleSetLevelFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  levelFilter === 'all' && !starredMode
                    ? 'bg-[#1E3A5F] text-white'
                    : 'text-gray-600 hover:bg-white'
                }`}
              >
                Tất cả (50 bài)
              </button>
              <button
                type="button"
                onClick={() => handleSetLevelFilter('N5')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  levelFilter === 'N5' && !starredMode
                    ? 'bg-[#1E3A5F] text-white'
                    : 'text-gray-600 hover:bg-white'
                }`}
              >
                N5 (Bài 1–25)
              </button>
              <button
                type="button"
                onClick={() => handleSetLevelFilter('N4')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  levelFilter === 'N4' && !starredMode
                    ? 'bg-[#1E3A5F] text-white'
                    : 'text-gray-600 hover:bg-white'
                }`}
              >
                N4 (Bài 26–50)
              </button>
              <button
                type="button"
                onClick={handleToggleStarredMode}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition border border-transparent cursor-pointer ${
                  starredMode
                    ? 'bg-[#D9534F] text-white'
                    : 'text-[#D9534F] hover:bg-red-50'
                }`}
              >
                ★ Từ khó ({starred.size})
              </button>
            </div>
          </div>

          {/* Collapsible Controls Panel (shown inside study modes, hidden on Home cover) */}
          <div
            className={`${
              mode === 'home'
                ? 'hidden'
                : mobileFiltersOpen
                  ? 'block'
                  : 'hidden md:block'
            } space-y-2.5 pt-2.5 pb-1 md:py-0 mt-2 md:mt-0 border-t md:border-t-0 border-[#E7E2DA] bg-white max-h-[75vh] overflow-y-auto md:max-h-none md:overflow-visible`}
          >
            {/* Mobile Level filter tabs */}
            <div className="flex md:hidden flex-wrap items-center gap-1.5 bg-[#FAF8F5] p-1 rounded-xl border border-[#E7E2DA]">
              <button
                type="button"
                onClick={() => handleSetLevelFilter('all')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  levelFilter === 'all' && !starredMode
                    ? 'bg-white text-[#1E3A5F] shadow-sm'
                    : 'text-gray-600 hover:bg-white'
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => handleSetLevelFilter('N5')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  levelFilter === 'N5' && !starredMode
                    ? 'bg-white text-[#1E3A5F] shadow-sm'
                    : 'text-gray-600 hover:bg-white'
                }`}
              >
                N5
              </button>
              <button
                type="button"
                onClick={() => handleSetLevelFilter('N4')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  levelFilter === 'N4' && !starredMode
                    ? 'bg-white text-[#1E3A5F] shadow-sm'
                    : 'text-gray-600 hover:bg-white'
                }`}
              >
                N4
              </button>
              <button
                type="button"
                onClick={() => {
                  handleToggleStarredMode();
                  setMobileFiltersOpen(false);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ml-auto ${
                  starredMode ? 'bg-[#D9534F] text-white' : 'text-[#D9534F] hover:bg-red-50'
                }`}
              >
                ★ Từ khó ({starred.size})
              </button>
            </div>

            {/* Lesson Selector / Range Selector + Search Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 flex-1 min-w-0">
                {/* Scope toggle: 1 bài vs Trộn nhiều bài */}
                <div className="grid grid-cols-2 sm:flex items-center gap-1 bg-[#FAF8F5] p-1 rounded-xl border border-[#E7E2DA] sm:shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setStudyScope('lesson');
                      setStarredMode(false);
                      setFcIndex(0);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      studyScope === 'lesson' && !starredMode
                        ? 'bg-[#1E3A5F] text-white shadow-sm'
                        : 'text-gray-600 hover:bg-white'
                    }`}
                  >
                    1 bài
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStudyScope('range');
                      setStarredMode(false);
                      setFcIndex(0);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      studyScope === 'range' && !starredMode
                        ? 'bg-[#D9534F] text-white shadow-sm'
                        : 'text-gray-600 hover:bg-white'
                    }`}
                  >
                    🔀 Trộn bài
                  </button>
                </div>

                {studyScope === 'range' && !starredMode ? (
                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 flex-1 min-w-0">
                    <div className="grid grid-cols-2 sm:flex items-center gap-1.5">
                      <label className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[11px] font-bold text-gray-500 shrink-0">Từ</span>
                        <select
                          value={rangeFrom}
                          onChange={(e) => {
                            const nextFrom = Number(e.target.value);
                            setRangeFrom(nextFrom);
                            if (nextFrom > rangeTo) setRangeTo(nextFrom);
                            setFcIndex(0);
                          }}
                          className="flex-1 min-w-0 w-full px-2.5 py-2 rounded-xl border border-[#E7E2DA] bg-white text-[#1E3A5F] font-bold text-xs focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20"
                        >
                          {ALL_LESSON_IDS.map((id) => (
                            <option key={id} value={Number(id)}>
                              Bài {id} ({DATA[id].level})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[11px] font-bold text-gray-500 shrink-0">Đến</span>
                        <select
                          value={rangeTo}
                          onChange={(e) => {
                            const nextTo = Number(e.target.value);
                            setRangeTo(nextTo);
                            if (nextTo < rangeFrom) setRangeFrom(nextTo);
                            setFcIndex(0);
                          }}
                          className="flex-1 min-w-0 w-full px-2.5 py-2 rounded-xl border border-[#E7E2DA] bg-white text-[#1E3A5F] font-bold text-xs focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20"
                        >
                          {ALL_LESSON_IDS.map((id) => (
                            <option key={id} value={Number(id)}>
                              Bài {id} ({DATA[id].level})
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="grid grid-cols-5 sm:flex sm:flex-wrap items-center gap-1">
                      {[
                        { label: '1–5', from: 1, to: 5 },
                        { label: '1–10', from: 1, to: 10 },
                        { label: 'N5', from: 1, to: 25 },
                        { label: 'N4', from: 26, to: 50 },
                        { label: '1–50', from: 1, to: 50 },
                      ].map((p) => {
                        const active = rangeFrom === p.from && rangeTo === p.to;
                        return (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => applyRangePreset(p.from, p.to)}
                            className={`px-2 py-1.5 sm:py-1 rounded-lg text-[11px] sm:text-[10px] font-bold border transition cursor-pointer ${
                              active
                                ? 'bg-[#D9534F] border-[#D9534F] text-white'
                                : 'bg-[#FAF8F5] border-[#E7E2DA] text-gray-600 hover:bg-white'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 w-full sm:flex-1 sm:min-w-[260px]">
                    <button
                      type="button"
                      onClick={handlePrevLesson}
                      title="Bài trước"
                      className="w-10 h-10 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] hover:bg-gray-100 text-[#1E3A5F] font-bold text-sm transition shrink-0 flex items-center justify-center cursor-pointer"
                    >
                      ←
                    </button>
                    <select
                      value={currentLessonId}
                      onChange={(e) => handleChangeLesson(e.target.value)}
                      className="flex-1 min-w-0 h-10 sm:h-auto px-3 py-2 rounded-xl border border-[#E7E2DA] bg-white text-[#1E3A5F] font-semibold text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 truncate"
                    >
                      {filteredLessonIds.map((id) => {
                        const l = DATA[id];
                        return (
                          <option key={id} value={id}>
                            [{l.level}] {l.title} ({l.vocab.length} từ • {l.grammar.length} NP)
                          </option>
                        );
                      })}
                    </select>
                    <button
                      type="button"
                      onClick={handleNextLesson}
                      title="Bài tiếp theo"
                      className="w-10 h-10 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] hover:bg-gray-100 text-[#1E3A5F] font-bold text-sm transition shrink-0 flex items-center justify-center cursor-pointer"
                    >
                      →
                    </button>
                    <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#1E3A5F]/5 text-[#1E3A5F] text-xs font-bold whitespace-nowrap border border-[#1E3A5F]/15 shrink-0">
                      {currentLesson.vocab.length} từ • {currentLesson.grammar.length} NP
                    </span>
                  </div>
                )}
              </div>

              {/* Search input + instant results dropdown */}
              <div ref={searchContainerRef} className="relative w-full lg:w-80 shrink-0">
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onFocus={() => {
                    if (trimmedSearch) setSearchOpen(true);
                  }}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSearchQuery(next);
                    setSearchOpen(Boolean(next.trim()));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setSearchQuery('');
                      setSearchOpen(false);
                    } else if (e.key === 'Enter' && trimmedSearch) {
                      setMode('list');
                      setSearchOpen(false);
                      setMobileFiltersOpen(false);
                    }
                  }}
                  placeholder="Tìm: Việt / Romaji / Kana / Kanji..."
                  className={`w-full pl-9 py-2 rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 ${
                    searchQuery ? 'pr-[5.75rem]' : 'pr-[4.5rem]'
                  }`}
                />
                <span className="absolute left-3 top-2.5 text-gray-400 text-sm pointer-events-none">
                  🔍
                </span>

                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                      searchInputRef.current?.focus();
                    }}
                    title="Xóa tìm kiếm"
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-[3.85rem] top-1.5 w-6 h-6 rounded-full bg-gray-200/80 hover:bg-gray-300 text-gray-600 text-xs font-bold flex items-center justify-center cursor-pointer"
                  >
                    ✕
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSearchScope((prev) => (prev === 'lesson' ? 'all' : 'lesson'));
                    if (trimmedSearch) setSearchOpen(true);
                  }}
                  title="Đổi phạm vi tìm kiếm"
                  className="absolute right-2 top-1.5 px-2 py-1 rounded-lg bg-white border border-[#E7E2DA] text-[10px] font-bold text-[#1E3A5F] hover:bg-gray-50 cursor-pointer whitespace-nowrap"
                >
                  {searchScope === 'all' ? '50 bài' : 'Bài này'}
                </button>

                {/* Instant search results dropdown */}
                {searchOpen && trimmedSearch && (
                  <div className="mt-1.5 md:absolute md:right-0 md:top-full md:w-[26rem] bg-white rounded-xl border border-[#E7E2DA] shadow-xl z-50 overflow-hidden">
                    <div className="px-3 py-2 bg-[#FAF8F5] border-b border-[#E7E2DA] flex items-center justify-between gap-2 text-[11px] font-bold">
                      <span className="text-[#1E3A5F]">
                        {searchResults.length > 0
                          ? `Tìm thấy ${searchResults.length} từ`
                          : 'Không tìm thấy kết quả'}
                        <span className="text-gray-400 font-semibold ml-1">
                          ({searchScope === 'all' ? 'cả 50 bài' : isRangeActive ? rangeLabel : `Bài ${currentLessonId}`})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setSearchOpen(false)}
                        className="text-gray-400 hover:text-gray-700 cursor-pointer"
                      >
                        Đóng ✕
                      </button>
                    </div>

                    {searchResults.length === 0 ? (
                      <div className="p-3.5 text-center space-y-2">
                        <p className="text-xs text-gray-500">
                          Không có từ khớp với &quot;<strong>{trimmedSearch}</strong>&quot;.
                        </p>
                        {searchScope === 'lesson' && allLessonsSearchCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => setSearchScope('all')}
                            className="px-3 py-1.5 rounded-lg bg-[#1E3A5F] text-white text-xs font-bold hover:bg-[#162C49] cursor-pointer"
                          >
                            Tìm trong cả 50 bài ({allLessonsSearchCount} từ)
                          </button>
                        ) : (
                          <p className="text-[11px] text-gray-400">
                            Thử gõ tiếng Việt có/không dấu, Romaji (vd: sensei), Kana hoặc Kanji.
                          </p>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="max-h-72 overflow-y-auto divide-y divide-[#F0ECE4]">
                          {searchResults.slice(0, 12).map((item, i) => {
                            const [jp, kanji, vi] = item.v;
                            const isS = starred.has(item.key);
                            return (
                              <div
                                key={`${item.key}-${i}`}
                                className="px-3 py-2 hover:bg-[#FAF8F5] transition flex items-center justify-between gap-2"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleChangeLesson(item.id);
                                    setMode('list');
                                    setSearchQuery('');
                                    setSearchOpen(false);
                                    setMobileFiltersOpen(false);
                                  }}
                                  className="min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                    <span className="jp-font text-sm font-bold text-[#1E3A5F]">
                                      {jp}
                                    </span>
                                    {kanji && kanji !== jp && (
                                      <span className="jp-font text-xs font-semibold text-gray-500">
                                        {kanji}
                                      </span>
                                    )}
                                    <span className="px-1.5 py-0.2 rounded bg-[#1E3A5F]/10 text-[#1E3A5F] text-[10px] font-bold">
                                      B{item.id}
                                    </span>
                                  </div>
                                  <div className="text-xs text-gray-700 truncate mt-0.5">
                                    {vi}
                                  </div>
                                </button>
                                <div className="shrink-0 flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => speak(jp)}
                                    title="Nghe phát âm"
                                    className="w-7 h-7 rounded-lg bg-[#1E3A5F]/5 hover:bg-[#1E3A5F]/15 text-[#1E3A5F] text-xs flex items-center justify-center cursor-pointer"
                                  >
                                    🔊
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleStar(item.key)}
                                    title="Đánh dấu từ khó"
                                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm cursor-pointer ${
                                      isS ? 'text-[#D9534F]' : 'text-gray-300 hover:text-[#D9534F]'
                                    }`}
                                  >
                                    {isS ? '★' : '☆'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setMode('list');
                            setSearchOpen(false);
                            setMobileFiltersOpen(false);
                          }}
                          className="w-full py-2 px-3 bg-[#FAF8F5] border-t border-[#E7E2DA] text-xs font-bold text-[#1E3A5F] hover:bg-[#1E3A5F]/10 transition cursor-pointer"
                        >
                          {searchResults.length > 12
                            ? `Xem tất cả ${searchResults.length} kết quả trong Danh sách →`
                            : 'Mở trong mục Danh sách →'}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Mobile Done button to collapse panel cleanly */}
            <div className="md:hidden pt-1">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="w-full py-2.5 rounded-xl bg-[#1E3A5F] text-white text-xs font-bold shadow-sm active:scale-[0.99] transition"
              >
                Xong &amp; Đóng ▲
              </button>
            </div>
          </div>

          {/* Desktop Study Mode Tabs */}
          <nav
            aria-label="Chế độ học tập"
            className="hidden md:flex items-center gap-1 overflow-x-auto hide-scrollbar pt-0.5"
          >
            {DESKTOP_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSwitchMode(t.id)}
                className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                  mode === t.id
                    ? 'bg-[#1E3A5F] text-white shadow-sm'
                    : 'text-gray-600 hover:bg-[#FAF8F5] hover:text-[#1E3A5F]'
                }`}
              >
                <span>{t.label}</span>
                {t.id === 'srs' && srsStats.dueNow > 0 && (
                  <span className="min-w-[1.2rem] h-4.5 px-1.5 rounded-full bg-[#D9534F] text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                    {srsStats.dueNow > 99 ? '99+' : srsStats.dueNow}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md border-t border-[#E7E2DA] shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="grid grid-cols-8 gap-0.5 px-0.5 py-1.5">
          {MOBILE_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => handleSwitchMode(t.id)}
              className={
                mode === t.id
                  ? 'relative flex flex-col items-center justify-center py-1 rounded-xl text-[#1E3A5F] bg-[#1E3A5F]/10 font-bold transition'
                  : 'relative flex flex-col items-center justify-center py-1 rounded-xl text-gray-500 font-semibold transition'
              }
            >
              <span className="text-base leading-none mb-0.5">{t.icon}</span>
              <span className="text-[9px] leading-tight whitespace-nowrap">{t.label}</span>
              {t.id === 'srs' && srsStats.dueNow > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[0.95rem] h-[0.95rem] px-0.5 rounded-full bg-[#D9534F] text-white text-[8px] font-black leading-none flex items-center justify-center">
                  {srsStats.dueNow > 99 ? '99+' : srsStats.dueNow}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {/* Main Workspace */}
      <main
        className={`flex-1 max-w-6xl w-full mx-auto px-3 sm:px-4 pb-24 md:pb-6 ${
          mode === 'home' ? 'pt-3 sm:pt-4' : 'pt-3 sm:pt-5'
        }`}
      >
        {/* Sub-page Top Bar with Back to Home Button */}
        {mode !== 'home' && (
          <div className="flex mb-3 sm:mb-5 px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-white border border-[#E7E2DA] flex-wrap items-center justify-between gap-2 text-xs font-medium text-gray-600">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => handleSwitchMode('home')}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#1E3A5F] text-[#1E3A5F] hover:text-white border border-[#E7E2DA] hover:border-[#1E3A5F] text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Trang chủ</span>
              </button>
              <span aria-hidden="true" className="hidden sm:inline-block w-px h-4 bg-[#E7E2DA]" />
              <span
                className={`px-2 py-0.5 rounded-md font-bold text-white shrink-0 ${
                  starredMode || isRangeActive
                    ? 'bg-[#D9534F]'
                    : currentLesson.level === 'N5'
                      ? 'bg-[#1E3A5F]'
                      : 'bg-[#D9534F]'
                }`}
              >
                {starredMode ? '★' : isRangeActive ? '🔀' : currentLesson.level}
              </span>
              <span className="font-bold text-[#1E3A5F] text-xs sm:text-sm truncate">
                {starredMode
                  ? 'Từ khó (50 bài)'
                  : isRangeActive
                    ? `Ôn ${rangeLabel} (${activeLessonIds.length} bài)`
                    : currentLesson.title}
              </span>
            </div>
            <div className="hidden sm:block text-gray-500 tabular-nums shrink-0">
              {starredMode
                ? `Tìm thấy ${activeVocab.length} từ khó`
                : mode === 'list' && trimmedSearch
                  ? `Kết quả tìm kiếm: ${listVocab.length} từ (${
                      searchScope === 'all' ? 'cả 50 bài' : isRangeActive ? rangeLabel : `Bài ${currentLessonId}`
                    })`
                  : isRangeActive
                    ? `${activeVocab.length} từ vựng & ngữ pháp từ ${activeLessonIds.length} bài`
                    : `${currentLesson.vocab.length} từ vựng & ${currentLesson.grammar.length} điểm ngữ pháp`}
            </div>
          </div>
        )}

        {mode === 'home' && (
          <HomePage
            currentLessonId={currentLessonId}
            totalVocabCount={totalVocabCount}
            knownCount={known.size}
            starredCount={starred.size}
            srsDueCount={srsStats.dueNow}
            srsTotalCount={srsStats.totalSrs}
            dailyMission={dailyMission}
            onStartMode={(nextMode, targetListeningType) =>
              handleSwitchMode(nextMode, targetListeningType)
            }
            onOpenStarred={() => {
              setStarredMode(true);
              setFcIndex(0);
              handleSwitchMode('flashcard');
            }}
            onOpenSearch={() => {
              handleSwitchMode('list');
              setSearchScope('all');
              window.setTimeout(() => {
                setSearchOpen(true);
                searchInputRef.current?.focus();
              }, 80);
            }}
          />
        )}

        {mode === 'flashcard' && (
          <FlashcardMode
            activeVocab={activeVocab}
            fcIndex={fcIndex}
            setFcIndex={setFcIndex}
            starred={starred}
            known={known}
            onToggleStar={handleToggleStar}
            onToggleKnown={handleToggleKnown}
          />
        )}

        {mode === 'quiz' && (
          <QuizMode
            lessonId={currentLessonId}
            lessonIds={activeLessonIds}
            isRangeMode={isRangeActive}
            activeVocab={activeVocab}
            resetKey={gameResetKey}
            onNotebookChange={handleNotebookChange}
          />
        )}

        {mode === 'listening' && (
          <ListeningMode
            lessonId={currentLessonId}
            lessonIds={activeLessonIds}
            isRangeMode={isRangeActive}
            activeVocab={activeVocab}
            resetKey={gameResetKey}
            initialType={listeningInitialType}
            initialTypeTick={listeningInitialTick}
            onNotebookChange={handleNotebookChange}
          />
        )}

        {mode === 'matching' && <MatchingMode activeVocab={activeVocab} resetKey={gameResetKey} />}

        {mode === 'scramble' && (
          <ScrambleMode
            lessonId={currentLessonId}
            lessonIds={activeLessonIds}
            isRangeMode={isRangeActive}
            onNotebookChange={handleNotebookChange}
          />
        )}

        {mode === 'memory' && <MemoryMode activeVocab={activeVocab} resetKey={gameResetKey} />}

        {mode === 'srs' && (
          <SrsNotebookMode
            activeVocab={activeVocab}
            scopeLabel={
              starredMode
                ? 'Từ khó'
                : isRangeActive
                  ? rangeLabel
                  : `Bài ${currentLessonId}`
            }
            notebookTick={notebookTick}
            onNotebookChange={handleNotebookChange}
          />
        )}

        {mode === 'list' && (
          <ListGrammarMode
            lessonId={currentLessonId}
            activeVocab={listVocab}
            starredMode={starredMode}
            searchScope={searchScope}
            starred={starred}
            onToggleStar={handleToggleStar}
          />
        )}
      </main>
    </div>
  );
}
