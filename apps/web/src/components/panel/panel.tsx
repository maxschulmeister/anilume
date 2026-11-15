import { useRef, useState, type ReactNode, type RefObject } from "react";

const MIN = 360;
const STEP = 16;

/**
 * The right panel. Its left edge drags to change its width; the arrow keys do the same.
 * The width is its own state, so a drag renders only the panel. `widthRef` keeps the width when the panel is hidden.
 */
export function Panel({ label, widthRef, children }: { label: string; widthRef: RefObject<number>; children: ReactNode }) {
  const [width, setWidth] = useState(widthRef.current);
  const onWidth = (value: number) => {
    widthRef.current = value;
    setWidth(value);
  };
  const start = useRef<{ x: number; width: number } | null>(null);
  const stop = () => (start.current = null);
  const max = () => Math.round(window.innerWidth * 0.7);
  const clamp = (value: number) => Math.min(Math.max(Math.round(value), MIN), max());
  return (
    <aside className="panel" style={{ width }} aria-label={label}>
      <div
        className="grip"
        role="separator"
        aria-orientation="vertical"
        aria-label="Width of the panel"
        aria-valuenow={width}
        aria-valuemin={MIN}
        aria-valuemax={max()}
        tabIndex={0}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          start.current = { x: event.clientX, width };
        }}
        onPointerMove={(event) => {
          if (start.current) onWidth(clamp(start.current.width + start.current.x - event.clientX));
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") onWidth(clamp(width + STEP));
          if (event.key === "ArrowRight") onWidth(clamp(width - STEP));
        }}
      />
      {children}
    </aside>
  );
}
