import { useEffect, useState } from 'react';
import {
  Apple,
  Bath,
  Bed,
  Beer,
  Bike,
  Bird,
  BookOpen,
  Building2,
  Bus,
  Cake,
  Calendar,
  Camera,
  Car,
  Cat,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CloudRain,
  Coffee,
  Coins,
  Compass,
  Dog,
  DoorOpen,
  Droplets,
  Egg,
  Film,
  Fish,
  Flower2,
  Gift,
  Glasses,
  Globe,
  Hash,
  Heart,
  Home,
  Hospital,
  KeyRound,
  Lamp,
  Landmark,
  Laptop,
  Mail,
  Map,
  MessageCircle,
  Moon,
  Mountain,
  Music,
  NotebookPen,
  PenLine,
  Pill,
  Plane,
  PlaneTakeoff,
  Armchair,
  Scissors,
  Shirt,
  ShoppingBag,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Star,
  Store,
  Sun,
  Tag,
  Thermometer,
  Ticket,
  TrainFront,
  Trees,
  Tv,
  Umbrella,
  UserRound,
  Users,
  Utensils,
  Volume2,
  Wallet,
  Watch,
  Wind,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { DATA } from '../data/minnaData';
import type { ActiveVocabItem } from '../types';
import { speak } from '../utils/audio';
import {
  classifyVocabType,
  getConcreteVisual,
  type ConcreteIconKey,
  type ConcreteVisualInfo,
  type VocabPosKind,
} from '../utils/vocabVisual';

interface FlashcardModeProps {
  activeVocab: ActiveVocabItem[];
  fcIndex: number;
  setFcIndex: (idx: number) => void;
  starred: Set<string>;
  known: Set<string>;
  onToggleStar: (key: string) => void;
  onToggleKnown: (key: string) => void;
}

const CONCRETE_ICON_MAP: Record<ConcreteIconKey, LucideIcon> = {
  book: BookOpen,
  notebook: NotebookPen,
  pen: PenLine,
  bag: ShoppingBag,
  umbrella: Umbrella,
  watch: Watch,
  phone: MessageCircle,
  laptop: Laptop,
  camera: Camera,
  tv: Tv,
  car: Car,
  train: TrainFront,
  plane: Plane,
  bike: Bike,
  ship: Compass,
  bus: Bus,
  home: Home,
  building: Building2,
  school: Landmark,
  hospital: Hospital,
  bank: Landmark,
  store: Store,
  coffee: Coffee,
  utensils: Utensils,
  apple: Apple,
  beer: Beer,
  cake: Cake,
  water: Droplets,
  fish: Fish,
  egg: Egg,
  sun: Sun,
  cloud: Cloud,
  rain: CloudRain,
  snow: Snowflake,
  wind: Wind,
  moon: Moon,
  mountain: Mountain,
  tree: Trees,
  flower: Flower2,
  shirt: Shirt,
  glasses: Glasses,
  key: KeyRound,
  wallet: Wallet,
  mail: Mail,
  gift: Gift,
  music: Music,
  film: Film,
  map: Map,
  clock: Clock,
  calendar: Calendar,
  heart: Heart,
  bed: Bed,
  lamp: Lamp,
  chair: Armchair,
  door: DoorOpen,
  bath: Bath,
  scissors: Scissors,
  pill: Pill,
  thermometer: Thermometer,
  cat: Cat,
  dog: Dog,
  bird: Bird,
  person: UserRound,
  users: Users,
  'plane-takeoff': PlaneTakeoff,
  ticket: Ticket,
  coin: Coins,
  compass: Compass,
  globe: Globe,
};

const VISUAL_THEME_CLASSES: Record<ConcreteVisualInfo['theme'], string> = {
  sky: 'bg-sky-50 text-sky-700 border-sky-200/80',
  amber: 'bg-amber-50 text-amber-700 border-amber-200/80',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  rose: 'bg-rose-50 text-rose-700 border-rose-200/80',
  indigo: 'bg-[#1E3A5F]/8 text-[#1E3A5F] border-[#1E3A5F]/15',
  stone: 'bg-stone-100 text-stone-700 border-stone-200/80',
};

const POS_ICON_MAP: Record<VocabPosKind, LucideIcon> = {
  verb: Zap,
  'adj-i': Sparkles,
  'adj-na': SlidersHorizontal,
  affix: Hash,
  phrase: MessageCircle,
  adverb: Compass,
  noun: Tag,
};

const POS_TEXT_CLASS: Record<VocabPosKind, string> = {
  verb: 'text-[#D9534F]',
  'adj-i': 'text-amber-700',
  'adj-na': 'text-emerald-700',
  affix: 'text-stone-600',
  phrase: 'text-sky-700',
  adverb: 'text-indigo-700',
  noun: 'text-[#1E3A5F]',
};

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
          <p className="text-sm">Hãy thử tắt bộ lọc &quot;Từ khó&quot; hoặc chọn bài khác.</p>
        </div>
      </div>
    );
  }

  const [jp, kanji, vi, note] = item.v;
  const isStarred = starred.has(item.key);
  const isKnown = known.has(item.key);
  const pos = classifyVocabType(jp, kanji, vi, note);
  const PosIcon = POS_ICON_MAP[pos.kind];
  const visual = getConcreteVisual(jp, kanji);
  const VisualIcon = visual ? CONCRETE_ICON_MAP[visual.icon] : null;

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
        className="card-scene h-[300px] sm:h-[370px] w-full cursor-pointer mb-3 sm:mb-5"
        onClick={() => setIsFlipped((prev) => !prev)}
      >
        <div className={`card-inner ${isFlipped ? 'is-flipped' : ''}`}>
          {/* Front: intentionally clean, no spoiler icons */}
          <div className="card-face flex flex-col items-center justify-center p-5 sm:p-8 text-center">
            <span className="absolute top-3.5 left-4 sm:top-5 sm:left-5 text-xs font-semibold text-gray-400">
              Bài {item.id} · {DATA[item.id]?.level}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                speak(jp);
              }}
              aria-label="Nghe phát âm"
              className="absolute top-3 right-3 sm:top-4 sm:right-4 px-3 py-1.5 rounded-lg bg-[#1E3A5F]/5 hover:bg-[#1E3A5F]/10 text-[#1E3A5F] text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Nghe</span>
            </button>
            <div className="jp-font text-4xl sm:text-5xl font-black text-[#1E3A5F] mb-2 sm:mb-3 break-words leading-tight">
              {kanji || jp}
            </div>
            <div className="jp-font text-lg sm:text-xl font-semibold text-[#D9534F]">
              {kanji && kanji !== jp ? jp : ''}
            </div>
            <p className="text-[11px] sm:text-xs text-gray-400 mt-5 sm:mt-6 font-medium">
              Bấm vào thẻ hoặc nhấn Space để lật xem nghĩa
            </p>
          </div>

          {/* Back: part-of-speech icon + selective concrete visual + note */}
          <div className="card-face card-back flex flex-col items-center justify-center p-5 sm:p-8 text-center">
            <div className={`inline-flex items-center gap-1.5 text-xs font-semibold mb-3 ${POS_TEXT_CLASS[pos.kind]}`}>
              <PosIcon className="w-3.5 h-3.5" />
              <span>{pos.label}</span>
              {visual && (
                <>
                  <span aria-hidden="true" className="text-gray-300">·</span>
                  <span className="text-gray-500 font-medium">{visual.categoryLabel}</span>
                </>
              )}
            </div>

            {visual && VisualIcon && (
              <div
                aria-hidden="true"
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border flex items-center justify-center mb-3 ${VISUAL_THEME_CLASSES[visual.theme]}`}
              >
                <VisualIcon className="w-6 h-6 sm:w-7 sm:h-7 stroke-[1.9]" />
              </div>
            )}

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
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speak(jp);
                }}
                aria-label="Nghe lại"
                className="p-1 rounded-md text-[#1E3A5F]/70 hover:text-[#1E3A5F] hover:bg-[#1E3A5F]/10 transition cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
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
            className="inline-flex items-center gap-1 px-3.5 py-2.5 sm:py-2 rounded-xl border border-[#E7E2DA] hover:bg-[#FAF8F5] text-sm font-bold text-[#1E3A5F] transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Trước</span>
          </button>
          <span className="px-2 sm:px-3 text-sm font-extrabold text-[#1E3A5F] min-w-[60px] text-center tabular-nums">
            {safeIndex + 1} / {activeVocab.length}
          </span>
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-1 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-sm font-bold text-white transition cursor-pointer"
          >
            <span>Tiếp</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto justify-center">
          <button
            type="button"
            onClick={() => onToggleKnown(item.key)}
            className={
              isKnown
                ? 'flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold transition cursor-pointer'
                : 'flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold transition cursor-pointer'
            }
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isKnown ? 'Đã thuộc (Bỏ)' : 'Đã thuộc'}</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleStar(item.key)}
            className={
              isStarred
                ? 'flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#D9534F] text-white text-xs font-bold transition cursor-pointer'
                : 'flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#D9534F]/30 bg-red-50/70 text-[#D9534F] hover:bg-red-100 text-xs font-bold transition cursor-pointer'
            }
          >
            <Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-current' : ''}`} />
            <span>{isStarred ? 'Đã lưu khó' : 'Đánh dấu khó'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
