import { MinusIcon, PlusIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useApp } from "@/components/app-context";
import { Choice } from "@/components/choice";
import { Button } from "@/components/ui/button";
import {
  addPalette,
  applyNeutral,
  applySemantics,
  chartCount,
  MAX_CHART_COUNT,
  neutralChoice,
  removePalette,
  semanticsChoice,
  setChartCount,
  tintSource,
  type NeutralPreset,
  type SemanticsPreset,
} from "@/lib/edits";
import { groupColors, type ColorRow as Row, type GroupName } from "@/lib/groups";
import { legend, type LegendPart } from "@/lib/labels";
import { ColorRow } from "./color-row";

const DEFAULT_CHART_COUNT = 5;
/** The space before a name of the legend: its line and its padding, in pixels. */
const LEGEND_INDENT = 4;

/**
 * The name of each group of steps above its steps, and the step numbers. The only place that tells what the steps are for.
 * A name never wraps. When a name is wider than its steps, the names go on two lines: each name can then use
 * the space until the next name on its line.
 */
function Legend({ parts }: { parts: readonly LegendPart[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [isStacked, setIsStacked] = useState(false);
  const total = parts.reduce((sum, part) => sum + part.steps, 0);
  const shape = parts.map((part) => `${part.label}:${part.steps}`).join();

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const labels = [...element.querySelectorAll<HTMLElement>("[data-label]")];
    // The width of a name does not change with the layout, so the check gives the same answer on one or two lines.
    const measure = () => {
      const step = element.clientWidth / total;
      setIsStacked(labels.some((label, i) => label.offsetWidth > (parts[i]?.steps ?? 0) * step - LEGEND_INDENT));
    };
    measure();
    // A name gets wider when the font loads.
    const observer = new ResizeObserver(measure);
    for (const target of [element, ...labels]) observer.observe(target);
    return () => observer.disconnect();
    // `shape` stands for `parts`, which is a new array at each render.
  }, [shape, total]);

  if (total === 0) return null;
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((sum, part) => sum + part.steps, 0));
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="grid text-[0.65625rem] leading-3.5 text-muted-foreground"
      style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
    >
      {parts.map((part, i) => {
        // On two lines, a name can use the steps until the start of the next name on its line.
        const end = isStacked ? (starts[i + 2] ?? total) : starts[i]! + part.steps;
        return (
          <span
            key={i}
            className="overflow-hidden border-l border-border pl-[3px] whitespace-nowrap"
            style={{ gridRow: isStacked ? (i % 2) + 1 : 1, gridColumn: `${starts[i]! + 1} / ${end + 1}` }}
          >
            <span data-label className="inline-block">
              {part.label}
            </span>
          </span>
        );
      })}
      {Array.from({ length: total }, (_, i) => (
        <span key={`step-${i}`} className="pt-0.5 text-center tabular-nums" style={{ gridRow: isStacked ? 3 : 2 }}>
          {i + 1}
        </span>
      ))}
    </div>
  );
}

function Group({ name, title, control, children }: { name: GroupName; title: string; control: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} data-group={name} className="flex flex-col gap-2">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {/* The heading gets the focus when the button that had it goes away. */}
        <h2 tabIndex={-1} className="text-sm font-semibold outline-none">
          {title}
        </h2>
        <div data-group-control>{control}</div>
      </div>
      {children}
    </section>
  );
}

/** The number of chart colors, from 0 to 12. */
function Stepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  // aria-disabled keeps the focus on a button at the end of the range.
  const isMin = value <= 0;
  const isMax = value >= MAX_CHART_COUNT;
  return (
    <div role="group" aria-label="Number of chart colors" className="flex items-center rounded-lg border">
      <Button variant="ghost" size="icon-sm" aria-label="Fewer chart colors" aria-disabled={isMin} className="aria-disabled:opacity-40" onClick={() => !isMin && onChange(value - 1)}>
        <MinusIcon aria-hidden="true" />
      </Button>
      <output aria-live="polite" className="w-7 text-center text-sm tabular-nums">
        {value}
      </output>
      <Button variant="ghost" size="icon-sm" aria-label="More chart colors" aria-disabled={isMax} className="aria-disabled:opacity-40" onClick={() => !isMax && onChange(value + 1)}>
        <PlusIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

function AddButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" onClick={onClick}>
      <PlusIcon aria-hidden="true" />
      {children}
    </Button>
  );
}

/** A key for each row that stays the same when the color gets a new name, so that the row keeps its state and its focus. */
function useRowKeys() {
  const keys = useRef(new Map<string, string>());
  const count = useRef(0);
  return {
    keyOf(name: string) {
      let key = keys.current.get(name);
      if (key === undefined) keys.current.set(name, (key = `row-${count.current++}`));
      return key;
    },
    rename(from: string, to: string) {
      const key = keys.current.get(from);
      if (key === undefined) return;
      keys.current.delete(from);
      keys.current.set(to, key);
    },
  };
}

