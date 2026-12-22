// Character counting for Korean cover letters. Most forms count "공백 포함".
export function charCount(text: string) {
  return { withSpaces: [...text].length, withoutSpaces: [...text.replace(/\s/g, "")].length };
}

// Below 90% of the limit we tell the user how much is missing instead of padding.
export function missingChars(text: string, limit: number) {
  const n = charCount(text).withSpaces;
  return n < limit * 0.9 ? limit - n : 0;
}
