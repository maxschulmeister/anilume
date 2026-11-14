import { sampleShape, type Category } from "@color/engine";
import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { useApp } from "@/components/app-context";
import { LADDER_STEPS } from "@/lib/defaults";
import { categoriesOf, moveCategory, shapeOf, type RangePart } from "@/lib/edits";
import { cn } from "@/lib/utils";

/** The steps of the neutral palette of the app: the fitted ladder itself. */
const rampClasses = [
  "bg-neutral-1", "bg-neutral-2", "bg-neutral-3", "bg-neutral-4", "bg-neutral-5", "bg-neutral-6",
  "bg-neutral-7", "bg-neutral-8", "bg-neutral-9", "bg-neutral-10", "bg-neutral-11", "bg-neutral-12",
] as const;

const SNAP = 0.5;
const percent = (cells: number) => `${(cells / LADDER_STEPS) * 100}%`;
const snap = (position: number) => Math.round(position / SNAP) * SNAP;

/** Where each part is on the track, as cells to subtract from its position: a step fills the cell before its position. */
const offset: Record<RangePart, number> = { start: 1, main: 0.5, end: 0 };
const partLabels: Record<RangePart, string> = { start: "start of the range", main: "main point", end: "end of the range" };

interface HandleProps {
  readonly category: string;
  readonly part: RangePart;
  readonly value: number;
  readonly track: React.RefObject<HTMLDivElement | null>;
}

/** One part of a category as a slider: drag it, or use the arrow keys. */
function Handle({ category, part, value, track }: HandleProps) {
  const { update } = useApp();
  const move = (position: number) => update((c) => moveCategory(c, category, part, position), `ladder:${category}:${part}`);
  // The distance from the pointer to the point of the part, so that a drag does not jump.
  const grab = useRef(0);

  const at = (rect: DOMRect) => rect.left + ((value - offset[part]) / LADDER_STEPS) * rect.width;
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    if (track.current) grab.current = event.clientX - at(track.current.getBoundingClientRect());
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId) || !track.current) return;
    const rect = track.current.getBoundingClientRect();
    move(snap(((event.clientX - grab.current - rect.left) / rect.width) * LADDER_STEPS + offset[part]));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next: Record<string, number> = {
      ArrowLeft: value - SNAP,
      ArrowDown: value - SNAP,
      ArrowRight: value + SNAP,
      ArrowUp: value + SNAP,
      PageDown: value - 1,
      PageUp: value + 1,
      Home: 1,
      End: LADDER_STEPS,
    };
    const position = next[event.key];
    if (position === undefined) return;
    event.preventDefault();
    move(position);
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={`${category}: ${partLabels[part]}`}
      aria-orientation="horizontal"
      aria-valuemin={1}
      aria-valuemax={LADDER_STEPS}
      aria-valuenow={value}
      aria-valuetext={`Step ${value}`}
      // The ends sit outside the range and above the main point, so that the main point on the same step does not cover them.
      // The dot of the main point stays inside the range, where nothing covers it.
      className={cn(
        "group/handle absolute inset-y-0 flex w-6 cursor-ew-resize touch-none items-center rounded-sm",
        part === "start" && "z-10 -translate-x-full justify-end",
        part === "main" && "w-5 -translate-x-1/2 justify-center",
        part === "end" && "z-10 justify-start",
      )}
      style={{ left: percent(value - offset[part]) }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
    >
      {part === "main" ? (
        <span className="size-3 rounded-full bg-primary ring-2 ring-background transition-transform group-hover/handle:scale-125" />
      ) : (
        <span className="h-3.5 w-1 rounded-full bg-brand-9 transition-transform group-hover/handle:scale-y-125" />
      )}
    </div>
  );
}

interface LaneProps {
  readonly name: string;
  readonly category: Category;
  readonly steps: readonly number[];
  readonly isSelected: boolean;
  readonly onSelect: () => void;
}

function Lane({ name, category, steps, isSelected, onSelect }: LaneProps) {
  const track = useRef<HTMLDivElement>(null);
  const [start, end] = category.range;
  return (
    <div role="group" aria-label={`Category ${name}`} className="contents">
      <button
        type="button"
        aria-pressed={isSelected}
        aria-label={`${name}: ${steps.length} ${steps.length === 1 ? "step" : "steps"}. Show the details`}
        onClick={onSelect}
        className={cn(
          "flex h-8 min-w-0 items-center justify-between gap-1 rounded-md px-2 text-left text-xs font-medium",
          "transition-colors hover:bg-muted aria-pressed:bg-accent",
        )}
      >
        <span className="truncate">{name}</span>
        <span className="text-muted-foreground tabular-nums">{steps.length}</span>
      </button>
      <div
        ref={track}
        className={cn(
          "relative mx-4 h-8 rounded-md",
          // The 12 cells of the ladder, as faint lines.
          "bg-[repeating-linear-gradient(to_right,var(--border)_0_1px,transparent_1px_calc(100%/12))]",
          isSelected && "bg-muted/60",
        )}
      >
        <div className="absolute inset-y-1 rounded-md border border-brand-7 bg-brand-4" style={{ left: percent(start - 1), width: percent(end - start + 1) }} />
        {steps.map((position, i) => (
          <span key={i} aria-hidden="true" className="absolute bottom-1.5 h-1 w-px bg-brand-11" style={{ left: percent(position - 0.5) }} />
        ))}
        <Handle category={name} part="start" value={start} track={track} />
        <Handle category={name} part="main" value={category.main} track={track} />
        <Handle category={name} part="end" value={end} track={track} />
      </div>
    </div>
  );
}

/**
 * The ladder as a control: one lane for each category, with its range and its main point.
 * Drag the ends of a range or the main point, or move them with the arrow keys.
 */
export function Ladder({ selected, onSelect }: { selected: string | null; onSelect: (name: string) => void }) {
  const { config } = useApp();
  const categories = categoriesOf(config);
  const shape = shapeOf(config);
  const sampled = Object.keys(categories).some((name) => (shape[name] ?? 0) > 0)
    ? sampleShape(Object.fromEntries(Object.entries(shape).filter(([name]) => categories[name])), categories)
    : [];

  return (
    <div className="grid grid-cols-[6.75rem_1fr] items-center gap-x-2 gap-y-1">
      <span className="text-xs text-muted-foreground">Ladder step</span>
      <ol aria-hidden="true" className="mx-4 grid grid-cols-12 overflow-hidden rounded-md outline -outline-offset-1 outline-black/10 dark:outline-white/10">
        {rampClasses.map((ramp, i) => (
          <li key={ramp} className={cn("flex h-6 items-center justify-center text-[0.6875rem] tabular-nums", ramp, i < 8 ? "text-neutral-12" : i === 8 ? "text-neutral-12 dark:text-neutral-1" : "text-neutral-1")}>
            {i + 1}
          </li>
        ))}
      </ol>
      {Object.entries(categories).map(([name, category]) => (
        <Lane
          key={name}
          name={name}
          category={category}
          steps={sampled.filter((step) => step.category === name).map((step) => step.position)}
          isSelected={selected === name}
          onSelect={() => onSelect(name)}
        />
      ))}
    </div>
  );
}
