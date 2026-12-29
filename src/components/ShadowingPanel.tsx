import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DATA } from '../data/minnaData';
import type { SentenceItem } from '../types';
import { chunksToSpeechText, speakWithCallback, stopAllAudio } from '../utils/audio';
import { FuriganaText } from '../utils/furigana';
import { annotateSentenceToRuby } from '../utils/kanjiAnnotator';
import { getSentencesForLesson, getSentencesForLessons } from '../utils/scramble';

interface ShadowingPanelProps {
  lessonId: string;
  lessonIds: string[];
  isRangeMode: boolean;
  resetKey: string;
}

type ShadowPhase = 'idle' | 'playing' | 'countdown' | 'recording';
type RepeatCount = 1 | 2 | 3 | 0; // 0 = infinite loop

const FURIGANA_STORAGE_KEY = 'minna_quiz_furigana';
const SPEEDS = [0.65, 0.8, 0.95, 1.1] as const;
const REPEATS: { value: RepeatCount; label: string }[] = [
  { value: 1, label: '1×' },
  { value: 2, label: '2×' },
  { value: 3, label: '3×' },
  { value: 0, label: '∞' },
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

function estimateRepeatPauseMs(jpText: string, speed: number): number {
  const len = jpText.replace(/[。、\s]/g, '').length;
  // Give comfortable time proportional to sentence length and playback speed
  const baseSec = Math.max(2.2, Math.min(7.5, (len * 0.24) / Math.max(0.65, speed) + 0.8));
  return Math.round(baseSec * 1000);
}

export function ShadowingPanel({
  lessonId,
  lessonIds,
  isRangeMode,
  resetKey,
}: ShadowingPanelProps) {
  const sentences = useMemo<SentenceItem[]>(() => {
    const pool = isRangeMode
      ? getSentencesForLessons(lessonIds)
      : getSentencesForLesson(lessonId, 'lesson');
    return isRangeMode ? pool.slice(0, 30) : pool;
  }, [lessonId, lessonIds, isRangeMode]);

  const [idx, setIdx] = useState(0);
  const [speed, setSpeed] = useState<number>(0.9);
  const [repeatTarget, setRepeatTarget] = useState<RepeatCount>(2);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [showJapanese, setShowJapanese] = useState(true);
  const [showFurigana, setShowFurigana] = useState<boolean>(loadFuriganaPreference);
  const [showMeaning, setShowMeaning] = useState(true);
  const [showList, setShowList] = useState(false);

  const [phase, setPhase] = useState<ShadowPhase>('idle');
  const [autoRunning, setAutoRunning] = useState(false);
  const [currentPass, setCurrentPass] = useState(0);
  const [countdownPct, setCountdownPct] = useState(0);
  const [countdownSecLeft, setCountdownSecLeft] = useState(0);
  const [practicedKeys, setPracticedKeys] = useState<Set<string>>(() => new Set());
  const [activeChunkIdx, setActiveChunkIdx] = useState<number | null>(null);

  // Self-recording state
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [isPlayingRec, setIsPlayingRec] = useState(false);
  const [micError, setMicError] = useState('');

  const runTokenRef = useRef(0);
  const countdownIntervalRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recAudioRef = useRef<HTMLAudioElement | null>(null);
  const recordedUrlRef = useRef<string | null>(null);

  const autoRunningRef = useRef(autoRunning);
  autoRunningRef.current = autoRunning;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const repeatTargetRef = useRef(repeatTarget);
  repeatTargetRef.current = repeatTarget;
  const autoAdvanceRef = useRef(autoAdvance);
  autoAdvanceRef.current = autoAdvance;
  const sentencesRef = useRef(sentences);
  sentencesRef.current = sentences;
  const idxRef = useRef(idx);
  idxRef.current = idx;

  useEffect(() => {
    try {
      localStorage.setItem(FURIGANA_STORAGE_KEY, String(showFurigana));
    } catch {
      // ignore storage errors
    }
  }, [showFurigana]);

  const clearCountdown = useCallback(() => {
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setCountdownPct(0);
    setCountdownSecLeft(0);
  }, []);

  const stopRecordingPlayback = useCallback(() => {
    if (recAudioRef.current) {
      recAudioRef.current.pause();
      recAudioRef.current.currentTime = 0;
      recAudioRef.current = null;
    }
    setIsPlayingRec(false);
  }, []);

  const stopMicStream = useCallback(() => {
    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore stop errors
      }
      mediaRecorderRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const revokeRecordedUrl = useCallback(() => {
    stopRecordingPlayback();
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
    }
    setRecordedUrl(null);
  }, [stopRecordingPlayback]);

  const stopAll = useCallback(() => {
    runTokenRef.current += 1;
    autoRunningRef.current = false;
    setAutoRunning(false);
    clearCountdown();
    stopAllAudio();
    stopRecordingPlayback();
    setActiveChunkIdx(null);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      stopMicStream();
    }
    setPhase('idle');
  }, [clearCountdown, stopRecordingPlayback, stopMicStream]);

  // Reset when lesson/range scope changes
  useEffect(() => {
    stopAll();
    revokeRecordedUrl();
    setIdx(0);
    setCurrentPass(0);
    setPracticedKeys(new Set());
    setMicError('');
    setShowList(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  // Full cleanup on unmount
  useEffect(() => {
    return () => {
      runTokenRef.current += 1;
      clearCountdown();
      stopAllAudio();
      stopRecordingPlayback();
      stopMicStream();
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
        recordedUrlRef.current = null;
      }
    };
  }, [clearCountdown, stopRecordingPlayback, stopMicStream]);

  const current = sentences[idx];
  const currentKey = current ? `${current.id}::${current.chunks.join('')}` : '';
  const rubyChunks = useMemo(
    () => (current ? current.chunks.map((c) => annotateSentenceToRuby(c)) : []),
    [current]
  );

  const markPracticed = useCallback((item: SentenceItem) => {
    const key = `${item.id}::${item.chunks.join('')}`;
    setPracticedKeys((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const runShadowPass = useCallback(
    (targetIdx: number, passNum: number, token: number) => {
      const list = sentencesRef.current;
      const item = list[targetIdx];
      if (!item || runTokenRef.current !== token) return;

      clearCountdown();
      setActiveChunkIdx(null);
      setPhase('playing');
      setCurrentPass(passNum);
      markPracticed(item);

      const speechText = chunksToSpeechText(item.chunks);
      const currentSpeed = speedRef.current;

      speakWithCallback(
        speechText,
        () => {
          if (runTokenRef.current !== token) return;

          // If not in auto-loop mode, just stop cleanly after one play
          if (!autoRunningRef.current) {
            setPhase('idle');
            return;
          }

          // Start countdown pause so learner repeats out loud on beat
          const pauseMs = estimateRepeatPauseMs(item.chunks.join(''), currentSpeed);
          const startedAt = Date.now();
          setPhase('countdown');
          setCountdownPct(100);
          setCountdownSecLeft(Math.ceil(pauseMs / 1000));

          countdownIntervalRef.current = window.setInterval(() => {
            if (runTokenRef.current !== token || !autoRunningRef.current) {
              clearCountdown();
              return;
            }
            const elapsed = Date.now() - startedAt;
            const remaining = Math.max(0, pauseMs - elapsed);
            setCountdownPct((remaining / pauseMs) * 100);
            setCountdownSecLeft(Math.ceil(remaining / 1000));

            if (remaining <= 0) {
              clearCountdown();
              const targetReps = repeatTargetRef.current;
              if (targetReps === 0 || passNum < targetReps) {
                runShadowPass(targetIdx, passNum + 1, token);
              } else if (autoAdvanceRef.current && targetIdx < list.length - 1) {
                const nextIdx = targetIdx + 1;
                idxRef.current = nextIdx;
                setIdx(nextIdx);
                revokeRecordedUrl();
                setMicError('');
                runShadowPass(nextIdx, 1, token);
              } else {
                autoRunningRef.current = false;
                setAutoRunning(false);
                setPhase('idle');
              }
            }
          }, 80);
        },
        currentSpeed
      );
    },
    [clearCountdown, markPracticed, revokeRecordedUrl]
  );

  const handlePlayOnce = useCallback(() => {
    if (!current) return;
    stopRecordingPlayback();
    if (phase === 'recording') stopMicStream();
    runTokenRef.current += 1;
    const token = runTokenRef.current;
    autoRunningRef.current = false;
    setAutoRunning(false);
    setMicError('');
    runShadowPass(idxRef.current, 1, token);
  }, [current, phase, runShadowPass, stopMicStream, stopRecordingPlayback]);

  const handleToggleAutoShadow = useCallback(() => {
    if (!current) return;
    if (autoRunningRef.current) {
      stopAll();
      return;
    }
    stopRecordingPlayback();
    if (phase === 'recording') stopMicStream();
    runTokenRef.current += 1;
    const token = runTokenRef.current;
    autoRunningRef.current = true;
    setAutoRunning(true);
    setMicError('');
    runShadowPass(idxRef.current, 1, token);
  }, [current, phase, runShadowPass, stopAll, stopMicStream, stopRecordingPlayback]);

  const handlePlayChunk = (chunkText: string, cIdx: number) => {
    stopAll();
    setActiveChunkIdx(cIdx);
    setPhase('playing');
    runTokenRef.current += 1;
    const token = runTokenRef.current;
    speakWithCallback(
      chunksToSpeechText([chunkText]),
      () => {
        if (runTokenRef.current !== token) return;
        setActiveChunkIdx(null);
        setPhase('idle');
      },
      speedRef.current
    );
  };

  const handleJump = useCallback(
    (nextIdx: number) => {
      if (nextIdx < 0 || nextIdx >= sentences.length) return;
      const wasAuto = autoRunningRef.current;
      stopAll();
      revokeRecordedUrl();
      setMicError('');
      setCurrentPass(0);
      idxRef.current = nextIdx;
      setIdx(nextIdx);
      if (wasAuto) {
        runTokenRef.current += 1;
        const token = runTokenRef.current;
        autoRunningRef.current = true;
        setAutoRunning(true);
        runShadowPass(nextIdx, 1, token);
      }
    },
    [revokeRecordedUrl, runShadowPass, sentences.length, stopAll]
  );

  const handleToggleRecord = async () => {
    if (phase === 'recording') {
      stopMicStream();
      setPhase('idle');
      return;
    }

    stopAll();
    revokeRecordedUrl();
    setMicError('');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setMicError(
        'Trình duyệt hiện tại không hỗ trợ ghi âm trực tiếp. Bạn vẫn có thể nghe mẫu và đọc đuổi bình thường!'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      recChunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (recChunksRef.current.length > 0) {
          const blob = new Blob(recChunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          const url = URL.createObjectURL(blob);
          recordedUrlRef.current = url;
          setRecordedUrl(url);
          if (current) markPracticed(current);
        }
        stream.getTracks().forEach((t) => t.stop());
        if (mediaStreamRef.current === stream) mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setPhase((prev) => (prev === 'recording' ? 'idle' : prev));
      };

      recorder.start();
      setPhase('recording');
    } catch {
      setMicError(
        'Không truy cập được micro (có thể do chưa cấp quyền hoặc bị hạn chế trong khung xem). Bạn vẫn có thể luyện nghe & đọc đuổi bình thường!'
      );
      setPhase('idle');
    }
  };

  const handlePlayRecording = () => {
    if (!recordedUrl) return;
    stopAll();
    const audio = new Audio(recordedUrl);
    recAudioRef.current = audio;
    setIsPlayingRec(true);
    audio.onended = () => {
      recAudioRef.current = null;
      setIsPlayingRec(false);
    };
    audio.onerror = () => {
      recAudioRef.current = null;
      setIsPlayingRec(false);
    };
    audio.play().catch(() => {
      recAudioRef.current = null;
      setIsPlayingRec(false);
    });
  };

  // Desktop keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!current) return;
      if (e.key === ' ') {
        e.preventDefault();
        if (phase === 'playing' || phase === 'countdown' || autoRunningRef.current) {
          stopAll();
        } else {
          handlePlayOnce();
        }
      } else if (e.key.toLowerCase() === 'r') {
        handlePlayOnce();
      } else if (e.key === 'ArrowRight') {
        if (idxRef.current < sentencesRef.current.length - 1) handleJump(idxRef.current + 1);
      } else if (e.key === 'ArrowLeft') {
        if (idxRef.current > 0) handleJump(idxRef.current - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, handleJump, handlePlayOnce, phase, stopAll]);

  if (!current) {
    return (
      <div className="py-10 text-center text-gray-500 text-sm">
        Chưa có câu luyện Shadowing cho phạm vi này.
      </div>
    );
  }

  const phaseMeta: Record<ShadowPhase, { label: string; cls: string }> = {
    idle: { label: 'Sẵn sàng', cls: 'bg-[#FAF8F5] text-gray-500 border-[#E7E2DA]' },
    playing: {
      label: activeChunkIdx !== null ? 'Đang phát cụm từ...' : 'Đang phát giọng mẫu...',
      cls: 'bg-blue-50 text-[#1E3A5F] border-blue-200',
    },
    countdown: {
      label: `Đến lượt bạn đọc theo (${countdownSecLeft}s)`,
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    recording: {
      label: 'Đang ghi âm giọng bạn...',
      cls: 'bg-red-50 text-[#D9534F] border-red-200 animate-pulse',
    },
  };

  return (
    <div className="space-y-3.5">
      {/* Progress strip */}
      <div className="w-full h-1.5 bg-[#FAF8F5] rounded-full overflow-hidden border border-[#E7E2DA]/60">
        <div
          className="h-full bg-[#1E3A5F] transition-all duration-300"
          style={{ width: `${((idx + 1) / sentences.length) * 100}%` }}
        />
      </div>

      {/* Main Shadowing Card */}
      <div className="rounded-2xl bg-[#FAF8F5] border border-[#E7E2DA] p-4 sm:p-6 space-y-3.5">
        {/* Top meta */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-gray-500">
              Câu {idx + 1} / {sentences.length}
            </span>
            <span className="text-gray-300">•</span>
            <span className="text-[#1E3A5F]">
              Bài {current.id} ({DATA[current.id]?.level})
            </span>
            {currentPass > 0 && (autoRunning || phase === 'playing') && (
              <span className="px-2 py-0.5 rounded-md bg-white border border-[#E7E2DA] text-[10px] text-[#1E3A5F]">
                Lượt {currentPass}
                {repeatTarget > 0 ? `/${repeatTarget}` : ''}
              </span>
            )}
          </div>
          <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${phaseMeta[phase].cls}`}>
            {phaseMeta[phase].label}
          </span>
        </div>

        {/* Visual countdown bar during repeat beat */}
        {phase === 'countdown' && (
          <div className="w-full h-2 rounded-full bg-emerald-100 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-[width] duration-75"
              style={{ width: `${countdownPct}%` }}
            />
          </div>
        )}

        {/* Sentence Display */}
        <div className="text-center py-2 space-y-2">
          {showJapanese ? (
            <div className="jp-font text-xl sm:text-2xl font-black text-[#1E3A5F] leading-loose flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1">
              {rubyChunks.map((rc, i) => (
                <button
                  key={`${currentKey}-chunk-${i}`}
                  type="button"
                  onClick={() => handlePlayChunk(current.chunks[i], i)}
                  title="Bấm để nghe riêng cụm này"
                  className={`rounded-lg px-1 transition cursor-pointer ${
                    activeChunkIdx === i
                      ? 'bg-[#1E3A5F] text-white'
                      : 'hover:bg-white hover:shadow-sm'
                  }`}
                >
                  <FuriganaText text={rc} showFurigana={showFurigana} />
                </button>
              ))}
            </div>
          ) : (
            <div className="py-4 px-3 rounded-xl bg-white border border-dashed border-[#D6CFC2] text-xs font-semibold text-gray-500">
              Chữ Nhật đang ẩn để luyện nghe &amp; nhại mù — bấm nút <strong>Chữ Nhật</strong> bên dưới để hiện lại.
            </div>
          )}

          {showMeaning && (
            <div className="space-y-1">
              <div className="text-sm sm:text-base font-bold text-gray-800">{current.vi}</div>
              {current.gp && (
                <div className="text-[11px] text-gray-500 flex flex-wrap items-center justify-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-bold">
                    {current.gp}
                  </span>
                  {current.exp && <span>{current.exp}</span>}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Primary Transport Controls */}
        <div className="flex items-center justify-center gap-2 pt-1">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => handleJump(idx - 1)}
            title="Câu trước"
            className="w-11 h-11 rounded-xl bg-white border border-[#E7E2DA] text-[#1E3A5F] font-bold text-base disabled:opacity-40 hover:border-[#1E3A5F] transition cursor-pointer shrink-0"
          >
            ←
          </button>

          <button
            type="button"
            onClick={phase === 'playing' && !autoRunning ? stopAll : handlePlayOnce}
            className="flex-1 sm:flex-none sm:min-w-[140px] h-11 px-4 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white font-bold text-xs sm:text-sm shadow-sm active:scale-95 transition cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <span>{phase === 'playing' && !autoRunning ? '⏹' : '🔊'}</span>
            <span>{phase === 'playing' && !autoRunning ? 'Dừng' : 'Nghe mẫu'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleAutoShadow}
            className={`flex-1 sm:flex-none sm:min-w-[150px] h-11 px-4 rounded-xl font-bold text-xs sm:text-sm shadow-sm active:scale-95 transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
              autoRunning
                ? 'bg-[#D9534F] hover:bg-red-700 text-white'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            <span>{autoRunning ? '⏹' : '🔁'}</span>
            <span>{autoRunning ? 'Dừng lặp' : 'Tự lặp theo nhịp'}</span>
          </button>

          <button
            type="button"
            disabled={idx >= sentences.length - 1}
            onClick={() => handleJump(idx + 1)}
            title="Câu tiếp"
            className="w-11 h-11 rounded-xl bg-white border border-[#E7E2DA] text-[#1E3A5F] font-bold text-base disabled:opacity-40 hover:border-[#1E3A5F] transition cursor-pointer shrink-0"
          >
            →
          </button>
        </div>

        {/* Self-record & compare row */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleToggleRecord}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
              phase === 'recording'
                ? 'bg-[#D9534F] border-[#D9534F] text-white'
                : 'bg-white border-[#E7E2DA] text-[#1E3A5F] hover:border-[#D9534F]'
            }`}
          >
            <span>{phase === 'recording' ? '⏹' : '🎙️'}</span>
            <span>{phase === 'recording' ? 'Dừng ghi âm' : 'Ghi âm thử'}</span>
          </button>

          {recordedUrl && (
            <button
              type="button"
              onClick={isPlayingRec ? stopRecordingPlayback : handlePlayRecording}
              className="px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
            >
              <span>{isPlayingRec ? '⏹' : '▶'}</span>
              <span>{isPlayingRec ? 'Dừng nghe' : 'Nghe lại giọng mình'}</span>
            </button>
          )}
        </div>

        {micError && (
          <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs text-center leading-relaxed">
            {micError}
          </div>
        )}
      </div>

      {/* Compact Secondary Controls (speed, repeat count, visibility toggles) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
        {/* Speed */}
        <div className="flex items-center gap-1 bg-[#FAF8F5] p-1 rounded-xl border border-[#E7E2DA]">
          <span className="px-1.5 text-gray-400">Tốc độ</span>
          {SPEEDS.map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => setSpeed(sp)}
              className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                speed === sp
                  ? 'bg-[#1E3A5F] text-white'
                  : 'text-gray-600 hover:bg-white'
              }`}
            >
              {sp}×
            </button>
          ))}
        </div>

        {/* Repeat count */}
        <div className="flex items-center gap-1 bg-[#FAF8F5] p-1 rounded-xl border border-[#E7E2DA]">
          <span className="px-1.5 text-gray-400">Lặp</span>
          {REPEATS.map((r) => (
            <button
              key={r.label}
              type="button"
              onClick={() => setRepeatTarget(r.value)}
              className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                repeatTarget === r.value
                  ? 'bg-emerald-600 text-white'
                  : 'text-gray-600 hover:bg-white'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {/* Display toggles */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoAdvance((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border transition cursor-pointer ${
              autoAdvance
                ? 'bg-[#1E3A5F] border-[#1E3A5F] text-white'
                : 'bg-[#FAF8F5] border-[#E7E2DA] text-gray-600 hover:bg-white'
            }`}
          >
            Tự qua câu
          </button>
          <button
            type="button"
            onClick={() => setShowJapanese((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border transition cursor-pointer ${
              showJapanese
                ? 'bg-[#1E3A5F] border-[#1E3A5F] text-white'
                : 'bg-[#FAF8F5] border-[#E7E2DA] text-gray-600 hover:bg-white'
            }`}
          >
            Chữ Nhật
          </button>
          <button
            type="button"
            onClick={() => setShowFurigana((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border transition cursor-pointer ${
              showFurigana
                ? 'bg-[#1E3A5F] border-[#1E3A5F] text-white'
                : 'bg-[#FAF8F5] border-[#E7E2DA] text-gray-600 hover:bg-white'
            }`}
          >
            あ Furi
          </button>
          <button
            type="button"
            onClick={() => setShowMeaning((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border transition cursor-pointer ${
              showMeaning
                ? 'bg-[#1E3A5F] border-[#1E3A5F] text-white'
                : 'bg-[#FAF8F5] border-[#E7E2DA] text-gray-600 hover:bg-white'
            }`}
          >
            Nghĩa
          </button>
        </div>
      </div>

      <p className="text-[11px] text-gray-400 text-center">
        Mẹo: Bấm từng cụm từ tiếng Nhật để nghe chậm riêng cụm đó •{' '}
        <span className="hidden md:inline">Phím tắt: Space nghe/dừng • ←/→ chuyển câu • R nghe lại</span>
        <span className="md:hidden">Tắt Chữ Nhật để luyện nhại mù!</span>
      </p>

      {/* Collapsible Sentence List */}
      <div className="border-t border-[#E7E2DA] pt-2.5">
        <button
          type="button"
          onClick={() => setShowList((v) => !v)}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E7E2DA] text-xs font-bold text-[#1E3A5F] hover:bg-white transition cursor-pointer"
        >
          <span>
            Danh sách câu ({practicedKeys.size}/{sentences.length} đã luyện)
          </span>
          <span>{showList ? '▲' : '▼'}</span>
        </button>

        {showList && (
          <div className="mt-2 max-h-60 overflow-y-auto divide-y divide-[#E7E2DA] border border-[#E7E2DA] rounded-xl bg-white">
            {sentences.map((s, i) => {
              const sKey = `${s.id}::${s.chunks.join('')}`;
              const isActive = i === idx;
              const isDone = practicedKeys.has(sKey);
              return (
                <button
                  key={sKey}
                  type="button"
                  onClick={() => handleJump(i)}
                  className={`w-full text-left px-3 py-2.5 transition cursor-pointer flex items-start justify-between gap-2 ${
                    isActive ? 'bg-[#1E3A5F]/10' : 'hover:bg-[#FAF8F5]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="jp-font text-xs sm:text-sm font-bold text-[#1E3A5F] truncate">
                      {i + 1}. {s.chunks.join(' ')}
                    </div>
                    <div className="text-[11px] text-gray-500 truncate mt-0.5">{s.vi}</div>
                  </div>
                  <div className="shrink-0 flex items-center gap-1.5 text-[10px] font-bold">
                    <span className="text-gray-400">B{s.id}</span>
                    {isDone && <span className="text-emerald-600">✓</span>}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
