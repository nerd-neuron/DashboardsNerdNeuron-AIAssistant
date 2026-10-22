/**
 * The rule a typed name is compared by, written once. It is the backend's `_normal_name` (deals/credit_service.py)
 * word for word: curly apostrophes and dashes read as plain ones, accents fold away, case and spacing never matter,
 * anything else that is not a letter, digit, apostrophe or hyphen is dropped. A different person's name never
 * matches — only the way one name is written is folded.
 */
export function normalName(text: string): string {
  return (text ?? "")
    .replace(/[’‘ʼ]/g, "'")
    .replace(/[‐‑–]/g, "-")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\s'-]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The typed name is the whole of the expected one. An empty expected name matches nothing. */
export function nameMatches(typed: string, expected: string): boolean {
  const want = normalName(expected);
  return want !== "" && normalName(typed) === want;
}

/** What has been typed so far is the beginning of the expected name (so the rest is still the ghost's to show). */
export function nameStartsRight(typed: string, expected: string): boolean {
  return normalName(expected).startsWith(normalName(typed));
}
