import type { Property, Solid } from "@color/engine";
import Color from "colorjs.io";

// Small helpers for OKLCH values: the edits and the text of the constraints use them.

/** A number with this many digits after the point. */
export const round = (value: number, digits = 0) => Number(value.toFixed(digits));

/** The key of each property in a solid color. */
export const solidKey = { hue: "h", chroma: "c", lightness: "l" } as const satisfies Record<Property, keyof Solid>;

/** The solid step of an exact color, as the engine finds it: the color in OKLCH. A gray has the hue 0. */
export function solidOf(color: string): Solid {
  const [l, c, h] = new Color(color).to("oklch").coords;
  return { l: l ?? 0, c: c ?? 0, h: Number.isFinite(h) ? h! : 0 };
}
