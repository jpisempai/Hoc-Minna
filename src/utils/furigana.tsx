import React from 'react';

const RUBY_TOKEN_RE = /\{([^|{}]+)\|([^{}]+)\}/g;
const HAS_KANJI_RE = /[\u4E00-\u9FAF\u3400-\u4DBF]/;

/**
 * Strip `{Kanji|hira}` tokens down to plain Kanji (for display without ruby).
 */
export function stripRubyToKanji(text: string): string {
  return text.replace(RUBY_TOKEN_RE, '$1');
}

/**
 * Strip `{Kanji|hira}` tokens down to plain reading (for audio TTS or matching).
 */
export function stripRubyToKana(text: string): string {
  return text.replace(RUBY_TOKEN_RE, '$2');
}

interface FuriganaTextProps {
  text: string;
  showFurigana: boolean;
  className?: string;
}

/**
 * Render text containing `{Kanji|reading}` tokens as crisp `<ruby>` annotations.
 * When `showFurigana` is false, displays clean Kanji only (no reading overlay).
 */
export function FuriganaText({ text, showFurigana, className }: FuriganaTextProps) {
  if (!text) return null;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const re = new RegExp(RUBY_TOKEN_RE.source, 'g');

  while ((match = re.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const kanji = match[1];
    const reading = match[2];
    if (showFurigana) {
      nodes.push(
        <ruby key={`${match.index}-${kanji}`} className="ruby-word">
          {kanji}
          <rt>{reading}</rt>
        </ruby>
      );
    } else {
      nodes.push(kanji);
    }
    lastIndex = re.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return <span className={className}>{nodes}</span>;
}

/**
 * Convert a `(kanji, hira)` vocab pair into aligned `{Kanji|reading}` markup
 * by peeling off shared kana prefix/suffix (okurigana).
 * Example: ("食べる", "たべる") -> "{食|た}べる"
 */
export function buildVocabRubyMarkup(kanji: string, hira: string): string {
  if (!kanji || kanji === hira || !HAS_KANJI_RE.test(kanji)) {
    return hira || kanji;
  }
  if (!hira) return kanji;

  // Strip common bracket markers inside readings like `べんきょう[します]`? Keep exact if mismatch.
  let prefixLen = 0;
  while (
    prefixLen < kanji.length &&
    prefixLen < hira.length &&
    kanji[prefixLen] === hira[prefixLen]
  ) {
    prefixLen++;
  }

  let kEnd = kanji.length;
  let hEnd = hira.length;
  while (
    kEnd > prefixLen &&
    hEnd > prefixLen &&
    kanji[kEnd - 1] === hira[hEnd - 1]
  ) {
    kEnd--;
    hEnd--;
  }

  const prefix = kanji.slice(0, prefixLen);
  const kMid = kanji.slice(prefixLen, kEnd);
  const hMid = hira.slice(prefixLen, hEnd);
  const suffix = kanji.slice(kEnd);

  if (!kMid || !hMid) {
    return `{${kanji}|${hira}}`;
  }

  return `${prefix}{${kMid}|${hMid}}${suffix}`;
}
