// The contrast target of a category as a slider with levels. The track of WCAG is a log scale from 1 to 10,
// so that the levels are not crowded at the left; the track of APCA is linear from 0 to 100 (Lc).
// The number field accepts higher values (WCAG up to 21, APCA up to about 108): the thumb then stays at the end.

import type { ContrastModel } from "@color/engine";
import { clamp } from "@/lib/hue";

export interface Level {
  readonly name: string;
  readonly value: number;
}

interface Scale {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly levels: readonly Level[];
  /** The position of a value on the track, from 0 to 1. */
  readonly position: (value: number) => number;
  /** The value at a position on the track. */
  readonly value: (position: number) => number;
}

export const SCALES: Record<ContrastModel, Scale> = {
  wcag: {
    min: 1,
    max: 10,
    step: 0.1,
    levels: [
      { name: "Large", value: 3 },
      { name: "AA", value: 4.5 },
      { name: "AAA", value: 7 },
    ],
    position: (value) => Math.log(value) / Math.LN10,
    value: (position) => 10 ** position,
  },
  apca: {
    min: 0,
    max: 100,
    step: 1,
    levels: [
      { name: "Large", value: 45 },
      { name: "Content", value: 60 },
      { name: "Body", value: 75 },
    ],
    position: (value) => value / 100,
    value: (position) => position * 100,
  },
};

/** Near a mark (less than this part of the width), a position gives the level. */
const SNAP = 0.025;

/** A value in the steps of the model: WCAG 0.1, APCA 1. A half step goes up. */
const roundToStep = (model: ContrastModel, value: number) => {
  const per = 1 / SCALES[model].step;
  return Math.round(value * per) / per;
};

/** The position of a value on the track, from 0 to 1. A value out of the track stays at its end. */
export function positionOf(model: ContrastModel, value: number): number {
  const scale = SCALES[model];
  return clamp(scale.position(clamp(value, scale.min, scale.max)), 0, 1);
}

/** The value at a position on the track: in steps, or a level near its mark. */
export function valueAt(model: ContrastModel, position: number): number {
  const scale = SCALES[model];
  const at = clamp(position, 0, 1);
  const near = scale.levels.find((level) => Math.abs(scale.position(level.value) - at) < SNAP);
  return near ? near.value : clamp(roundToStep(model, scale.value(at)), scale.min, scale.max);
}

/** The ends of each track and its levels: a change of the model keeps the place of the value between them. */
const ANCHORS: Record<ContrastModel, readonly number[]> = {
  wcag: [1, 3, 4.5, 7, 10],
  apca: [0, 45, 60, 75, 100],
};

/** The value of a target in another model: linear between the anchors, then in the steps of that model. */
export function convertTarget(value: number, from: ContrastModel, to: ContrastModel): number {
  if (from === to) return value;
  const a = ANCHORS[from];
  const b = ANCHORS[to];
  const v = clamp(value, a[0]!, a.at(-1)!);
  const i = Math.max(0, a.findIndex((anchor) => v <= anchor) - 1);
  const t = (v - a[i]!) / (a[i + 1]! - a[i]!);
  return roundToStep(to, b[i]! + t * (b[i + 1]! - b[i]!));
}

/**
 * The value after a key of the slider: an arrow key one step, Shift with an arrow key or Page Up and Page Down
 * to the next level (or the end of the track), Home and End to the ends of the track. Undefined for other keys.
 * The value stays on the track; a value out of the track does not go farther out.
 */
export function keyValue(model: ContrastModel, value: number, key: string, shift: boolean): number | undefined {
  const scale = SCALES[model];
  if (key === "Home") return scale.min;
  if (key === "End") return scale.max;
  const up = key === "ArrowRight" || key === "ArrowUp" || key === "PageUp";
  const down = key === "ArrowLeft" || key === "ArrowDown" || key === "PageDown";
  if (!up && !down) return undefined;
  const toLevel = shift || key.startsWith("Page");
  const per = 1 / scale.step;
  let next: number;
  if (toLevel) {
    const ends = [scale.min, ...scale.levels.map((level) => level.value), scale.max];
    next = (up ? ends.find((end) => end > value) : [...ends].reverse().find((end) => end < value)) ?? value;
  } else {
    // The next step of the grid: a typed value between two steps goes to the next step.
    const k = value * per;
    next = (up ? Math.floor(k + 1e-9) + 1 : Math.ceil(k - 1e-9) - 1) / per;
  }
  const onTrack = clamp(next, scale.min, scale.max);
  return up ? Math.max(value, onTrack) : Math.min(value, onTrack);
}

/** The level that equals the value, if one does. */
export const levelOf = (model: ContrastModel, value: number): Level | undefined => SCALES[model].levels.find((level) => level.value === value);

/** The value and its place between the levels, for a screen reader: "4.5, AA" or "5.2, between AA and AAA". */
export function valueText(model: ContrastModel, value: number): string {
  const { levels } = SCALES[model];
  const level = levelOf(model, value);
  const below = [...levels].reverse().find((l) => l.value < value);
  const above = levels.find((l) => l.value > value);
  const place = level ? level.name : below && above ? `between ${below.name} and ${above.name}` : below ? `above ${below.name}` : `below ${above!.name}`;
  return `${value}, ${place}`;
}
