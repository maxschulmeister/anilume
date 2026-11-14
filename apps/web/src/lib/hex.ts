/** Reads a hex color from a text field: with or without "#", 3 or 6 digits. Gives "#rrggbb" in lower case, or undefined. */
export function parseHex(text: string): string | undefined {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim());
  if (!match) return undefined;
  const digits = match[1]!.toLowerCase();
  return `#${digits.length === 3 ? [...digits].map((digit) => digit + digit).join("") : digits}`;
}

/** A hex color while the user types: only 6 digits count. 3 digits can be the start of a longer value ("#0b0" of "#0b0d10"). */
export function typedHex(text: string): string | undefined {
  return /^#?[0-9a-f]{6}$/i.test(text.trim()) ? parseHex(text) : undefined;
}
