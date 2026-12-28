import { useEffect, useState } from 'react';
import { DATA } from '../data/minnaData';
import type { ActiveVocabItem } from '../types';
import { speak } from '../utils/audio';

interface FlashcardModeProps {
  activeVocab: ActiveVocabItem[];
  fcIndex: number;
  setFcIndex: (idx: number) => void;
  starred: Set<string>;
  known: Set<string>;
  onToggleStar: (key: string) => void;
  onToggleKnown: (key: string) => void;
}

export function FlashcardMode({
  activeVocab,
  fcIndex,
  setFcIndex,
  starred,
  known,
  onToggleStar,
  onToggleKnown,
}: FlashcardModeProps) {
  const [isFlipped, setIsFlipped] = useState(false);

  const safeIndex = activeVocab.length > 0 ? Math.min(fcIndex, activeVocab.length - 1) : 0;
  const item = activeVocab[safeIndex];

  useEffect(() => {
    setIsFlipped(false);
  }, [safeIndex, item?.key]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (activeVocab.length === 0) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.code === 'ArrowRight') {
        setFcIndex((safeIndex + 1) % activeVocab.length);
      } else if (e.code === 'ArrowLeft') {
        setFcIndex((safeIndex - 1 + activeVocab.length) % activeVocab.length);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeVocab.length, safeIndex, setFcIndex]);

  if (activeVocab.length === 0 || !item) {
    return (
      <div className="max-w-xl mx-auto">
        <div className="bg-white border border-dashed border-[#D6CFC2] rounded-2xl p-10 text-center text-gray-500">
          <p className="text-base font-bold text-[#1E3A5F] mb-2">Không có từ vựng nào phù hợp</p>
          <p className="text-sm">Hãy thử tắt bộ lọc &quot;Từ khó&quot; hoặc xóa từ khóa tìm kiếm.</p>
        </div>
      </div>
    );
  }

  const [jp, kanji, vi, note] = item.v;
  const isStarred = starred.has(item.key);
  const isKnown = known.has(item.key);

  const handlePrev = () => {
    setIsFlipped(false);
    setFcIndex((safeIndex - 1 + activeVocab.length) % activeVocab.length);
  };

  const handleNext = () => {
    setIsFlipped(false);
    setFcIndex((safeIndex + 1) % activeVocab.length);
  };

  return (
    <div className="max-w-xl mx-auto">
      <div
        className="card-scene h-[290px] sm:h-[360px] w-full cursor-pointer mb-3 sm:mb-5"
        onClick={() => setIsFlipped((prev) => !prev)}
      >
        <div className={`card-inner ${isFlipped ? 'is-flipped' : ''}`}>
          {/* Front */}
          <div className="card-face flex flex-col items-center justify-center p-5 sm:p-8 text-center">
            <span className="absolute top-3 left-3 sm:top-4 sm:left-4 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#FAF8F5] text-gray-500 border border-[#E7E2DA]">
              Bài {item.id} ({DATA[item.id]?.level})
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                speak(jp);
              }}
              className="absolute top-3 right-3 sm:top-4 sm:right-4 px-3 py-1.5 rounded-lg bg-[#1E3A5F]/5 hover:bg-[#1E3A5F]/10 text-[#1E3A5F] text-xs font-bold transition flex items-center gap-1 cursor-pointer"
            >
              🔊 Nghe
            </button>
            <div className="jp-font text-4xl sm:text-5xl font-black text-[#1E3A5F] mb-2 sm:mb-3 break-words leading-tight">
              {kanji || jp}
            </div>
            <div className="jp-font text-lg sm:text-xl font-semibold text-[#D9534F]">
              {kanji && kanji !== jp ? jp : ''}
            </div>
            <p className="text-[11px] sm:text-xs text-gray-400 mt-5 sm:mt-6 font-medium">
              Bấm vào thẻ để lật xem nghĩa
            </p>
          </div>

          {/* Back */}
          <div className="card-face card-back flex flex-col items-center justify-center p-5 sm:p-8 text-center">
            <span className="inline-block px-3 py-1 rounded-full bg-[#1E3A5F]/10 text-[#1E3A5F] text-xs font-bold mb-2 sm:mb-3">
              Từ vựng
            </span>
            <div className="text-2xl sm:text-3xl font-extrabold text-gray-900 mb-2 sm:mb-3 leading-snug">
              {vi}
            </div>
            {note && (
              <div className="text-sm text-gray-600 bg-[#FAF8F5] border border-[#E7E2DA] rounded-xl px-4 py-2 max-w-md w-full">
                {note}
              </div>
            )}
            <div className="mt-4 sm:mt-5 flex items-center gap-2 text-xs text-gray-400">
              <span className="jp-font font-bold text-[#1E3A5F]">
                {kanji ? `${kanji} (${jp})` : jp}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Flashcard Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 sm:p-3 rounded-2xl border border-[#E7E2DA] shadow-sm">
        <div className="flex items-center gap-1.5 flex-1 sm:flex-none justify-between sm:justify-start">
          <button
            type="button"
            onClick={handlePrev}
            className="px-4 py-2.5 sm:py-2 rounded-xl border border-[#E7E2DA] hover:bg-[#FAF8F5] text-sm font-bold text-[#1E3A5F] transition cursor-pointer"
          >
            ← Trước
          </button>
          <span className="px-2 sm:px-3 text-sm font-extrabold text-[#1E3A5F] min-w-[60px] text-center">
            {safeIndex + 1} / {activeVocab.length}
          </span>
          <button
            type="button"
            onClick={handleNext}
            className="px-4 py-2.5 sm:py-2 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-sm font-bold text-white transition cursor-pointer"
          >
            Tiếp →
          </button>
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto justify-center">
          <button
            type="button"
            onClick={() => onToggleKnown(item.key)}
            className={
              isKnown
                ? 'flex-1 sm:flex-none px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold transition cursor-pointer'
                : 'flex-1 sm:flex-none px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold transition cursor-pointer'
            }
          >
            {isKnown ? '✓ Đã thuộc (Bỏ)' : '✓ Đã thuộc'}
          </button>
          <button
            type="button"
            onClick={() => onToggleStar(item.key)}
            className={
              isStarred
                ? 'flex-1 sm:flex-none px-3 py-2 rounded-xl bg-[#D9534F] text-white text-xs font-bold transition cursor-pointer'
                : 'flex-1 sm:flex-none px-3 py-2 rounded-xl border border-[#D9534F]/30 bg-red-50/70 text-[#D9534F] hover:bg-red-100 text-xs font-bold transition cursor-pointer'
            }
          >
            {isStarred ? '★ Đã lưu khó' : '☆ Đánh dấu khó'}
          </button>
        </div>
      </div>
    </div>
  );
}
