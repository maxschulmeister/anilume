import { useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { PANEL, panelWidth, TABLE } from "@/lib/layout";

const STEP = 16;

/**
 * The right panel. Its left edge drags to change its width; the arrow keys do the same.
 * The width is its own state, so a drag renders only the panel. `widthRef` keeps the width when the panel is hidden.
 * The width is the wanted width: the stylesheet shows the panel narrower when the window leaves less next to the table.
 * Below 1000 px the panel fills the window and has no grip (styles/screen.css).
 */
export function Panel({ label, widthRef, children }: { label: string; widthRef: RefObject<number>; children: ReactNode }) {
  const [width, setWidth] = useState(widthRef.current);
  const onWidth = (value: number) => {
    widthRef.current = value;
    setWidth(value);
  };
  const start = useRef<{ x: number; width: number } | null>(null);
  const stop = () => (start.current = null);
  // The drag and the keys start from the width on the screen and keep the same limit as the stylesheet.
  const shown = () => panelWidth(width, window.innerWidth);
  const clamp = (value: number) => panelWidth(value, window.innerWidth);
  return (
    <aside className="panel" style={{ "--want": `${width}px` } as CSSProperties} aria-label={label}>
      <div
        className="grip"
        role="separator"
        aria-orientation="vertical"
        aria-label="Width of the panel"
        aria-valuenow={shown()}
        aria-valuemin={PANEL}
        aria-valuemax={window.innerWidth - TABLE}
        tabIndex={0}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          start.current = { x: event.clientX, width: shown() };
        }}
        onPointerMove={(event) => {
          if (start.current) onWidth(clamp(start.current.width + start.current.x - event.clientX));
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") onWidth(clamp(shown() + STEP));
          if (event.key === "ArrowRight") onWidth(clamp(shown() - STEP));
        }}
      />
      {children}
    </aside>
  );
}
