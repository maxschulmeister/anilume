// The math of the hue strip: the hue circle from 0° to 360°, left to right.
// A range [from, to] goes from `from` up to `to`; when `to` is lower, it wraps past 360.

export type HueRange = readonly [number, number];

/** The smallest width of a range. A range also leaves this much of the circle free. */
export const MIN_WIDTH = 5;

export const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/** A hue in [0, 360). */
export const wrapHue = (deg: number) => ((deg % 360) + 360) % 360;

/** The end of a range in (0, 360]: 360 stays 360, so that a range to the right edge stays one part. */
const wrapEnd = (deg: number) => 360 - wrapHue(360 - deg);

/** The hue at a position on a strip of this width: whole degrees from 0 to 359. */
export const hueAt = (x: number, width: number) => Math.min(359, Math.round(clamp(x / width, 0, 1) * 360));

/** The change of an arrow key: 1°, with Shift 10°. Undefined for other keys. */
export function keyStep(key: string, shift: boolean): number | undefined {
  const sign = key === "ArrowRight" || key === "ArrowUp" ? 1 : key === "ArrowLeft" || key === "ArrowDown" ? -1 : 0;
  return sign === 0 ? undefined : sign * (shift ? 10 : 1);
}

/** A range has the smallest width or more, and leaves as much of the circle free. */
export const hasWidth = (range: HueRange) => widthOf(range) >= MIN_WIDTH && widthOf(range) <= 360 - MIN_WIDTH;

/** The parts of a range on the strip: a range that wraps past 360 has two parts. */
export const partsOf = ([from, to]: HueRange): HueRange[] =>
  from <= to ? [[from, to]] : ([[from, 360], [0, to]] as HueRange[]).filter(([a, b]) => b > a);

/** The width of a range in degrees. */
export const widthOf = ([from, to]: HueRange) => (to >= from ? to - from : to - from + 360);

/** The smallest, default, and largest ±° distance when excluding a palette on the strip. */
export const MIN_WITHIN = 5;
export const DEFAULT_WITHIN = 20;
export const MAX_WITHIN = 175;

/** Moves a range by a number of degrees. A normal range clamps at 0° and 360°; a wrapped range can slide into [0, 360]. */
export function moveRange(range: HueRange, delta: number): HueRange {
  const width = widthOf(range);
  if (width >= 360) return range;
  if (range[0] <= range[1]) {
    const from = clamp(range[0] + delta, 0, 360 - width);
    return [from, from + width];
  }
  const from = wrapHue(range[0] + delta);
  return [from, wrapEnd(from + width)];
}

/** Moves one end of a range by a number of degrees. Normal ranges clamp at 0° and 360° while keeping width limits. */
export function resizeRange(range: HueRange, side: "from" | "to", delta: number): HueRange {
  if (range[0] <= range[1]) {
    const [from, to] = range;
    if (side === "to") {
      const low = Math.min(360, from + MIN_WIDTH);
      const high = Math.max(low, Math.min(360, from + 360 - MIN_WIDTH));
      return [from, clamp(to + delta, low, high)];
    }
    const low = Math.max(0, to - (360 - MIN_WIDTH));
    const high = Math.max(low, to - MIN_WIDTH);
    return [clamp(from + delta, low, high), to];
  }
  const width = clamp(widthOf(range) + (side === "to" ? delta : -delta), MIN_WIDTH, 360 - MIN_WIDTH);
  return side === "to" ? [range[0], wrapEnd(range[0] + width)] : [wrapHue(range[1] - width), range[1]];
}

/** The hue range covered by excluding ±within degrees around a hue. */
export function withinRange(hue: number, within: number): HueRange {
  if (within <= 0) {
    const h = wrapHue(hue);
    return [h, h];
  }
  if (within >= 180) return [0, 360];
  return [wrapHue(hue - within), wrapEnd(hue + within)];
}

/** Changes a palette exclusion distance from a drag on either edge handle. */
export const resizeWithin = (within: number, side: "from" | "to", delta: number): number =>
  clamp(Math.round(within + (side === "to" ? delta : -delta)), MIN_WITHIN, MAX_WITHIN);

