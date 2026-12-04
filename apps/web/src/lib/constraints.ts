import { fix, isPaletteExclusion, relate, spread, type Config, type HueExclusion, type PaletteConfig, type PaletteExclusion, type Property, type Rule, type Solid } from "@color/engine";
import { NAME } from "./edits.ts";
import { DEFAULT_WITHIN, hasWidth, MIN_WIDTH } from "./hue.ts";
import { round, solidKey } from "./oklch.ts";

// The constraints of a color as text: the fields of the color in work and the summary under its name.
// Saturation is OKLCH chroma as a percent, where 100% is chroma 0.4. Lightness is OKLCH lightness as a percent.

/** The value of 100% for each property. Hue is in degrees. */
const scale: Record<Property, number> = { hue: 1, chroma: 0.4, lightness: 1 };
const unit: Record<Property, string> = { hue: "°", chroma: "%", lightness: "%" };

/** A property value as the user sees it: degrees, or a percent. */
const show = (property: Property, value: number) => (property === "hue" ? round(value, 1) : round((value / scale[property]) * 100, 1));
const toValue = (property: Property, shown: number) => (property === "hue" ? shown : round((shown / 100) * scale[property], 4));

/** The text of a rule. Undefined: "Auto". The solid gives the value of a palette with one color. */
export function formatRule(property: Property, rule: Rule | undefined, solid?: Solid): string {
  // The values of a color with one exact value are measured, so they show as whole numbers.
  if (!rule) return solid ? `${Math.round(show(property, solid[solidKey[property]]))}${unit[property]}` : "Auto";
  if (rule.rule === "fix") return `${show(property, rule.value)}${unit[property]}`;
  if (rule.rule === "spread") return rule.range ? `${show(property, rule.range[0])}–${show(property, rule.range[1])}${unit[property]}` : rule.exclude?.length ? notText(rule.exclude) : "Auto";
  const factor = rule.factor !== undefined && rule.factor !== 1 ? ` × ${rule.factor}` : "";
  const offset = rule.offset ? ` ${rule.offset < 0 ? "−" : "+"} ${show(property, Math.abs(rule.offset))}${unit[property]}` : "";
  return `${rule.palette}${factor}${offset}`;
}

export type Parsed = { readonly ok: true; readonly rule: Rule | undefined } | { readonly ok: false; readonly message: string };

const NUMBER = String.raw`(\d+(?:\.\d+)?)`;
const UNIT = String.raw`\s*[°%]?`;
const PALETTE = NAME.source.slice(1, -1);
const single = new RegExp(`^${NUMBER}${UNIT}$`);
const range = new RegExp(`^${NUMBER}${UNIT}\\s*(?:-|–|to)\\s*${NUMBER}${UNIT}$`);
// A color name: the name pattern without its anchors.
const follow = new RegExp(String.raw`^(${PALETTE})(?:\s*[×x*]\s*${NUMBER})?(?:\s*([+\-−])\s*${NUMBER}${UNIT})?$`);
const palExclude = new RegExp(String.raw`^(${PALETTE})(?:\s*(?:±|\+-|\+\/-)\s*${NUMBER}${UNIT})?$`);

const limits: Record<Property, number> = { hue: 360, chroma: 100, lightness: 100 };

/**
 * Reads the text of a field. Empty or "auto": the app selects the value. A number, a range ("70–80"),
 * or another color that it follows ("brand + 30", "brand × 0.5"). A hue can also be a hue name ("red"),
 * or hue names to exclude ("not red, blue").
 * `current`: the rule before the edit; a hue range keeps its excluded ranges.
 */
