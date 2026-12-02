import type { ContrastModel } from "@color/engine";
import { startTransition, useRef, useState, type PointerEvent } from "react";
import { keyValue, levelOf, positionOf, SCALES, valueAt, valueText } from "@/lib/contrast-target";
import { clamp } from "@/lib/hue";

const at = (position: number) => `${position * 100}%`;

interface Drag {
  /** The distance from the pointer to the thumb, so that the thumb does not jump when the drag starts on it. */
  readonly offset: number;
  /** The slider does not move during a drag. */
  readonly box: DOMRect;
  /** The time of the start: the edits of one drag are one undo step. */
  readonly id: number;
  last: number;
}

/**
 * The contrast target as a slider with marks for the levels of the model. A drag or a click sets any value in steps;
 * near a mark it snaps to the level. As the hue strip: during a drag the slider shows its own value at once,
 * and each change also goes to the config in a React transition.
 */
export function ContrastSlider({ model, value, onValue }: { model: ContrastModel; value: number; onValue: (value: number, drag?: number) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [local, setLocal] = useState<number | null>(null);
  const scale = SCALES[model];
  const shown = local ?? value;
  const position = positionOf(model, shown);
  const current = levelOf(model, shown);

  const move = (d: Drag, x: number) => {
    const next = valueAt(model, (x - d.offset - d.box.left) / d.box.width);
    if (next === d.last) return;
    d.last = next;
    setLocal(next);
    // The slider renders first; the rest of the screen follows when it can.
    startTransition(() => onValue(next, d.id));
  };
  const end = () => {
    drag.current = null;
    // The local value ends in a transition, after the transition of the last move: the thumb does not jump back.
    startTransition(() => setLocal(null));
  };
  const begin = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !root.current) return;
    event.preventDefault();
    const box = root.current.getBoundingClientRect();
    root.current.setPointerCapture(event.pointerId);
    // The thumb gets the focus, so that the keys work after a click.
    thumb.current?.focus({ preventScroll: true });
    const onThumb = event.target === thumb.current;
    const d: Drag = { offset: onThumb ? event.clientX - (box.left + position * box.width) : 0, box, id: Date.now(), last: shown };
    drag.current = d;
    // A click on the thumb changes nothing; a click on another part of the slider sets the value there.
    if (onThumb) setLocal(shown);
    else move(d, event.clientX);
  };

  return (
    <div
      ref={root}
      className="cs"
      data-dragging={local === null ? undefined : ""}
      onPointerDown={begin}
      onPointerMove={(event) => {
        if (drag.current) move(drag.current, event.clientX);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <div className="track" />
      <div className="fill" style={{ width: at(position) }} />
      {scale.levels.map((level) => (
        <div key={level.name} aria-hidden="true" className={`lv${level === current ? " on" : ""}`} style={{ left: at(positionOf(model, level.value)) }}>
          {level.name}
        </div>
      ))}
      <div
        ref={thumb}
        className="thumb"
        role="slider"
        tabIndex={0}
        aria-label="Min contrast"
        aria-valuemin={scale.min}
        aria-valuemax={scale.max}
        // A typed value can be out of the track: the text gives it.
        aria-valuenow={clamp(shown, scale.min, scale.max)}
        aria-valuetext={valueText(model, shown)}
        style={{ left: at(position) }}
        onKeyDown={(event) => {
          const next = keyValue(model, value, event.key, event.shiftKey);
          if (next === undefined) return;
          event.preventDefault();
          if (next !== value) onValue(next);
        }}
      />
    </div>
  );
}
