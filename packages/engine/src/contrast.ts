import type Color from "colorjs.io";

/** WCAG 2 contrast ratio (1 to 21), or APCA lightness contrast (absolute Lc, 0 to about 108). */
export type ContrastModel = "wcag" | "apca";

/** The contrast of a foreground on a background. */
export function contrast(foreground: Color, background: Color, model: ContrastModel): number {
  return model === "wcag" ? foreground.contrastWCAG21(background) : Math.abs(background.contrastAPCA(foreground));
}
