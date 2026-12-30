import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActiveVocabItem, MemoryMode as MemMatchType } from '../types';
import { speak } from '../utils/audio';

interface MemoryModeProps {
  activeVocab: ActiveVocabItem[];
  resetKey: string;
}

interface MemCard {
  uid: number;
  pairId: number;
  text: string;
  speakText: string;
  isJp: boolean;
  flipped: boolean;
  matched: boolean;
}

function formatTimer(sec: number): string {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function MemoryMode({ activeVocab, resetKey }: MemoryModeProps) {
  const [size, setSize] = useState<6 | 8>(6);
  const [memMode, setMemMode] = useState<MemMatchType>('jp-vi');
  const [cards, setCards] = useState<MemCard[]>([]);
  const [totalPairs, setTotalPairs] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [moves, setMoves] = useState(0);
  const [done, setDone] = useState(0);
  const [won, setWon] = useState(false);

  const flippedRef = useRef<MemCard[]>([]);
  const lockedRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const flipBackTimeoutRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const initMemory = useCallback(
    (nextSize: 6 | 8, nextMode: MemMatchType) => {
      clearTimer();
      if (flipBackTimeoutRef.current !== null) {
        window.clearTimeout(flipBackTimeoutRef.current);
        flipBackTimeoutRef.current = null;
      }
      flippedRef.current = [];
      lockedRef.current = false;
      setSeconds(0);
      setMoves(0);
      setDone(0);
      setWon(false);

      let pool = activeVocab;
      if (nextMode === 'kanji-kana') {
        const withKanji = pool.filter((x) => x.v[1] && x.v[1] !== x.v[0]);
        if (withKanji.length >= 2) pool = withKanji;
      }

      if (pool.length < 2) {
        setCards([]);
        setTotalPairs(0);
        return;
      }

      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      const sample: ActiveVocabItem[] = [];
      const usedA = new Set<string>();
      const usedB = new Set<string>();
      for (const item of shuffled) {
        if (sample.length >= nextSize) break;
        const [jp, kanji, vi] = item.v;
        const isKK = nextMode === 'kanji-kana' && kanji && kanji !== jp;
        const keyA = isKK ? kanji : kanji || jp;
        const keyB = isKK ? jp : vi.trim().toLowerCase();
        if (usedA.has(keyA) || usedB.has(keyB)) continue;
        usedA.add(keyA);
        usedB.add(keyB);
        sample.push(item);
      }
      if (sample.length < 2) {
        setCards([]);
        setTotalPairs(0);
        return;
      }
      const nextCards: MemCard[] = [];
      let uid = 0;
      sample.forEach((item, idx) => {
        const [jp, kanji, vi] = item.v;
        if (nextMode === 'kanji-kana' && kanji && kanji !== jp) {
          nextCards.push({ uid: uid++, pairId: idx, text: kanji, speakText: jp, isJp: true, flipped: false, matched: false });
          nextCards.push({ uid: uid++, pairId: idx, text: jp, speakText: jp, isJp: true, flipped: false, matched: false });
        } else {
          nextCards.push({ uid: uid++, pairId: idx, text: kanji || jp, speakText: jp, isJp: true, flipped: false, matched: false });
          nextCards.push({ uid: uid++, pairId: idx, text: vi, speakText: '', isJp: false, flipped: false, matched: false });
        }
      });
      nextCards.sort(() => Math.random() - 0.5);

      setCards(nextCards);
      setTotalPairs(sample.length);

      timerRef.current = window.setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
    },
    [activeVocab]
  );

  useEffect(() => {
    initMemory(size, memMode);
    return () => {
      clearTimer();
      if (flipBackTimeoutRef.current !== null) {
        window.clearTimeout(flipBackTimeoutRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, size, memMode]);

  const handleFlip = (card: MemCard) => {
    if (lockedRef.current) return;
    if (card.flipped || card.matched) return;
    if (flippedRef.current.some((c) => c.uid === card.uid)) return;

    if (card.isJp && card.speakText) speak(card.speakText);

    setCards((prev) => prev.map((c) => (c.uid === card.uid ? { ...c, flipped: true } : c)));
    flippedRef.current = [...flippedRef.current, card];

    if (flippedRef.current.length < 2) return;

    setMoves((m) => m + 1);
    const [first, second] = flippedRef.current;

    if (first.pairId === second.pairId) {
      setCards((prev) =>
        prev.map((c) =>
          c.uid === first.uid || c.uid === second.uid ? { ...c, matched: true, flipped: true } : c
        )
      );
      flippedRef.current = [];
      setDone((d) => {
        const nextDone = d + 1;
        if (nextDone === totalPairs) {
          clearTimer();
          setWon(true);
        }
        return nextDone;
      });
    } else {
      lockedRef.current = true;
      flipBackTimeoutRef.current = window.setTimeout(() => {
        setCards((prev) =>
          prev.map((c) =>
            c.uid === first.uid || c.uid === second.uid ? { ...c, flipped: false } : c
          )
        );
        flippedRef.current = [];
        lockedRef.current = false;
      }, 700);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 bg-white p-3.5 rounded-2xl border border-[#E7E2DA] shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-[#FAF8F5] p-1 rounded-xl border border-[#E7E2DA]">
            <button
              type="button"
              onClick={() => setSize(6)}
              className={
                size === 6
                  ? 'px-2.5 py-1 rounded-lg text-xs font-bold bg-[#1E3A5F] text-white transition cursor-pointer'
                  : 'px-2.5 py-1 rounded-lg text-xs font-bold text-gray-600 hover:bg-white transition cursor-pointer'
              }
            >
              6 cặp (12 ô)
            </button>
            <button
              type="button"
              onClick={() => setSize(8)}
              className={
                size === 8
                  ? 'px-2.5 py-1 rounded-lg text-xs font-bold bg-[#1E3A5F] text-white transition cursor-pointer'
                  : 'px-2.5 py-1 rounded-lg text-xs font-bold text-gray-600 hover:bg-white transition cursor-pointer'
              }
            >
              8 cặp (16 ô)
            </button>
          </div>
          <div className="flex items-center gap-1 bg-[#FAF8F5] p-1 rounded-xl border border-[#E7E2DA]">
            <button
              type="button"
              onClick={() => setMemMode('jp-vi')}
              className={
                memMode === 'jp-vi'
                  ? 'px-2.5 py-1 rounded-lg text-xs font-bold bg-[#1E3A5F] text-white transition cursor-pointer'
                  : 'px-2.5 py-1 rounded-lg text-xs font-bold text-gray-600 hover:bg-white transition cursor-pointer'
              }
            >
              Nhật ↔ Việt
            </button>
            <button
              type="button"
              onClick={() => setMemMode('kanji-kana')}
              className={
                memMode === 'kanji-kana'
                  ? 'px-2.5 py-1 rounded-lg text-xs font-bold bg-[#1E3A5F] text-white transition cursor-pointer'
                  : 'px-2.5 py-1 rounded-lg text-xs font-bold text-gray-600 hover:bg-white transition cursor-pointer'
              }
            >
              Kanji ↔ Kana
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-bold text-[#1E3A5F]">
          <span>⏱ {formatTimer(seconds)}</span>
          <span>🔄 Lượt: {moves}</span>
          <span>
            ✅ {done}/{totalPairs}
          </span>
          <button
            type="button"
            onClick={() => initMemory(size, memMode)}
            className="px-3.5 py-1.5 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-bold transition cursor-pointer"
          >
            🔀 Chơi lại
          </button>
        </div>
      </div>

      {cards.length === 0 ? (
        <div className="bg-white border border-dashed border-[#E7E2DA] rounded-2xl p-8 text-center text-gray-500 text-sm">
          Cần ít nhất 2 từ vựng phù hợp để chơi Lật Hình Tìm Cặp.
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
          {cards.map((card, i) => (
            <button
              key={card.uid}
              type="button"
              onClick={() => handleFlip(card)}
              className="mem-scene h-24 sm:h-28 w-full focus:outline-none cursor-pointer"
            >
              <div
                className={`mem-inner ${card.flipped ? 'is-flipped' : ''} ${card.matched ? 'is-matched' : ''}`}
              >
                <div className="mem-face mem-front">
                  <span className="jp-font text-xl font-black opacity-90">？</span>
                  <span className="absolute bottom-1.5 right-2 text-[10px] opacity-60 font-bold">
                    #{i + 1}
                  </span>
                </div>
                <div
                  className={`mem-face mem-back ${
                    card.isJp
                      ? 'jp-font text-base sm:text-lg font-bold'
                      : 'text-xs sm:text-sm font-bold text-gray-800'
                  }`}
                >
                  <span className="break-words leading-snug">{card.text}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {won && (
        <div className="mt-5 bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center">
          <p className="text-lg font-extrabold text-emerald-800 mb-1">
            🎉 Chúc mừng! Bạn đã lật hết các cặp!
          </p>
          <p className="text-sm text-emerald-700 mb-4">
            Hoàn thành {totalPairs} cặp trong {formatTimer(seconds)} với {moves} lượt lật.
          </p>
          <button
            type="button"
            onClick={() => initMemory(size, memMode)}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
          >
            Chơi ván mới với bộ từ khác
          </button>
        </div>
      )}
    </div>
  );
}
