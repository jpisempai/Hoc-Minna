let jpVoice: SpeechSynthesisVoice | null = null;
let currentAudio: HTMLAudioElement | null = null;

function loadJapaneseVoice(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const voices = window.speechSynthesis.getVoices();
  jpVoice =
    voices.find((v) => v.lang.replace('_', '-').toLowerCase() === 'ja-jp') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('ja')) ||
    null;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  loadJapaneseVoice();
  if (window.speechSynthesis.onvoiceschanged !== undefined) {
    window.speechSynthesis.onvoiceschanged = loadJapaneseVoice;
  }
}

export function cleanJapaneseForSpeech(text: string): string {
  return String(text).replace(/\[.*?\]|\(.*?\)|（.*?）|～/g, '').trim();
}

const INTERNAL_HE_PARTICLE_REPLACEMENTS: [string, string][] = [
  ['どこへも', 'どこえも'],
  ['どこかへ', 'どこかえ'],
  ['にほんへいく', 'にほんえいく'],
  ['どこへいく', 'どこえいく'],
  ['みぎへまわす', 'みぎえまわす'],
  ['みぎへまがる', 'みぎえまがる'],
  ['ひだりへまがる', 'ひだりえまがる'],
  ['かいしゃへいき', 'かいしゃえいき'],
  ['きょうとへい', 'きょうとえい'],
  ['とうきょうへい', 'とうきょうえい'],
  ['がっこうへい', 'がっこうえい'],
  ['おおさかへい', 'おおさかえい'],
  ['にほんへき', 'にほんえき'],
  ['アメリカへい', 'アメリカえい'],
  ['スーパーへい', 'スーパーえい'],
  ['デパートへい', 'デパートえい'],
  ['くうこうへい', 'くうこうえい'],
  ['ぎんこうへい', 'ぎんこうえい'],
  ['こうえんへい', 'こうえんえい'],
  ['ハノイへい', 'ハノイえい'],
  ['うちへかえ', 'うちえかえ'],
  ['くにへかえ', 'くにえかえ'],
  ['えきへい', 'えきえい'],
];

const STANDALONE_NON_PARTICLE_HA = new Set(['は', 'はは']);

/**
 * Converts a phrase-chunked sentence (from SENTENCE_BANK) into phonetic Japanese text
 * for TTS so particles は → わ, へ → え, を → お are always pronounced accurately
 * while real words like へや (heya), へた (heta), and はは (haha) stay untouched.
 * Never use this for on-screen display!
 */
export function chunksToSpeechText(chunks: string[]): string {
  return chunks
    .map((raw) => {
      const m = raw.match(/^([\s\S]*?)([、。？！?!…]*)$/);
      let body = m ? m[1] : raw;
      const punct = m ? m[2] : '';

      for (const [from, to] of INTERNAL_HE_PARTICLE_REPLACEMENTS) {
        if (body.includes(from)) {
          body = body.replaceAll(from, to);
        }
      }

      if (body.endsWith('へは') && body.length > 2) {
        body = body.slice(0, -2) + 'えわ';
      } else if (body.endsWith('へも') && body.length > 2) {
        body = body.slice(0, -2) + 'えも';
      } else if (body.endsWith('へ') && body.length >= 2) {
        body = body.slice(0, -1) + 'え';
      } else if (
        body.endsWith('は') &&
        body.length >= 2 &&
        !STANDALONE_NON_PARTICLE_HA.has(body)
      ) {
        body = body.slice(0, -1) + 'わ';
      } else if (body.endsWith('を') && body.length >= 2) {
        body = body.slice(0, -1) + 'お';
      }

      if (body.includes('を')) {
        body = body.replaceAll('を', 'お');
      }

      return body + punct;
    })
    .join('');
}

const KNOWN_WA_WORDS_IN_SENTENCE: [string, string][] = [
  ['わたしは', 'わたしわ'],
  ['あなたは', 'あなたわ'],
  ['ミラーさんは', 'ミラーさんわ'],
  ['やまださんは', 'やまださんわ'],
  ['たなかさんは', 'たなかさんわ'],
  ['ナムさんは', 'ナムさんわ'],
  ['サントスさんは', 'サントスさんわ'],
  ['マリアさんは', 'マリアさんわ'],
  ['さくらさんは', 'さくらさんわ'],
  ['おじさんは', 'おじさんわ'],
  ['ははは', 'ははわ'],
  ['ちちは', 'ちちわ'],
  ['かれは', 'かれわ'],
  ['こちらは', 'こちらわ'],
  ['これは', 'これわ'],
  ['それは', 'それわ'],
  ['あれは', 'あれわ'],
  ['ここは', 'ここわ'],
  ['きょうは', 'きょうわ'],
  ['あしたは', 'あしたわ'],
  ['きのうは', 'きのうわ'],
  ['にほんは', 'にほんわ'],
  ['にほんごは', 'にほんごわ'],
  ['かんじは', 'かんじわ'],
  ['へやは', 'へやわ'],
  ['ここでは', 'ここでわ'],
  ['ではない', 'でわない'],
  ['ではあり', 'でわあり'],
  ['では', 'でわ'],
  ['には', 'にわ'],
  ['とは', 'とわ'],
  ['からは', 'からわ'],
  ['までは', 'までわ'],
  ['ては', 'てわ'],
  ['のは', 'のわ'],
  ['さんは', 'さんわ'],
  ['せんせいは', 'せんせいわ'],
  ['がくせいは', 'がくせいわ'],
  ['かいしゃは', 'かいしゃわ'],
  ['てんきは', 'てんきわ'],
  ['ふゆは', 'ふゆわ'],
  ['なつは', 'なつわ'],
  ['パーティーは', 'パーティーわ'],
  ['しけんは', 'しけんわ'],
  ['しゅみは', 'しゅみわ'],
  ['でんしゃは', 'でんしゃわ'],
  ['にちようびは', 'にちようびわ'],
  ['たんじょうびは', 'たんじょうびわ'],
  ['とうきょうは', 'とうきょうわ'],
  ['ハノイは', 'ハノイわ'],
  ['ふじさんは', 'ふじさんわ'],
  ['りょうりは', 'りょうりわ'],
  ['とけいは', 'とけいわ'],
  ['かばんは', 'かばんわ'],
  ['じしょは', 'じしょわ'],
  ['つくえは', 'つくえわ'],
  ['ほんは', 'ほんわ'],
  ['いすは', 'いすわ'],
  ['くつは', 'くつわ'],
  ['トイレは', 'トイレわ'],
  ['うりばは', 'うりばわ'],
  ['しょくどうは', 'しょくどうわ'],
  ['きょうしつは', 'きょうしつわ'],
  ['ぎんこうは', 'ぎんこうわ'],
  ['としょかんは', 'としょかんわ'],
  ['じゅぎょうは', 'じゅぎょうわ'],
  ['ぶちょうは', 'ぶちょうわ'],
  ['しゃちょうは', 'しゃちょうわ'],
  ['いもうとは', 'いもうとわ'],
  ['ねこは', 'ねこわ'],
  ['しゅうまつは', 'しゅうまつわ'],
  ['こうえんは', 'こうえんわ'],
  ['ばあいは', 'ばあいわ'],
  ['あのみせは', 'あのみせわ'],
  ['あのひとは', 'あのひとわ'],
  ['あのかたは', 'あのかたわ'],
];

