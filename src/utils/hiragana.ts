const HIRAGANA_ONLY_REGEX = /^[\u3041-\u3096\u309D-\u309Fー]+$/;

export function isPureHiragana(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) return false;
  return HIRAGANA_ONLY_REGEX.test(trimmed);
}
