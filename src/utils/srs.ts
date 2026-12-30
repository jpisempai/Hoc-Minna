export type NotebookKind = 'vocab' | 'particle' | 'grammar_form' | 'grammar' | 'sentence';
export type SrsRating = 'again' | 'hard' | 'good' | 'easy';

export interface NotebookEntry {
  key: string;
  kind: NotebookKind;
  lessonId: string;
  prompt: string;
  promptRuby?: string;
  answer: string;
  meaning: string;
  clue?: string;
  explanation?: string;
  speakText?: string;
  beforeBlankRuby?: string;
  afterBlankRuby?: string;
  baseHintRuby?: string;

  // Automatic Error Notebook tracking (NO manual removal)
  inErrorBook: boolean;
  resolved: boolean;
  wrongCount: number;
  correctStreak: number;
  lastWrongAnswer?: string;
  lastErrorAt?: number;
  resolvedAt?: number;
  lastSessionId?: string;

  // SM-2 Spaced Repetition fields
  reps: number;
  intervalDays: number;
  ease: number;
  dueAt: number;
  lastReviewedAt: number;
}

export interface RecordReviewPayload {
  key: string;
  kind: NotebookKind;
  lessonId: string;
  prompt: string;
  promptRuby?: string;
  answer: string;
  meaning: string;
  clue?: string;
  explanation?: string;
  speakText?: string;
  beforeBlankRuby?: string;
  afterBlankRuby?: string;
  baseHintRuby?: string;
  wrongAnswer?: string;
  sessionId: string;
}

export interface NotebookStats {
  totalSrs: number;
  dueNow: number;
  errorActive: number;
  errorResolved: number;
}

export interface DailyMissionStats {
  dateKey: string;
  reviewedToday: number;
  srsReviewedToday: number;
  dailyGoal: number;
  streakDays: number;
  todayCompleted: boolean;
  dueNow: number;
  totalSrs: number;
  errorActive: number;
  srsTargetTotal: number;
  status: 'due' | 'done' | 'empty' | 'practice';
}

interface DailyMissionRaw {
  dateKey: string;
  reviewedToday: number;
  srsReviewedToday: number;
  dailyGoal: number;
  streakDays: number;
  lastCompletedDate: string;
  todayCompleted: boolean;
}

export const ERROR_GRADUATION_STREAK = 3;
export const DEFAULT_DAILY_GOAL = 10;
const STORAGE_KEY = 'minna_v10_srs_notebook';
const DAILY_KEY = 'minna_v11_daily_mission';
const DAY_MS = 24 * 60 * 60 * 1000;
const TEN_MIN_MS = 10 * 60 * 1000;

function toLocalDateKey(ts = Date.now()): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getYesterdayDateKey(ts = Date.now()): string {
  const d = new Date(ts);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - 1);
  return toLocalDateKey(d.getTime());
}

