import type { Rule } from "@color/engine";
import { startTransition, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "@/components/parts";
import { hueMiddle } from "@/lib/constraints";
import { hueAt, keyStep, moveRange, partsOf, resizeRange, widthOf, wrapHue, type HueRange } from "@/lib/hue";

/** The hue circle from 0° to 360°, as a CSS gradient. */
const gradient = `linear-gradient(to right in oklch, ${Array.from({ length: 13 }, (_, i) => `oklch(72% 0.14 ${i * 30})`).join(", ")})`;

const at = (deg: number) => `${(deg / 360) * 100}%`;
const width = ([from, to]: HueRange) => `${((to - from) / 360) * 100}%`;
const deg = (value: number) => `${Math.round(value)}°`;

/** What a drag changes: the value, or a part of the included range ("in") or of an excluded range (its index). */
type Target = "value" | "in" | number;
type Part = "from" | "to" | "move";
interface Drag {
  readonly target: Target;
  readonly part: Part;
  readonly start: HueRange;
  readonly x: number;
  /** The distance from the pointer to the thumb, so that the thumb does not jump when the drag starts on it. */
  readonly offset: number;
  last: HueRange;
}

interface HueStripProps {
  readonly rule: Rule | undefined;
  /** The hue of a color with one value that the user controls: a thumb. */
  readonly value: number | undefined;
  /** The hue of a color that follows another color: a tick. */
  readonly follows: number | undefined;
  /** The colors of a free hue: a dot for each. */
  readonly dots: readonly { hue: number; color: string }[];
  readonly onValue: (hue: number) => void;
  readonly onRange: (range: HueRange) => void;
  readonly onExclude: (index: number, range: HueRange) => void;
  readonly onRemoveExclude: (index: number) => void;
}

/**
 * The hue filter as a range slider. A value is a thumb; an included range has a frame, and excluded ranges are dimmed
 * and crossed. A drag of a handle changes that end of a range, a drag inside a range moves it.
 * During a drag, the strip shows its own values at once; each change also goes to the config.
 */
export function HueStrip({ rule, value, follows, dots, onValue, onRange, onExclude, onRemoveExclude }: HueStripProps) {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [local, setLocal] = useState<{ target: Target; part: Part; range: HueRange } | null>(null);
  const range = rule?.rule === "spread" ? rule.range : undefined;
  const exclude = rule?.rule === "spread" ? (rule.exclude ?? []) : [];
  const shown = (target: Target, given: HueRange): HueRange => (local?.target === target ? local.range : given);
  const thumb = value === undefined ? undefined : shown("value", [value, value])[0];

  const commit = (target: Target, next: HueRange) => {
    if (target === "value") onValue(next[0]);
    else if (target === "in") onRange(next);
    else onExclude(target, next);
  };
  const end = () => {
    const d = drag.current;
    drag.current = null;
    // The last value goes to the config at once, together with the end of the local values.
    if (d && d.last !== d.start) commit(d.target, d.last);
    setLocal(null);
  };

  const move = (d: Drag, x: number, box: DOMRect) => {
    const delta = Math.round(((x - d.x) / box.width) * 360);
    const next: HueRange =
      d.target === "value" ? [hueAt(x - d.offset - box.left, box.width), 0] : d.part === "move" ? moveRange(d.start, delta) : resizeRange(d.start, d.part, delta);
    if (next[0] === d.last[0] && next[1] === d.last[1]) return;
    d.last = next;
    setLocal({ target: d.target, part: d.part, range: next });
    // The strip renders first; the rest of the screen follows when it can.
    startTransition(() => commit(d.target, next));
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !root.current) return;
    const element = (event.target as HTMLElement).closest<HTMLElement>("[data-drag]");
    // Without a value, only the ranges and their handles can move: a free part of the strip does nothing.
    const [name, part] = (element?.dataset.drag ?? (thumb !== undefined ? "value:move" : "")).split(":") as [string, Part];
    if (!name) return;
    event.preventDefault();
    const target: Target = name === "value" || name === "in" ? name : Number(name);
    const box = root.current.getBoundingClientRect();
    const onThumb = element?.classList.contains("val") ?? false;
    root.current.setPointerCapture(event.pointerId);
    // A slider gets the focus, so that the arrow keys work after a click.
    (element?.matches("[role=slider]") ? element : root.current.querySelector<HTMLElement>(".val"))?.focus({ preventScroll: true });
    const start: HueRange = target === "value" ? [thumb!, 0] : target === "in" ? range! : exclude[target]!;
    const offset = onThumb ? event.clientX - (box.left + (thumb! / 360) * box.width) : 0;
    const d: Drag = { target, part, start, x: event.clientX, offset, last: start };
    drag.current = d;
    // A click on a free part of the strip sets the value there.
    if (target === "value") move(d, event.clientX, box);
    else setLocal({ target, part, range: start });
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current && root.current) move(drag.current, event.clientX, root.current.getBoundingClientRect());
  };

  const onKey = (target: Target, part: "from" | "to", current: HueRange) => (event: KeyboardEvent) => {
    const step = keyStep(event.key, event.shiftKey);
    if (step === undefined) return;
    event.preventDefault();
    commit(target, target === "value" ? [wrapHue(Math.round(current[0] + step)), 0] : resizeRange(current, part, step));
  };

  /** A handle at one end of a range: a slider for the keyboard. Its hit area goes 16 px out and up to 8 px in. */
  const handle = (target: "in" | number, part: "from" | "to", current: HueRange, label: string) => {
    const inside = `min(8px, ${((widthOf(current) / 360) * 100) / 2}%)`;
    const left = part === "from" ? `calc(${at(current[0])} - 24px + ${inside})` : `calc(${at(current[1])} - ${inside})`;
    return (
      <div
        className={`hd ${part}`}
        data-drag={`${target}:${part}`}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(current[part === "from" ? 0 : 1])}
        aria-valuetext={deg(current[part === "from" ? 0 : 1])}
        style={{ left, "--in": inside } as CSSProperties}
        onKeyDown={onKey(target, part, current)}
      />
    );
  };

  const included = range && shown("in", range);
  // Outside the included range, the strip is dimmed.
  const outside = included ? partsOf([included[1], included[0]]) : [];
  const edges = (part: HueRange) => `${part[0] === 0 ? " first" : ""}${part[1] === 360 ? " last" : ""}`;

  return (
    <div
      ref={root}
      className={`strip${value !== undefined ? " pick" : ""}`}
      data-dragging={local ? (local.part === "move" && local.target !== "value" ? "move" : "end") : undefined}
      role="group"
      aria-label="Hue"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <div className="hues" style={{ background: gradient }} />
      {outside.map((part, i) => (
        <div key={`o${i}`} className={`dim${edges(part)}`} style={{ left: at(part[0]), width: width(part) }} />
      ))}
      {exclude.map((given, index) => {
        const current = shown(index, given);
        const name = `Excluded hue range${exclude.length > 1 ? ` ${index + 1}` : ""}`;
        return (
          <div key={`x${index}`} className="rng">
            {partsOf(current).map((part, i) => (
              <div key={i} className={`ex${edges(part)}`} data-drag={`${index}:move`} style={{ left: at(part[0]), width: width(part) }}>
                <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 100 100">
                  <line x1="0" y1="100" x2="100" y2="0" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" opacity="0.5" />
                </svg>
              </div>
            ))}
            {handle(index, "from", current, `${name}, from`)}
            {handle(index, "to", current, `${name}, to`)}
            <button
              type="button"
              className="rmx"
              aria-label={`Remove the excluded range ${Math.round(current[0])}–${Math.round(current[1])}°`}
              style={{ left: `clamp(12px, ${at(hueMiddle(current))}, calc(100% - 12px))` }}
              onClick={() => onRemoveExclude(index)}
            >
              <Icon name="x" size={12} />
            </button>
          </div>
        );
      })}
      {included && (
        <div className="rng">
          {partsOf(included).map((part, i, all) => (
            // A range that wraps past 360 is one frame: it is open at the ends of the strip.
            <div key={i} className={`incl${all.length > 1 ? (i === 0 ? " open-r" : " open-l") : ""}`} data-drag="in:move" style={{ left: at(part[0]), width: width(part) }} />
          ))}
          {handle("in", "from", included, "Hue range, from")}
          {handle("in", "to", included, "Hue range, to")}
        </div>
      )}
      {dots.map((dot, i) => (
        <div key={`d${i}`} className="dot" style={{ left: at(dot.hue), background: dot.color }} />
      ))}
      {follows !== undefined && <div className="tick" style={{ left: at(follows) }} />}
      {thumb !== undefined && (
        <div
          className="val"
          data-drag="value:move"
          role="slider"
          tabIndex={0}
          aria-label="Hue"
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={Math.round(thumb)}
          aria-valuetext={deg(thumb)}
          style={{ left: at(thumb) }}
          onKeyDown={onKey("value", "from", [thumb, 0])}
        />
      )}
    </div>
  );
}
