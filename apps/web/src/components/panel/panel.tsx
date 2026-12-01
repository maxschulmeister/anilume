import { useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from "react";
import { PANEL, panelWidth, TABLE } from "@/lib/layout";

const STEP = 16;

const onResize = (onChange: () => void) => {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
};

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
  // The drag, the keys and the values for a screen reader use the width on the screen and the limit of the stylesheet.
  const windowWidth = useSyncExternalStore(onResize, () => window.innerWidth);
  const clamp = (value: number) => panelWidth(value, windowWidth);
  // The panel goes away with the focus in it (the window got narrow): the focus goes to its button in the app bar.
  // A menu of the panel is not in the panel (Radix puts it at the end of the page): the open trigger is.
  const root = useRef<HTMLElement>(null);
  const view = useRef(label);
  view.current = label;
  useLayoutEffect(
    () => () => {
      const focus = document.activeElement;
      const isInMenu = focus?.closest("[data-radix-popper-content-wrapper]") && root.current?.querySelector('[aria-expanded="true"]');
      if (!root.current?.contains(focus) && !isInMenu) return;
      // After this change of the page: an open menu keeps the focus in it until it is gone.
      const button = `.top [data-panel="${view.current}"]`;
      queueMicrotask(() => document.querySelector<HTMLElement>(button)?.focus());
    },
    [],
  );
  return (
    <aside ref={root} className="panel" style={{ "--want": `${width}px` } as CSSProperties} aria-label={label}>
      <div
        className="grip"
        role="separator"
        aria-orientation="vertical"
        aria-label="Width of the panel"
        aria-valuenow={clamp(width)}
        aria-valuemin={PANEL}
        aria-valuemax={windowWidth - TABLE}
        tabIndex={0}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          start.current = { x: event.clientX, width: clamp(width) };
        }}
        onPointerMove={(event) => {
          if (start.current) onWidth(clamp(start.current.width + start.current.x - event.clientX));
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") onWidth(clamp(clamp(width) + STEP));
          if (event.key === "ArrowRight") onWidth(clamp(clamp(width) - STEP));
        }}
      />
      {children}
    </aside>
  );
}
