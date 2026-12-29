import { useCallback, useEffect, useRef, useState } from 'react';
import { DATA } from '../data/minnaData';
import type { ActiveVocabItem, ListSubtab, SearchScope } from '../types';
import { cleanJapaneseForSpeech, speak, speakWithGoogleTTS, stopAllAudio } from '../utils/audio';

interface ListGrammarModeProps {
  lessonId: string;
  activeVocab: ActiveVocabItem[];
  starredMode: boolean;
  searchScope: SearchScope;
  starred: Set<string>;
  onToggleStar: (key: string) => void;
}

export function ListGrammarMode({
  lessonId,
  activeVocab,
  starredMode,
  searchScope,
  starred,
  onToggleStar,
}: ListGrammarModeProps) {
  const [subtab, setSubtab] = useState<ListSubtab>('vocab');
  const [playAllActive, setPlayAllActive] = useState(false);
  const [playingIdx, setPlayingIdx] = useState<number | null>(null);

  const playActiveRef = useRef(false);
  const playIdxRef = useRef(0);
  const playTimerRef = useRef<number | null>(null);
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([]);
  const activeVocabRef = useRef(activeVocab);
  activeVocabRef.current = activeVocab;

  const stopPlayAll = useCallback(() => {
    playActiveRef.current = false;
    if (playTimerRef.current !== null) {
      window.clearTimeout(playTimerRef.current);
      playTimerRef.current = null;
    }
    stopAllAudio();
    setPlayAllActive(false);
    setPlayingIdx(null);
  }, []);

  useEffect(() => {
    return () => {
      stopPlayAll();
    };
  }, [stopPlayAll]);

  useEffect(() => {
    stopPlayAll();
  }, [lessonId, starredMode, subtab, stopPlayAll]);

  const playNextInList = useCallback(() => {
    if (!playActiveRef.current) return;
    const list = activeVocabRef.current;
    if (playIdxRef.current >= list.length) {
      stopPlayAll();
      return;
    }

    const currentIdx = playIdxRef.current;
    setPlayingIdx(currentIdx);
    const row = rowRefs.current[currentIdx];
    if (row) {
      row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    const clean = cleanJapaneseForSpeech(list[currentIdx].v[0]);
    stopAllAudio();

    const goNext = () => {
      if (!playActiveRef.current) return;
      playIdxRef.current++;
      playTimerRef.current = window.setTimeout(playNextInList, 450);
    };

    if (!clean) {
      goNext();
      return;
    }

    speakWithGoogleTTS(clean, goNext);
  }, [stopPlayAll]);

  const handleTogglePlayAll = () => {
    if (playAllActive) {
      stopPlayAll();
      return;
    }
    if (activeVocab.length === 0) return;
    playActiveRef.current = true;
    playIdxRef.current = 0;
    setPlayAllActive(true);
    playNextInList();
  };

  const grammarList = DATA[lessonId]?.grammar || [];

  return (
    <div className="bg-white rounded-2xl border border-[#E7E2DA] shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 border-b border-[#E7E2DA] bg-[#FAF8F5]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubtab('vocab')}
            className={
              subtab === 'vocab'
                ? 'px-4 py-2 rounded-xl text-sm font-bold bg-[#1E3A5F] text-white transition cursor-pointer'
                : 'px-4 py-2 rounded-xl text-sm font-bold text-gray-600 hover:bg-white transition cursor-pointer'
            }
          >
            Từ vựng ({activeVocab.length})
          </button>
          <button
            type="button"
            onClick={() => setSubtab('grammar')}
            className={
              subtab === 'grammar'
                ? 'px-4 py-2 rounded-xl text-sm font-bold bg-[#1E3A5F] text-white transition cursor-pointer'
                : 'px-4 py-2 rounded-xl text-sm font-bold text-gray-600 hover:bg-white transition cursor-pointer'
            }
          >
            Ngữ pháp ({grammarList.length})
          </button>
        </div>

        {subtab === 'vocab' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlayAll}
              className={
                playAllActive
                  ? 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D9534F] hover:bg-red-700 text-white text-xs sm:text-sm font-bold shadow-sm transition active:scale-95 cursor-pointer'
                  : 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition active:scale-95 cursor-pointer'
              }
            >
              {playAllActive ? '⏹ Dừng đọc' : '▶ Đọc cả danh sách'}
            </button>
          </div>
        )}
      </div>

      {subtab === 'vocab' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF8F5] text-xs font-bold text-gray-500 uppercase tracking-wider border-b border-[#E7E2DA]">
                <th className="px-4 py-3">Tiếng Nhật (Kana)</th>
                <th className="px-4 py-3">Kanji / Katakana</th>
                <th className="px-4 py-3">Nghĩa Tiếng Việt</th>
                <th className="px-4 py-3 hidden md:table-cell">Ghi chú</th>
                <th className="px-4 py-3 text-center w-20">Nghe</th>
                <th className="px-4 py-3 text-center w-20">Lưu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE4] text-sm">
              {activeVocab.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                    Không có từ vựng nào phù hợp.
                  </td>
                </tr>
              ) : (
                activeVocab.map((item, idx) => {
                  const [jp, kanji, vi, note] = item.v;
                  const isS = starred.has(item.key);
                  const isPlaying = playingIdx === idx;
                  return (
                    <tr
                      key={`${item.key}-${idx}`}
                      ref={(el) => {
                        rowRefs.current[idx] = el;
                      }}
                      className={
                        isPlaying
                          ? 'bg-amber-50 ring-2 ring-inset ring-amber-400 transition'
                          : 'hover:bg-[#FAF8F5] transition'
                      }
                    >
                      <td className="px-4 py-3 jp-font font-bold text-[#1E3A5F]">
                        <div>{jp}</div>
                        {(starredMode || searchScope === 'all') && (
                          <span className="md:hidden inline-block mt-0.5 px-1.5 py-0.2 rounded bg-[#1E3A5F]/10 text-[#1E3A5F] text-[10px] font-bold">
                            Bài {item.id}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 jp-font text-gray-600">{kanji || '—'}</td>
                      <td className="px-4 py-3 font-semibold text-gray-900">{vi}</td>
                      <td className="px-4 py-3 text-xs text-gray-500 hidden md:table-cell">
                        {starredMode || searchScope === 'all' ? (
                          <span>
                            <span className="font-bold text-[#1E3A5F]">Bài {item.id}</span>
                            {note ? ` • ${note}` : ''}
                          </span>
                        ) : (
                          note
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => speak(jp)}
                          className="px-2.5 py-1 rounded-lg bg-[#1E3A5F]/5 hover:bg-[#1E3A5F]/15 text-[#1E3A5F] text-xs font-bold cursor-pointer"
                        >
                          🔊
                        </button>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => onToggleStar(item.key)}
                          className={`text-lg leading-none transition cursor-pointer ${
                            isS ? 'text-[#D9534F]' : 'text-gray-300 hover:text-[#D9534F]'
                          }`}
                        >
                          {isS ? '★' : '☆'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-4 sm:p-6 space-y-4">
          {grammarList.map((g, i) => (
            <div key={i} className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E7E2DA]">
              <div className="flex items-start gap-3">
                <span className="shrink-0 w-7 h-7 rounded-lg bg-[#1E3A5F] text-white text-xs font-bold flex items-center justify-center">
                  {i + 1}
                </span>
                <div>
                  <h3 className="jp-font font-bold text-[#1E3A5F] text-base mb-1">{g[0]}</h3>
                  <p className="text-sm text-gray-700 leading-relaxed">{g[1]}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