function loadDailyRaw(now = Date.now()): DailyMissionRaw {
  const todayKey = toLocalDateKey(now);
  const yesterdayKey = getYesterdayDateKey(now);
  const fallback: DailyMissionRaw = {
    dateKey: todayKey,
    reviewedToday: 0,
    srsReviewedToday: 0,
    dailyGoal: DEFAULT_DAILY_GOAL,
    streakDays: 0,
    lastCompletedDate: '',
    todayCompleted: false,
  };
  try {
    const raw = localStorage.getItem(DAILY_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<DailyMissionRaw>;
    const lastCompleted = typeof parsed?.lastCompletedDate === 'string' ? parsed.lastCompletedDate : '';
    const goal =
      typeof parsed?.dailyGoal === 'number' && parsed.dailyGoal >= 5 && parsed.dailyGoal <= 100
        ? Math.round(parsed.dailyGoal)
        : DEFAULT_DAILY_GOAL;
    const prevStreak = Math.max(0, Number(parsed?.streakDays) || 0);
    const activeStreak =
      lastCompleted === todayKey || lastCompleted === yesterdayKey ? prevStreak : 0;

    if (parsed?.dateKey === todayKey) {
      return {
        dateKey: todayKey,
        reviewedToday: Math.max(0, Number(parsed.reviewedToday) || 0),
        srsReviewedToday: Math.max(0, Number(parsed.srsReviewedToday) || 0),
        dailyGoal: goal,
        streakDays: activeStreak,
        lastCompletedDate: lastCompleted,
        todayCompleted: Boolean(parsed.todayCompleted),
      };
    }

    return {
      dateKey: todayKey,
      reviewedToday: 0,
      srsReviewedToday: 0,
      dailyGoal: goal,
      streakDays: activeStreak,
      lastCompletedDate: lastCompleted,
      todayCompleted: false,
    };
  } catch {
    return fallback;
  }
}

function saveDailyRaw(state: DailyMissionRaw): void {
  try {
    localStorage.setItem(DAILY_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function recordDailyActivityInternal(
  map: Record<string, NotebookEntry>,
  isSrsReview: boolean,
  now = Date.now()
): void {
  const daily = loadDailyRaw(now);
  const todayKey = toLocalDateKey(now);
  const yesterdayKey = getYesterdayDateKey(now);

  daily.reviewedToday += 1;
  if (isSrsReview) daily.srsReviewedToday += 1;

  let dueAfter = 0;
  for (const e of Object.values(map)) {
    if (e.dueAt <= now) dueAfter++;
  }

  const clearedAllDueSrs = isSrsReview && daily.srsReviewedToday > 0 && dueAfter === 0;
  const reachedPracticeGoal = daily.reviewedToday >= daily.dailyGoal;

  if (!daily.todayCompleted && (clearedAllDueSrs || reachedPracticeGoal)) {
    daily.todayCompleted = true;
    if (daily.lastCompletedDate === yesterdayKey) {
      daily.streakDays = Math.max(1, daily.streakDays + 1);
    } else if (daily.lastCompletedDate !== todayKey) {
      daily.streakDays = 1;
    }
    daily.lastCompletedDate = todayKey;
  }

  saveDailyRaw(daily);
}

export function getDailyMissionStats(now = Date.now()): DailyMissionStats {
  const daily = loadDailyRaw(now);
  const nb = getNotebookStats(now);
  const srsTargetTotal = daily.srsReviewedToday + nb.dueNow;

  let status: DailyMissionStats['status'] = 'practice';
  if (nb.dueNow > 0) {
    status = 'due';
  } else if (daily.todayCompleted) {
    status = 'done';
  } else if (nb.totalSrs === 0) {
    status = 'empty';
  }

  return {
    dateKey: daily.dateKey,
    reviewedToday: daily.reviewedToday,
    srsReviewedToday: daily.srsReviewedToday,
    dailyGoal: daily.dailyGoal,
    streakDays: daily.streakDays,
    todayCompleted: daily.todayCompleted,
    dueNow: nb.dueNow,
    totalSrs: nb.totalSrs,
    errorActive: nb.errorActive,
    srsTargetTotal,
    status,
  };
}

export function makeSessionId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function loadNotebook(): Record<string, NotebookEntry> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, NotebookEntry>;
  } catch {
    return {};
  }
}

export function saveNotebook(map: Record<string, NotebookEntry>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function computeNextSrs(
  entry: Pick<NotebookEntry, 'reps' | 'intervalDays' | 'ease'>,
  rating: SrsRating,
  now = Date.now()
): { reps: number; intervalDays: number; ease: number; dueAt: number } {
  const ease = Number.isFinite(entry.ease) ? entry.ease : 2.5;
  const reps = Math.max(0, entry.reps || 0);
  const prevInterval = Math.max(0, entry.intervalDays || 0);

  if (rating === 'again') {
    return {
      reps: 0,
      intervalDays: 0,
      ease: Math.max(1.3, Number((ease - 0.2).toFixed(2))),
      dueAt: now + TEN_MIN_MS,
    };
  }

  if (rating === 'hard') {
    const nextInterval = reps === 0 ? 1 : Math.max(1, Math.round(prevInterval * 1.2));
    return {
      reps,
      intervalDays: nextInterval,
      ease: Math.max(1.3, Number((ease - 0.15).toFixed(2))),
      dueAt: now + nextInterval * DAY_MS,
    };
  }

  if (rating === 'good') {
    const nextReps = reps + 1;
    const nextInterval =
      nextReps === 1 ? 1 : nextReps === 2 ? 3 : Math.max(4, Math.round(prevInterval * ease));
    return {
      reps: nextReps,
      intervalDays: nextInterval,
      ease: Number(ease.toFixed(2)),
      dueAt: now + nextInterval * DAY_MS,
    };
  }

  // 'easy'
  const nextReps = reps + 1;
  const nextInterval =
    nextReps === 1 ? 4 : nextReps === 2 ? 7 : Math.max(7, Math.round(prevInterval * ease * 1.3));
  return {
    reps: nextReps,
    intervalDays: nextInterval,
    ease: Number((ease + 0.15).toFixed(2)),
    dueAt: now + nextInterval * DAY_MS,
  };
}

export function previewIntervalLabel(
  entry: Pick<NotebookEntry, 'reps' | 'intervalDays' | 'ease'>,
  rating: SrsRating
): string {
  const next = computeNextSrs(entry, rating);
  if (next.intervalDays === 0) return '10 phút';
  if (next.intervalDays === 1) return '1 ngày';
  return `${next.intervalDays} ngày`;
}

export function formatDueLabel(dueAt: number, now = Date.now()): string {
  const diff = dueAt - now;
  if (diff <= 0) return 'Đến hạn ngay';
  const mins = Math.round(diff / 60000);
  if (mins < 60) return `Còn ${mins} phút`;
  const hours = Math.round(diff / (60 * 60 * 1000));
  if (hours < 24) return `Còn ${hours} giờ`;
  const days = Math.ceil(diff / DAY_MS);
  return `Còn ${days} ngày`;
}

/**
 * Record an attempt from Quiz / Listening / Scramble.
 * - Wrong answer: ALWAYS enters/returns to Sổ lỗi sai and resets correctStreak to 0.
 * - Correct answer: advances SRS; if already in Sổ lỗi sai, increments streak ONLY when
 *   answered in a separate session (or once due), graduating automatically at 3/3.
 *   Note: we only create a NEW card on wrong answers OR when already tracked so casual
 *   correct clicks don't flood the SRS queue unintentionally.
 */
export function recordAttemptResult(
  payload: RecordReviewPayload,
  isCorrect: boolean,
  now = Date.now()
): NotebookEntry | null {
  const map = loadNotebook();
  const existing = map[payload.key];

  if (!existing && isCorrect) {
    recordDailyActivityInternal(map, false, now);
    return null;
  }

  const base: NotebookEntry = existing || {
    key: payload.key,
    kind: payload.kind,
    lessonId: payload.lessonId,
    prompt: payload.prompt,
    promptRuby: payload.promptRuby,
    answer: payload.answer,
    meaning: payload.meaning,
    clue: payload.clue,
    explanation: payload.explanation,
    speakText: payload.speakText,
    beforeBlankRuby: payload.beforeBlankRuby,
    afterBlankRuby: payload.afterBlankRuby,
    baseHintRuby: payload.baseHintRuby,
    inErrorBook: false,
    resolved: false,
    wrongCount: 0,
    correctStreak: 0,
    reps: 0,
    intervalDays: 0,
    ease: 2.5,
    dueAt: now,
    lastReviewedAt: now,
  };

  // Keep snapshot fields fresh
  base.prompt = payload.prompt;
  base.promptRuby = payload.promptRuby ?? base.promptRuby;
  base.answer = payload.answer;
  base.meaning = payload.meaning;
  base.clue = payload.clue ?? base.clue;
  base.explanation = payload.explanation ?? base.explanation;
  base.speakText = payload.speakText ?? base.speakText;
  base.beforeBlankRuby = payload.beforeBlankRuby ?? base.beforeBlankRuby;
  base.afterBlankRuby = payload.afterBlankRuby ?? base.afterBlankRuby;
  base.baseHintRuby = payload.baseHintRuby ?? base.baseHintRuby;

  if (!isCorrect) {
    const nextSrs = computeNextSrs(base, 'again', now);
    base.inErrorBook = true;
    base.resolved = false;
    base.resolvedAt = undefined;
    base.wrongCount += 1;
    base.correctStreak = 0;
    base.lastWrongAnswer = payload.wrongAnswer;
    base.lastErrorAt = now;
    base.lastSessionId = payload.sessionId;
    base.reps = nextSrs.reps;
    base.intervalDays = nextSrs.intervalDays;
    base.ease = nextSrs.ease;
    base.dueAt = now; // Due immediately in Sổ lỗi sai
    base.lastReviewedAt = now;
  } else {
    const isNewSession = base.lastSessionId !== payload.sessionId;
    const nextSrs = computeNextSrs(base, 'good', now);
    base.reps = nextSrs.reps;
    base.intervalDays = nextSrs.intervalDays;
    base.ease = nextSrs.ease;
    base.dueAt = nextSrs.dueAt;
    base.lastReviewedAt = now;

    if (base.inErrorBook && !base.resolved && isNewSession) {
      base.correctStreak = Math.min(ERROR_GRADUATION_STREAK, base.correctStreak + 1);
      base.lastSessionId = payload.sessionId;
      if (base.correctStreak >= ERROR_GRADUATION_STREAK) {
        base.inErrorBook = false;
        base.resolved = true;
        base.resolvedAt = now;
      }
    }
  }

  map[base.key] = base;
  saveNotebook(map);
  recordDailyActivityInternal(map, false, now);
  return base;
}

/**
 * Rate a card inside the SRS Review tab.
 * - 'again': resets streak to 0 and keeps/puts the card in Sổ lỗi sai.
 * - 'hard': bumps interval slightly without advancing error-book graduation.
 * - 'good' / 'easy': advances SM-2 AND increments streak (+1 per distinct session).
 */
export function rateSrsEntry(
  key: string,
  rating: SrsRating,
  sessionId: string,
  now = Date.now()
): NotebookEntry | null {
  const map = loadNotebook();
  const entry = map[key];
  if (!entry) return null;

  const nextSrs = computeNextSrs(entry, rating, now);
  entry.reps = nextSrs.reps;
  entry.intervalDays = nextSrs.intervalDays;
  entry.ease = nextSrs.ease;
  entry.dueAt = nextSrs.dueAt;
  entry.lastReviewedAt = now;

  if (rating === 'again') {
    entry.inErrorBook = true;
    entry.resolved = false;
    entry.resolvedAt = undefined;
    entry.wrongCount += 1;
    entry.correctStreak = 0;
    entry.lastErrorAt = now;
    entry.lastSessionId = sessionId;
  } else if (rating === 'good' || rating === 'easy') {
    if (entry.inErrorBook && !entry.resolved) {
      if (entry.lastSessionId !== sessionId) {
        entry.correctStreak = Math.min(ERROR_GRADUATION_STREAK, entry.correctStreak + 1);
        entry.lastSessionId = sessionId;
        if (entry.correctStreak >= ERROR_GRADUATION_STREAK) {
          entry.inErrorBook = false;
          entry.resolved = true;
          entry.resolvedAt = now;
        }
      }
    } else {
      entry.lastSessionId = sessionId;
    }
  } else {
    // 'hard' — keep streak intact
    entry.lastSessionId = sessionId;
  }

  map[key] = entry;
  saveNotebook(map);
  recordDailyActivityInternal(map, true, now);
  return entry;
}

/** Enroll vocab items into SRS without marking them as errors. */
export function enrollVocabIntoSrs(
  items: {
    key: string;
    lessonId: string;
    prompt: string;
    promptRuby?: string;
    answer: string;
    meaning: string;
    speakText?: string;
  }[],
  now = Date.now()
): number {
  const map = loadNotebook();
  let added = 0;
  for (const item of items) {
    if (map[item.key]) continue;
    map[item.key] = {
      key: item.key,
      kind: 'vocab',
      lessonId: item.lessonId,
      prompt: item.prompt,
      promptRuby: item.promptRuby,
      answer: item.answer,
      meaning: item.meaning,
      speakText: item.speakText,
      inErrorBook: false,
      resolved: false,
      wrongCount: 0,
      correctStreak: 0,
      reps: 0,
      intervalDays: 0,
      ease: 2.5,
      dueAt: now,
      lastReviewedAt: 0,
    };
    added++;
  }
  if (added > 0) saveNotebook(map);
  return added;
}

export function getNotebookStats(now = Date.now()): NotebookStats {
  const entries = Object.values(loadNotebook());
  let dueNow = 0;
  let errorActive = 0;
  let errorResolved = 0;
  for (const e of entries) {
    if (e.dueAt <= now) dueNow++;
    if (e.inErrorBook && !e.resolved) errorActive++;
    if (e.resolved) errorResolved++;
  }
  return {
    totalSrs: entries.length,
    dueNow,
    errorActive,
    errorResolved,
  };
}

export function getDueQueue(now = Date.now()): NotebookEntry[] {
  return Object.values(loadNotebook())
    .filter((e) => e.dueAt <= now)
    .sort((a, b) => {
      // Prioritize active error-book items with more mistakes first, then oldest due date
      if (a.inErrorBook !== b.inErrorBook) return a.inErrorBook ? -1 : 1;
      if (a.inErrorBook && b.inErrorBook && a.wrongCount !== b.wrongCount) {
        return b.wrongCount - a.wrongCount;
      }
      return a.dueAt - b.dueAt;
    });
}

export function getActiveErrorEntries(): NotebookEntry[] {
  return Object.values(loadNotebook())
    .filter((e) => e.inErrorBook && !e.resolved)
    .sort((a, b) => (b.lastErrorAt || 0) - (a.lastErrorAt || 0));
}

export function getResolvedErrorEntries(): NotebookEntry[] {
  return Object.values(loadNotebook())
    .filter((e) => e.resolved)
    .sort((a, b) => (b.resolvedAt || 0) - (a.resolvedAt || 0));
}
