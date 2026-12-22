// Character counting for Korean cover letters. Forms count with spaces, without spaces, or in bytes (Hangul 2, ASCII 1).
export type CharLimitUnit = "with_spaces" | "without_spaces" | "bytes";

export const UNITS: Record<CharLimitUnit, { label: string; suffix: string; min: number; max: number }> = {
  with_spaces: { label: "공백 포함", suffix: "자", min: 100, max: 5000 },
  without_spaces: { label: "공백 제외", suffix: "자", min: 100, max: 5000 },
  bytes: { label: "바이트", suffix: "바이트", min: 200, max: 10_000 },
};

export function charCount(text: string): Record<CharLimitUnit, number> {
  const chars = [...text];
  return {
    with_spaces: chars.length,
    without_spaces: [...text.replace(/\s/g, "")].length,
    bytes: chars.reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 1 : 2), 0),
  };
}

// Below 90% of the limit we tell the user how much is missing instead of padding.
export function missingChars(text: string, limit: number, unit: CharLimitUnit) {
  const n = charCount(text)[unit];
  return n < limit * 0.9 ? limit - n : 0;
}
