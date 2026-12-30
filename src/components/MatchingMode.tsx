import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActiveVocabItem } from '../types';
import { speak } from '../utils/audio';

interface MatchingModeProps {
  activeVocab: ActiveVocabItem[];
  resetKey: string;
}

interface MatchTile {
  uid: number;
  pairId: number;
  text: string;
  speakText: string;
  isJp: boolean;
  matched: boolean;
}

function formatTimer(sec: number): string {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function MatchingMode({ activeVocab, resetKey }: MatchingModeProps) {
  const [tiles, setTiles] = useState<MatchTile[]>([]);
  const [totalPairs, setTotalPairs] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [moves, setMoves] = useState(0);
  const [done, setDone] = useState(0);
  const [selectedUid, setSelectedUid] = useState<number | null>(null);
  const [wrongUids, setWrongUids] = useState<number[]>([]);
  const [won, setWon] = useState(false);

  const timerRef = useRef<number | null>(null);
  const wrongTimeoutRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const initGame = useCallback(() => {
    clearTimer();
    if (wrongTimeoutRef.current !== null) {
      window.clearTimeout(wrongTimeoutRef.current);
      wrongTimeoutRef.current = null;
    }
    setSeconds(0);
    setMoves(0);
    setDone(0);
    setSelectedUid(null);
    setWrongUids([]);
    setWon(false);

    if (activeVocab.length < 2) {
      setTiles([]);
      setTotalPairs(0);
      return;
    }

    const shuffled = [...activeVocab].sort(() => Math.random() - 0.5);
    const sample: ActiveVocabItem[] = [];
    const usedJp = new Set<string>();
    const usedVi = new Set<string>();
    for (const item of shuffled) {
      if (sample.length >= 6) break;
      const jpDisp = item.v[1] || item.v[0];
      const viDisp = item.v[2].trim().toLowerCase();
      if (usedJp.has(jpDisp) || usedVi.has(viDisp)) continue;
      usedJp.add(jpDisp);
      usedVi.add(viDisp);
      sample.push(item);
    }
    if (sample.length < 2) {
      setTiles([]);
      setTotalPairs(0);
      return;
    }
    const nextTiles: MatchTile[] = [];
    let uid = 0;
    sample.forEach((item, idx) => {
      const [jp, kanji, vi] = item.v;
      nextTiles.push({ uid: uid++, pairId: idx, text: kanji || jp, speakText: jp, isJp: true, matched: false });
      nextTiles.push({ uid: uid++, pairId: idx, text: vi, speakText: '', isJp: false, matched: false });
    });
    nextTiles.sort(() => Math.random() - 0.5);

    setTiles(nextTiles);
    setTotalPairs(sample.length);

    timerRef.current = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
  }, [activeVocab]);

  useEffect(() => {
    initGame();
    return () => {
      clearTimer();
      if (wrongTimeoutRef.current !== null) {
        window.clearTimeout(wrongTimeoutRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const handleTileClick = (tile: MatchTile) => {
    if (tile.matched) return;
    if (tile.isJp && tile.speakText) speak(tile.speakText);

    if (selectedUid === null) {
      setSelectedUid(tile.uid);
      return;
    }

    if (selectedUid === tile.uid) {
      setSelectedUid(null);
      return;
    }

    const prevTile = tiles.find((t) => t.uid === selectedUid);
    setSelectedUid(null);
    if (!prevTile) return;

    setMoves((m) => m + 1);

    if (prevTile.pairId === tile.pairId && prevTile.isJp !== tile.isJp) {
      setTiles((prev) =>
        prev.map((t) => (t.uid === prevTile.uid || t.uid === tile.uid ? { ...t, matched: true } : t))
      );
      setDone((d) => {
        const nextDone = d + 1;
        if (nextDone === totalPairs) {
          clearTimer();
          setWon(true);
        }
        return nextDone;
      });
    } else {
      setWrongUids([prevTile.uid, tile.uid]);
      if (wrongTimeoutRef.current !== null) window.clearTimeout(wrongTimeoutRef.current);
      wrongTimeoutRef.current = window.setTimeout(() => {
        setWrongUids([]);
      }, 320);
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 bg-white p-3.5 rounded-2xl border border-[#E7E2DA] shadow-sm">
        <div className="flex items-center gap-4 text-sm font-bold text-[#1E3A5F]">
          <span>⏱ {formatTimer(seconds)}</span>
          <span>🎯 Lượt thử: {moves}</span>
          <span>
            ✅ Đã nối: {done}/{totalPairs || 6}
          </span>
        </div>
        <button
          type="button"
          onClick={initGame}
          className="px-4 py-2 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-bold transition cursor-pointer"
        >
          🔀 Xáo trộn bộ mới
        </button>
      </div>

      {activeVocab.length < 2 ? (
        <div className="bg-white border border-dashed border-[#E7E2DA] rounded-2xl p-8 text-center text-gray-500 text-sm">
          Cần ít nhất 2 từ vựng để chơi nối từ.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {tiles.map((tile) => {
            const isSelected = selectedUid === tile.uid;
            const isWrong = wrongUids.includes(tile.uid);
            let cls =
              'p-4 min-h-[76px] rounded-2xl border-2 font-bold shadow-sm transition break-words cursor-pointer ';
            if (tile.matched) {
              cls =
                'p-4 min-h-[76px] rounded-2xl border-2 border-emerald-500 bg-emerald-50 text-emerald-700 font-bold opacity-0 pointer-events-none transition duration-300';
            } else if (isWrong) {
              cls += 'border-[#D9534F] bg-red-50 animate-shake ';
              cls += tile.isJp ? 'jp-font text-base text-[#1E3A5F]' : 'text-sm text-gray-800';
            } else if (isSelected) {
              cls += 'border-[#1E3A5F] bg-[#1E3A5F]/10 ';
              cls += tile.isJp ? 'jp-font text-base text-[#1E3A5F]' : 'text-sm text-gray-800';
            } else {
              cls += 'border-[#E7E2DA] bg-white hover:border-[#1E3A5F] ';
              cls += tile.isJp ? 'jp-font text-base text-[#1E3A5F]' : 'text-sm text-gray-800';
            }

            return (
              <button
                key={tile.uid}
                type="button"
                disabled={tile.matched}
                onClick={() => handleTileClick(tile)}
                className={cls}
              >
                {tile.text}
              </button>
            );
          })}
        </div>
      )}

      {won && (
        <div className="mt-5 bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center">
          <p className="text-lg font-extrabold text-emerald-800 mb-1">
            🎉 Xuất sắc! Bạn đã hoàn thành!
          </p>
          <p className="text-sm text-emerald-700 mb-4">
            Hoàn thành {totalPairs} cặp trong {formatTimer(seconds)} với {moves} lượt thử.
          </p>
          <button
            type="button"
            onClick={initGame}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
          >
            Chơi lượt mới
          </button>
        </div>
      )}
    </div>
  );
}
