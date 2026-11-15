import type { Rule } from "@color/engine";

type Range = readonly [number, number];

/** The hue circle from 0° to 360°, as a CSS gradient. */
const gradient = `linear-gradient(to right in oklch, ${Array.from({ length: 13 }, (_, i) => `oklch(72% 0.14 ${i * 30})`).join(", ")})`;

/** The parts of a range on the strip: a range that wraps past 360 has two parts. */
const partsOf = ([from, to]: Range): Range[] => (from <= to ? [[from, to]] : [[from, 360], [0, to]]);

const at = (deg: number) => `${(deg / 360) * 100}%`;
const width = ([from, to]: Range) => `${((to - from) / 360) * 100}%`;

interface HueStripProps {
  readonly rule: Rule | undefined;
  /** The hue of a color with one value: a marker. */
  readonly value: number | undefined;
  /** The colors of a free hue: a dot for each. */
  readonly dots: readonly { hue: number; color: string }[];
  readonly onRemoveExclude: (index: number) => void;
}

/**
 * The hue filter: a value is a marker, an included range has a frame, and excluded ranges are dimmed and crossed.
 * A click on an excluded range removes it.
 */
export function HueStrip({ rule, value, dots, onRemoveExclude }: HueStripProps) {
  const range = rule?.rule === "spread" ? rule.range : undefined;
  const exclude = rule?.rule === "spread" ? (rule.exclude ?? []) : [];
  // Outside the included range, the strip is dimmed.
  const outside: Range[] = range ? partsOf([range[1], range[0]]) : [];
  return (
    <div className="strip" role="group" aria-label="Hue">
      <div className="hues" style={{ background: gradient }} />
      {outside.map((part, i) => (
        <div key={`o${i}`} className={`dim${part[0] === 0 ? " first" : ""}${part[1] === 360 ? " last" : ""}`} style={{ left: at(part[0]), width: width(part) }} />
      ))}
      {range && partsOf(range).map((part, i) => <div key={`i${i}`} className="incl" style={{ left: at(part[0]), width: width(part) }} />)}
      {exclude.map((excluded, index) =>
        partsOf(excluded).map((part, i) => (
          <button
            key={`x${index}-${i}`}
            type="button"
            className={`ex${part[0] === 0 ? " first" : ""}${part[1] === 360 ? " last" : ""}`}
            style={{ left: at(part[0]), width: width(part) }}
            aria-label={`Remove the excluded range ${excluded[0]}–${excluded[1]}°`}
            title={`Not ${excluded[0]}–${excluded[1]}°. Click to remove.`}
            onClick={() => onRemoveExclude(index)}
          >
            <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 100 100">
              <line x1="0" y1="100" x2="100" y2="0" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" opacity="0.5" />
            </svg>
          </button>
        )),
      )}
      {value !== undefined && <div className="val" style={{ left: at(value) }} />}
      {dots.map((dot, i) => (
        <div key={`d${i}`} className="dot" style={{ left: at(dot.hue), background: dot.color }} />
      ))}
    </div>
  );
}