/** The left column: each color as its strip, in four groups. */
export function Colors() {
  const { config, result, update } = useApp();
  // A row stays in its group while its color picker is open.
  const [pinned, setPinned] = useState<Partial<Record<string, GroupName>>>({});
  const groups = groupColors(config, result, pinned);
  const parts = legend(config);
  const steps = parts.reduce((sum, part) => sum + part.steps, 0);
  const grays = groups.gray.map((row) => row.name);
  const statuses = groups.status.map((row) => row.name);
  const tint = tintSource(config, grays);
  const canTint = tint !== undefined;
  const [open, setOpen] = useState<string | null>(null);
  const rowKeys = useRowKeys();

  // A control that goes away gives the focus to the control that replaces it. The ref holds where the focus goes
  // after the next render.
  const root = useRef<HTMLDivElement>(null);
  const nextFocus = useRef<(() => HTMLElement | null | undefined) | null>(null);
  useEffect(() => {
    const find = nextFocus.current;
    nextFocus.current = null;
    find?.()?.focus();
  });
  const find = (selector: string) => root.current?.querySelector<HTMLElement>(selector);
  /** The control of a group: the selected option of a choice, else its first button. */
  const focusControl = (group: GroupName) => {
    nextFocus.current = () => find(`[data-group="${group}"] [data-group-control] [tabindex="0"]`) ?? find(`[data-group="${group}"] [data-group-control] button`);
  };

  const rows = (group: GroupName, list: readonly Row[]) =>
    list.map((row, i) => {
      const key = rowKeys.keyOf(row.name);
      return (
        <ColorRow
          key={key}
          rowKey={key}
          row={row}
          steps={steps}
          isOpen={open === row.name}
          onOpenChange={(isOpen) => setOpen(isOpen ? row.name : null)}
          onRenamed={(to) => {
            rowKeys.rename(row.name, to);
            setOpen(to);
          }}
          onRemove={() => {
            const next = list[i + 1] ?? list[i - 1];
            nextFocus.current = () => (next ? find(`[data-row="${rowKeys.keyOf(next.name)}"] [data-details]`) : find(`[data-group="${group}"] h2`));
            update((c) => removePalette(c, row.name));
          }}
          onPickerOpenChange={(isOpen) => {
            setPinned(isOpen ? { [row.name]: group } : {});
            // The row can go to another group when the picker closes. Then the focus goes to its color control again.
            if (!isOpen) nextFocus.current = () => (document.activeElement === document.body ? find(`[data-row="${key}"] [data-color-control]`) : null);
          }}
        />
      );
    });

  return (
    <div ref={root} className="flex flex-col gap-6 px-4 pt-3 pb-10">
      <Legend parts={parts} />
      <Group
        name="colors"
        title="Colors"
        control={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const { config: next, name } = addPalette(config, "accent");
              update(() => next);
              setOpen(name);
            }}
          >
            <PlusIcon aria-hidden="true" />
            Add
          </Button>
        }
      >
        {rows("colors", groups.colors)}
      </Group>

      <Group
        name="gray"
        title="Gray"
        control={
          groups.gray.length > 0 ? (
            <Choice<NeutralPreset>
              label="Gray"
              value={neutralChoice(config, grays)}
              options={[
                { value: "pure", label: "Pure", hint: "No tint" },
                { value: "tinted", label: "Tinted", isDisabled: !canTint, hint: `A light tint of ${tint ?? "a color"}` },
                { value: "harmonic", label: "Harmonic", isDisabled: !canTint, hint: `A tint that grows with the strength of ${tint ?? "a color"}` },
              ]}
              onChange={(preset) => update((c) => applyNeutral(c, preset, grays))}
            />
          ) : (
            <AddButton
              onClick={() => {
                focusControl("gray");
                update((c) => applyNeutral(c, canTint ? "tinted" : "pure", []));
              }}
            >
              Add gray
            </AddButton>
          )
        }
      >
        {rows("gray", groups.gray)}
      </Group>

      <Group
        name="status"
        title="Status"
        control={
          groups.status.length > 0 ? (
            <Choice<SemanticsPreset>
              label="Status"
              value={semanticsChoice(config, statuses)}
              options={[
                { value: "classic", label: "Classic", hint: "Red, amber, green and blue" },
                { value: "withoutRedGreen", label: "Color-blind safe", hint: "Orange, yellow, blue and purple. Checks for color blindness." },
              ]}
              onChange={(preset) => update((c) => applySemantics(c, preset, statuses))}
            />
          ) : (
            <AddButton
              onClick={() => {
                focusControl("status");
                update((c) => applySemantics(c, "classic", []));
              }}
            >
              Add status colors
            </AddButton>
          )
        }
      >
        {rows("status", groups.status)}
      </Group>

      <Group
        name="charts"
        title="Charts"
        control={
          groups.charts.length > 0 ? (
            <Stepper
              value={chartCount(config)}
              onChange={(count) => {
                // At 0 the stepper goes away, and the button that adds the chart colors again gets the focus.
                if (count === 0) focusControl("charts");
                update((c) => setChartCount(c, count), "charts");
              }}
            />
          ) : (
            <AddButton
              onClick={() => {
                focusControl("charts");
                update((c) => setChartCount(c, DEFAULT_CHART_COUNT));
              }}
            >
              Add chart colors
            </AddButton>
          )
        }
      >
        {rows("charts", groups.charts)}
      </Group>
    </div>
  );
}