const KNOWN_HE_NOUNS_IN_SENTENCE = [
  'きょうとへ',
  'にほんへ',
  'かいしゃへ',
  'うちへ',
  'とうきょうへ',
  'アメリカへ',
  'デパートへ',
  'くうこうへ',
  'どこかへ',
  'がっこうへ',
  'ぎんこうへ',
  'ハノイへ',
  'こうえんへ',
  'スーパーへ',
  'おおさかへ',
  'えきへ',
  'どこへも',
  'どこへい',
  'みぎへま',
  'ひだりへま',
];

function looksLikeSentence(text: string): boolean {
  if (/[。、？！?!]/.test(text)) return true;
  if (text.length >= 8 && /(ます|ました|ません|です|でした|ください|います|あります|ありません|たい|だった)$/.test(text)) {
    return true;
  }
  return false;
}

/**
 * Safe sentence-level phonetic normalization for strings where phrase chunks are not
 * separately available (e.g., Quiz particle sentences or saved SRS cards).
 * Never alters standalone vocab entries such as は (歯/葉), はは (母), へや, or へた.
 */
export function normalizeSentenceParticlesForSpeech(text: string): string {
  const clean = cleanJapaneseForSpeech(text);
  if (!clean || !looksLikeSentence(clean)) return clean;

  // If the sentence contains spaces, convert each spaced token safely like chunks
  if (clean.includes(' ')) {
    return chunksToSpeechText(clean.split(/\s+/));
  }

  let out = clean;
  // Normalize verified へ particle phrases first (preserves へや / へた)
  for (const [from, to] of INTERNAL_HE_PARTICLE_REPLACEMENTS) {
    if (out.includes(from)) out = out.replaceAll(from, to);
  }
  for (const phrase of KNOWN_HE_NOUNS_IN_SENTENCE) {
    if (out.includes(phrase)) {
      out = out.replaceAll(phrase, phrase.replace('へ', 'え'));
    }
  }
  // Normalize verified は particle topic/compound phrases
  for (const [from, to] of KNOWN_WA_WORDS_IN_SENTENCE) {
    if (out.includes(from)) {
      // Avoid touching ははは inside non-matching contexts; exact replacement is safe here
      out = out.replaceAll(from, to);
    }
  }
  // Safe: を in a sentence is always the object particle o
  if (out.includes('を')) {
    out = out.replaceAll('を', 'お');
  }
  return out;
}

export function stopAllAudio(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
}

function speakWithWebSpeech(cleanText: string, onDone?: () => void, rate = 0.9): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onDone?.();
    return;
  }
  loadJapaneseVoice();
  const u = new SpeechSynthesisUtterance(cleanText);
  u.lang = 'ja-JP';
  if (jpVoice) u.voice = jpVoice;
  u.rate = rate;
  if (onDone) {
    u.onend = onDone;
    u.onerror = onDone;
  }
  window.speechSynthesis.speak(u);
}

export function speakWithGoogleTTS(cleanText: string, onDone?: () => void, rate = 0.95): void {
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ja&q=${encodeURIComponent(cleanText)}`;
  const audio = new Audio();
  audio.setAttribute('referrerpolicy', 'no-referrer');
  audio.src = url;
  audio.playbackRate = rate;
  currentAudio = audio;
  let didFallback = false;

  const fallbackToSpeech = () => {
    if (didFallback) return;
    didFallback = true;
    currentAudio = null;
    speakWithWebSpeech(cleanText, onDone, Math.max(0.55, rate - 0.05));
  };

  audio.onended = () => {
    currentAudio = null;
    onDone?.();
  };
  audio.onerror = fallbackToSpeech;

  const p = audio.play();
  if (p !== undefined) {
    p.catch(fallbackToSpeech);
  }
}

export function speakWithCallback(
  text: string,
  onDone?: () => void,
  rate = 0.95
): void {
  stopAllAudio();
  const clean = normalizeSentenceParticlesForSpeech(text);
  if (!clean) {
    onDone?.();
    return;
  }
  speakWithGoogleTTS(clean, onDone, rate);
}

export function speak(text: string, rate = 0.95): void {
  speakWithCallback(text, undefined, rate);
}