export function parseRule(property: Property, text: string, config: Config, name: string, current?: Rule): Parsed {
  const value = text.trim();
  const exclude = current?.rule === "spread" && current.exclude ? { exclude: current.exclude } : {};
  if (value === "" || value.toLowerCase() === "auto") return { ok: true, rule: property === "hue" ? spread(undefined, exclude) : undefined };
  const bad = (message: string): Parsed => ({ ok: false, message });
  const outside = `Use a value from 0 to ${limits[property]}${unit[property]}.`;
  let match = single.exec(value);
  if (match) {
    const shown = Number(match[1]);
    if (shown > limits[property]) return bad(outside);
    return { ok: true, rule: fix(toValue(property, property === "hue" ? shown % 360 : shown)) };
  }
  match = range.exec(value);
  if (match) {
    const [from, to] = [Number(match[1]), Number(match[2])];
    if (from > limits[property] || to > limits[property]) return bad(outside);
    if (property !== "hue" && !(from < to)) return bad("Put the lower value first.");
    if (property === "hue" && !hasWidth([from, to])) return bad(`Make the range from ${MIN_WIDTH}° to ${360 - MIN_WIDTH}° wide.`);
    return { ok: true, rule: spread([toValue(property, from), toValue(property, to)], exclude) };
  }
  if (property === "hue") {
    const not = /^not\s+(.+)$/i.exec(value);
    if (not) {
      const tokens = not[1]!.split(/\s*,\s*|\s+and\s+/).map((t) => t.trim()).filter(Boolean);
      if (tokens.length === 0) return bad(`Use a color name or ${hueNames.map(([n]) => n).join(", ")}.`);
      const [range, now] = current?.rule === "spread" ? [current.range, current.exclude ?? []] : [undefined, []];
      const entries: HueExclusion[] = [];
      for (const token of tokens) {
        const palMatch = palExclude.exec(token);
        if (palMatch && Object.hasOwn(config.palettes, palMatch[1]!)) {
          const target = palMatch[1]!;
          if (target === name) return bad("A color cannot exclude itself.");
          const given = palMatch[2] !== undefined ? Number(palMatch[2]) : undefined;
          if (given !== undefined && (given < 0 || given > 180)) return bad("Use a distance from 0 to 180°.");
          const prev = now.find((e): e is PaletteExclusion => isPaletteExclusion(e) && e.palette === target);
          const within = given ?? prev?.within ?? DEFAULT_WITHIN;
          const existing = entries.findIndex((e) => isPaletteExclusion(e) && e.palette === target);
          if (existing >= 0) entries[existing] = { palette: target, within };
          else entries.push({ palette: target, within });
          continue;
        }
        const hueWords = token.toLowerCase().split(/\s+/).filter(Boolean);
        if (hueWords.some((n) => !hueRange(n))) return bad(`Use a color name or ${hueNames.map(([n]) => n).join(", ")}.`);
        for (const n of hueWords) {
          // A name is each excluded range of the color with that name, so that the text of a rule gives the same rule.
          // Without such a range, it is the range of the name.
          const own = now.filter((r): r is readonly [number, number] => !isPaletteExclusion(r) && hueName(r) === n);
          entries.push(...(own.length > 0 ? own : [hueRange(n)!]));
        }
      }
      return { ok: true, rule: spread(range, { exclude: entries }) };
    }
    // A color with the same name goes first: the field follows that color.
    const named = hueRange(value.toLowerCase());
    if (named && !Object.hasOwn(config.palettes, value)) return { ok: true, rule: spread(named, exclude) };
  }
  match = follow.exec(value);
  if (match) {
    const [, palette, factor, sign, offset] = match;
    if (palette === name) return bad("A color cannot follow itself.");
    const other = config.palettes[palette!];
    if (!other) return bad(`There is no color “${palette}”.`);
    if (other.count !== undefined) return bad(`“${palette}” has more than one color. Follow a color with one color.`);
    if (property === "hue" && factor !== undefined) return bad("A hue can follow with an offset only, for example “brand + 30”.");
    const amount = offset === undefined ? 0 : toValue(property, Number(offset)) * (sign === "+" ? 1 : -1);
    return { ok: true, rule: relate(palette!, { ...(amount ? { offset: amount } : {}), ...(factor !== undefined ? { factor: Number(factor) } : {}) }) };
  }
  return bad(`Type a value such as ${property === "hue" ? "“267”, “70–80”, “red” or “brand + 30”" : "“48”, “20–40” or “brand”"}. Clear the field for Auto.`);
}

/** Common names of hue ranges, at their center on the OKLCH hue circle. */
export const hueNames: readonly [string, number][] = [
  ["red", 25],
  ["orange", 55],
  ["yellow", 95],
  ["green", 145],
  ["teal", 185],
  ["blue", 250],
  ["purple", 300],
  ["pink", 345],
];

/** The middle of a hue range. A range can wrap past 360. */
export const hueMiddle = ([from, to]: readonly [number, number]) => (from + ((to - from + 360) % 360) / 2) % 360;

/** The range of a hue name: from the middle to the center before it, to the middle to the next center. */
export function hueRange(name: string): [number, number] | undefined {
  const i = hueNames.findIndex(([n]) => n === name);
  if (i < 0) return undefined;
  const at = (k: number) => hueNames[(k + hueNames.length) % hueNames.length]![1];
  return [hueMiddle([at(i - 1), at(i)]), hueMiddle([at(i), at(i + 1)])];
}

const hueDistance = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** The common name of a hue range, from its middle. */
export function hueName(range: readonly [number, number]): string {
  const middle = hueMiddle(range);
  return hueNames.reduce((best, item) => (hueDistance(item[1], middle) < hueDistance(best[1], middle) ? item : best))[0];
}

/** The text of excluded hue ranges and palettes: “not brand, red”. */
const notText = (exclude: readonly HueExclusion[]) =>
  `not ${[...new Set(exclude.map((entry) => (isPaletteExclusion(entry) ? entry.palette : hueName(entry))))].join(", ")}`;

/** A short text of the constraints of a color, for the quiet line under its name. */
export function summaryOf(palette: PaletteConfig): string {
  if (palette.color !== undefined) return "Exact";
  const parts: string[] = [];
  if (palette.count !== undefined) parts.push(`× ${palette.count}`);
  const hue = palette.hue;
  if (hue?.rule === "fix") parts.push(`Hue ${formatRule("hue", hue)}`);
  if (hue?.rule === "relate") parts.push(hue.offset ? `Follows ${formatRule("hue", hue)}` : `Follows ${hue.palette}`);
  if (hue?.rule === "spread" && hue.range) parts.push(`Hue ${formatRule("hue", hue)}`);
  if (hue?.rule === "spread" && hue.exclude?.length) parts.push(notText(hue.exclude));
  // With a free hue, a saturation or a lightness that is not Auto tells the most about the color.
  // A color with a hue constraint keeps the short text: a neutral "Follows brand".
  if (hue?.rule === "spread" && !hue.range) {
    for (const [property, label] of [["chroma", "Saturation"], ["lightness", "Lightness"]] as const) {
      const value = formatRule(property, palette[property]);
      if (value !== "Auto") parts.push(`${label} ${value}`);
    }
  }
  return parts.length > 0 ? parts.join(" · ") : "Auto";
}
