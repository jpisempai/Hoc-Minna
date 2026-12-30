import type { VocabTuple } from './data/minnaData';

export type LevelFilter = 'all' | 'N5' | 'N4';
export type SearchScope = 'lesson' | 'all';
export type StudyScope = 'lesson' | 'range';
export type QuizLengthOption = 10 | 20 | 30 | 'all';
export type StudyMode = 'home' | 'flashcard' | 'quiz' | 'listening' | 'matching' | 'scramble' | 'memory' | 'srs' | 'list';
export type ListSubtab = 'vocab' | 'grammar';
export type QuizDirection =
  | 'mixed'
  | 'jp-vi'
  | 'vi-jp'
  | 'kanji-hira'
  | 'hira-kanji'
  | 'particle'
  | 'grammar'
  | 'conjugation';
export type QuizInputMode = 'choice' | 'type';
export type ConjugationWordType = 'all' | 'verb' | 'adj' | 'noun';
export type ListeningType = 'word' | 'sentence' | 'shadowing';
export type ListeningAnswerMode = 'vi' | 'jp';
export type ScrambleScope = 'lesson' | 'cumulative';
export type ScrambleDifficulty = 'easy' | 'medium' | 'hard';
export type MemoryMode = 'jp-vi' | 'kanji-kana';

export interface ActiveVocabItem {
  id: string;
  v: VocabTuple;
  key: string;
}

export interface SentenceItem {
  id: string;
  vi: string;
  gp: string;
  chunks: string[];
  exp: string;
}

export function makeVocabKey(lessonId: string, v: VocabTuple): string {
  return `${lessonId}::${v[0]}`;
}
