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

export function speak(text: string, rate = 0.95): void {
  stopAllAudio();
  const clean = cleanJapaneseForSpeech(text);
  if (!clean) return;
  speakWithGoogleTTS(clean, undefined, rate);
}
