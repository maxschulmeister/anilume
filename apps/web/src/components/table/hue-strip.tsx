import { isPaletteExclusion, type HueExclusion, type PaletteExclusion, type Rule } from "@color/engine";
import { startTransition, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "@/components/parts";
import {
  hueAt,
  keyStep,
  MAX_WITHIN,
  MIN_WITHIN,
  moveRange,
  partsOf,
  resizeRange,
  resizeWithin,
  widthOf,
  withinRange,
  wrapHue,
  type HueRange,
} from "@/lib/hue";

/** The hue circle from 0° to 360°, as a CSS gradient. */
const gradient = `linear-gradient(to right in oklch, ${Array.from({ length: 13 }, (_, i) => `oklch(72% 0.14 ${i * 30})`).join(", ")})`;

const at = (deg: number) => `${(deg / 360) * 100}%`;
const width = ([from, to]: HueRange) => `${((to - from) / 360) * 100}%`;
const deg = (value: number) => `${Math.round(value)}°`;

type DragValue = HueRange | PaletteExclusion;
const same = (a: DragValue, b: DragValue) =>
  isPaletteExclusion(a) && isPaletteExclusion(b)
    ? a.palette === b.palette && a.within === b.within
    : !isPaletteExclusion(a) && !isPaletteExclusion(b) && a[0] === b[0] && a[1] === b[1];

/** The attributes of a slider for one hue. */
const slider = (label: string, value: number) => ({
  role: "slider",
  tabIndex: 0,
  "aria-label": label,
  "aria-valuemin": 0,
  "aria-valuemax": 360,
  "aria-valuenow": Math.round(value),
  "aria-valuetext": deg(value),
});

/** What a drag changes: the value, or a part of the included range ("in") or of an excluded entry (its index). */
type Target = "value" | "in" | number;
type Part = "from" | "to" | "move";
/** The value goes through the drag as the range [value, 0]. */
interface Drag {
  readonly target: Target;
  readonly part: Part;
  readonly start: DragValue;
  readonly x: number;
  readonly y: number;
  /** The distance from the pointer to the thumb, so that the thumb does not jump when the drag starts on it. */
  readonly offset: number;
  /** The strip does not move during a drag. */
  readonly box: DOMRect;
  /** The drag started on the × of an excluded range: without a move, it removes the range. */
  readonly isRemove: boolean;
  /** The time of the start: the edits of one drag are one undo step. */
  readonly id: number;
  last: DragValue;
  /** The pointer went away from the start, in any direction. */
  hasMoved: boolean;
}

interface HueStripProps {
  readonly rule: Rule | undefined;
  /** The hue of a color with one value that the user controls: a thumb. */
  readonly value: number | undefined;
  /** The hue of a color that follows another color: a tick. */
  readonly follows: number | undefined;
  /** The colors of a free hue: a dot for each. */
  readonly dots: readonly { hue: number; color: string }[];
  /** Resolved hues and colors of other palettes, keyed by source palette name, for palette exclusions. */
  readonly paletteHues?: Readonly<Record<string, readonly { hue: number; color: string }[]>>;
  /** `drag`: the same number for each change of one drag. Without it, the change is from a key. */
  readonly onValue: (hue: number, drag?: number) => void;
  readonly onRange: (range: HueRange, drag?: number) => void;
  readonly onExclude: (index: number, entry: HueExclusion, drag?: number) => void;
  readonly onRemoveExclude: (index: number) => void;
}

/**
 * The hue filter as a range slider. A value is a thumb; an included range has a frame, and excluded ranges are dimmed
 * and crossed. A drag of a handle changes that end of a range, a drag inside a fixed range moves it.
 * Palette exclusions anchor to their target palette's hue; dragging either edge resizes ±within symmetrically.
 * During a drag, the strip shows its own values at once; each change also goes to the config.
 */
export function HueStrip({ rule, value, follows, dots, paletteHues, onValue, onRange, onExclude, onRemoveExclude }: HueStripProps) {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [local, setLocal] = useState<{ target: Target; part: Part; value: DragValue } | null>(null);
  const range = rule?.rule === "spread" ? rule.range : undefined;
  const exclude = rule?.rule === "spread" ? (rule.exclude ?? []) : [];
  /** The values of the config. */
  const given = (target: Target): DragValue | undefined =>
    target === "value" ? (value === undefined ? undefined : [value, 0]) : target === "in" ? range : exclude[target];
  const shownRange = (target: Target, current: HueRange): HueRange =>
    local?.target === target && !isPaletteExclusion(local.value) ? local.value : current;
  const shownPalette = (target: number, current: PaletteExclusion): PaletteExclusion =>
    local?.target === target && isPaletteExclusion(local.value) ? local.value : current;
  const thumb = value === undefined ? undefined : shownRange("value", [value, 0])[0];

  const commit = (target: Target, next: DragValue, id?: number) => {
    if (target === "value" && !isPaletteExclusion(next)) onValue(next[0], id);
    else if (target === "in" && !isPaletteExclusion(next)) onRange(next, id);
    else if (typeof target === "number") onExclude(target, next, id);
  };
  const remove = (index: number) => {
    if (index === exclude.length - 1) {
      // The marks of the last excluded range go away. The focus goes to a mark that stays, or to the field of the row.
      const gone = root.current?.querySelector(`[data-ex="${index}"]`);
      const stays = [...(root.current?.querySelectorAll<HTMLElement>(".hd") ?? [])].find((mark) => !gone?.contains(mark));
      (stays ?? root.current?.closest(".row")?.querySelector<HTMLElement>("input"))?.focus({ preventScroll: true });
    }
    onRemoveExclude(index);
  };
  const end = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.isRemove && !d.hasMoved && typeof d.target === "number") remove(d.target);
    // The local values end in a transition, after the transition of the last move: the mark does not jump back.
    startTransition(() => setLocal(null));
  };

  const move = (d: Drag, x: number) => {
    const delta = Math.round(((x - d.x) / d.box.width) * 360);
    let next: DragValue;
    if (isPaletteExclusion(d.start)) {
      if (d.part === "move") return;
      next = { palette: d.start.palette, within: resizeWithin(d.start.within, d.part, delta) };
    } else {
      next =
        d.target === "value"
          ? [hueAt(x - d.offset - d.box.left, d.box.width), 0]
          : d.part === "move"
            ? moveRange(d.start, delta)
            : resizeRange(d.start, d.part, delta);
    }
    if (same(next, d.last)) return;
    d.last = next;
    setLocal({ target: d.target, part: d.part, value: next });
    // The strip renders first; the rest of the screen follows when it can.
    startTransition(() => commit(d.target, next, d.id));
  };

  /**
   * Starts a drag of a mark. `on`: the pointer is on the thumb, so the value does not change until it moves;
   * or on the × of an excluded range, which moves the range as its body does.
   */
  const begin = (target: Target, part: Part, on?: "thumb" | "remove") => (event: PointerEvent<HTMLElement>) => {
    const start = given(target);
    // A mark handles the event first; the strip then gets it again and does nothing.
    if (event.button !== 0 || event.defaultPrevented || !root.current || !start) return;
    event.preventDefault();
    const box = root.current.getBoundingClientRect();
    root.current.setPointerCapture(event.pointerId);
    // A slider gets the focus, so that the arrow keys work after a click, and a text field with the focus
    // does not apply its old text later. A range gets it on its first handle.
    const mark = event.currentTarget;
    (mark.matches("[role=slider]") ? mark : (mark.closest(".rng")?.querySelector<HTMLElement>(".hd") ?? root.current.querySelector<HTMLElement>(".val")))?.focus({ preventScroll: true });
    const offset = on === "thumb" && !isPaletteExclusion(start) ? event.clientX - (box.left + (start[0] / 360) * box.width) : 0;
    const d: Drag = { target, part, start, x: event.clientX, y: event.clientY, offset, box, isRemove: on === "remove", id: Date.now(), last: start, hasMoved: false };
    drag.current = d;
    // A click on a free part of the strip sets the value there.
    if (target === "value" && on !== "thumb") move(d, event.clientX);
    else setLocal({ target, part, value: start });
  };

  const onKey = (target: Target, part: "from" | "to", current: HueRange) => (event: KeyboardEvent) => {
    const step = keyStep(event.key, event.shiftKey);
    if (step === undefined) return;
    event.preventDefault();
    commit(target, target === "value" ? [wrapHue(Math.round(current[0] + step)), 0] : resizeRange(current, part, step));
  };

  const onPaletteKey = (index: number, part: "from" | "to", current: PaletteExclusion) => (event: KeyboardEvent) => {
    const step = keyStep(event.key, event.shiftKey);
    if (step === undefined) return;
    event.preventDefault();
    commit(index, { palette: current.palette, within: resizeWithin(current.within, part, step) });
  };

  /** A handle at one end of a fixed range: a slider for the keyboard, and the mark of the end. */
  const handle = (target: "in" | number, part: "from" | "to", current: HueRange, label: string) => {
    const end = current[part === "from" ? 0 : 1];
    return (
      <>
        <div
          className={`hd ${part}`}
          {...slider(label, end)}
          style={{ "--at": at(end), "--half": at(widthOf(current) / 2), "--gap": at((360 - widthOf(current)) / 2) } as CSSProperties}
          onPointerDown={begin(target, part)}
          onKeyDown={onKey(target, part, current)}
        />
        <i className="mk" style={{ left: at(end) }} />
      </>
    );
  };

  /** A handle at one end of a palette exclusion: dragging or arrow keys change ±within symmetrically. */
  const paletteHandle = (index: number, part: "from" | "to", current: PaletteExclusion, span: HueRange, label: string) => {
    const end = span[part === "from" ? 0 : 1];
    return (
      <>
        <div
          className={`hd ${part}`}
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={MIN_WITHIN}
          aria-valuemax={MAX_WITHIN}
          aria-valuenow={Math.round(current.within)}
          aria-valuetext={`±${Math.round(current.within)}°`}
          style={{ "--at": at(end), "--half": at(widthOf(span) / 2), "--gap": at((360 - widthOf(span)) / 2) } as CSSProperties}
          onPointerDown={begin(index, part)}
          onKeyDown={onPaletteKey(index, part, current)}
        />
        <i className="mk" style={{ left: at(end) }} />
      </>
    );
  };

  const included = range && shownRange("in", range);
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
      // Without a value, a free part of the strip does nothing: only the ranges and their handles move.
      onPointerDown={begin("value", "move")}
      onPointerMove={(event) => {
        const d = drag.current;
        if (!d) return;
        if (Math.abs(event.clientX - d.x) > 3 || Math.abs(event.clientY - d.y) > 3) d.hasMoved = true;
        move(d, event.clientX);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <div className="hues" style={{ background: gradient }} />
      {outside.map((part, i) => (
        <div key={`o${i}`} className={`dim${edges(part)}`} style={{ left: at(part[0]), width: width(part) }} />
      ))}
      {exclude.map((entry, index) => {
        if (isPaletteExclusion(entry)) {
          const current = shownPalette(index, entry);
          const anchors = paletteHues?.[current.palette] ?? [];
          if (anchors.length === 0) return null;
          return (
            <div key={`x${index}`} data-ex={index} className="rng pal">
              {anchors.map((anchor, a) => {
                const span = withinRange(anchor.hue, current.within);
                return (
                  <div key={a}>
                    {partsOf(span).map((part, i) => (
                      <div key={i} className={`ex pal${edges(part)}`} style={{ left: at(part[0]), width: width(part) }}>
                        <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 100 100">
                          <line x1="0" y1="100" x2="100" y2="0" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" opacity="0.45" />
                        </svg>
                      </div>
                    ))}
                    <i className="anchor" style={{ left: at(anchor.hue), background: anchor.color }} title={`${current.palette} (±${Math.round(current.within)}°)`} />
                    {paletteHandle(index, "from", current, span, `Excluded ${current.palette}, from`)}
                    {paletteHandle(index, "to", current, span, `Excluded ${current.palette}, to`)}
                  </div>
                );
              })}
            </div>
          );
        }
        const current = shownRange(index, entry);
        const name = `Excluded hue range${exclude.length > 1 ? ` ${index + 1}` : ""}`;
        return (
          <div key={`x${index}`} data-ex={index} className="rng">
            {partsOf(current).map((part, i) => (
              <div key={i} className={`ex${edges(part)}`} onPointerDown={begin(index, "move")} style={{ left: at(part[0]), width: width(part) }}>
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
              style={{ left: `min(calc(${at(current[1])} + 3px), calc(100% - 12px))` }}
              onPointerDown={begin(index, "move", "remove")}
              // A click of the pointer ends as a drag with no move; this is the click of the keyboard.
              onClick={(event) => event.detail === 0 && remove(index)}
            >
              <Icon name="x" size={9} />
            </button>
          </div>
        );
      })}
      {included && (
        <div className="rng">
          {partsOf(included).map((part, i, all) => (
            // A range that wraps past 360 is one frame: it is open at the ends of the strip.
            <div key={i} className={`incl${all.length > 1 ? (i === 0 ? " open-r" : " open-l") : ""}`} onPointerDown={begin("in", "move")} style={{ left: at(part[0]), width: width(part) }} />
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
          {...slider("Hue", thumb)}
          style={{ left: at(thumb) }}
          onPointerDown={begin("value", "move", "thumb")}
          onKeyDown={onKey("value", "from", [thumb, 0])}
        />
      )}
    </div>
  );
}
