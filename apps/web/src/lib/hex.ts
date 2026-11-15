/**
 * Reads a hex color from a text field. Six digits apply at once. Three digits apply only when the typing ends
 * (`isFinal`: Enter, or the field loses the focus), because they are also the start of six digits.
 */
export function parseHex(text: string, isFinal: boolean): string | undefined {
  const value = text.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{6}$/.test(value)) return `#${value}`;
  if (isFinal && /^[0-9a-f]{3}$/.test(value)) return `#${[...value].map((d) => d + d).join("")}`;
  return undefined;
}
