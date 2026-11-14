import { MinusIcon, PlusIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useApp } from "@/components/app-context";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  addPalette,
  applyNeutral,
  applySemantics,
  chartCount,
  MAX_CHART_COUNT,
  neutralChoice,
  semanticsChoice,
  setChartCount,
  tintSource,
  type NeutralPreset,
  type SemanticsPreset,
} from "@/lib/edits";
import { groupColors, type ColorRow as Row } from "@/lib/groups";
import { legend } from "@/lib/labels";
import { ColorRow } from "./color-row";

const DEFAULT_CHART_COUNT = 5;

/** Where a long name can break on a narrow screen. A soft hyphen shows only at a break. */
const breaks: Record<string, string> = { Backgrounds: "Back\u00adgrounds", Components: "Com\u00adponents" };

/** The name of each group of steps above its steps. The only place that tells what the steps are for. */
function Legend() {
  const { config } = useApp();
  const parts = legend(config);
  const total = parts.reduce((sum, part) => sum + part.steps, 0);
  if (total === 0) return null;
  return (
    <div aria-hidden="true" className="grid text-[0.6875rem] leading-3.5 text-muted-foreground" style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}>
      {parts.map((part, i) => (
        <span key={i} className="border-l border-border pl-1 break-words" style={{ gridColumn: `span ${part.steps}` }}>
          {breaks[part.label] ?? part.label}
        </span>
      ))}
    </div>
  );
}

function Group({ title, control, children }: { title: string; control: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-sm font-semibold">{title}</h2>
        {control}
      </div>
      {children}
    </section>
  );
}

interface ChoiceProps<T extends string> {
  readonly label: string;
  readonly value: T | undefined;
  readonly options: readonly { readonly value: T; readonly label: string; readonly isDisabled?: boolean }[];
  readonly onChange: (value: T) => void;
}

/** A choice of a group. An option is selected only when the config is equal to it. */
function Choice<T extends string>({ label, value, options, onChange }: ChoiceProps<T>) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      spacing={0}
      aria-label={label}
      value={value ?? ""}
      // A click on the selected option keeps it.
      onValueChange={(next) => next && onChange(next as T)}
    >
      {options.map((option) => (
        <ToggleGroupItem key={option.value} value={option.value} disabled={option.isDisabled}>
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** The number of chart colors, from 0 to 12. */
function Stepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div role="group" aria-label="Number of chart colors" className="flex items-center rounded-lg border">
      <Button variant="ghost" size="icon-sm" aria-label="Fewer chart colors" disabled={value <= 0} onClick={() => onChange(value - 1)}>
        <MinusIcon aria-hidden="true" />
      </Button>
      <output aria-live="polite" className="w-7 text-center text-sm tabular-nums">
        {value}
      </output>
      <Button variant="ghost" size="icon-sm" aria-label="More chart colors" disabled={value >= MAX_CHART_COUNT} onClick={() => onChange(value + 1)}>
        <PlusIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

function AddButton({ children, onClick, ref }: { children: ReactNode; onClick: () => void; ref?: React.Ref<HTMLButtonElement> }) {
  return (
    <Button ref={ref} variant="outline" size="sm" onClick={onClick}>
      <PlusIcon aria-hidden="true" />
      {children}
    </Button>
  );
}

/** The left column: each color as its strip, in four groups. */
export function Colors() {
  const { config, result, update } = useApp();
  const groups = groupColors(config, result);
  const grays = groups.gray.map((row) => row.name);
  const statuses = groups.status.map((row) => row.name);
  const canTint = tintSource(config, grays) !== undefined;
  const [open, setOpen] = useState<string | null>(null);
  const steps = legend(config).reduce((sum, part) => sum + part.steps, 0);
  // The stepper goes away at 0. Then the button that adds the chart colors again gets the focus.
  const addCharts = useRef<HTMLButtonElement>(null);
  const [hasRemovedCharts, setHasRemovedCharts] = useState(false);
  useEffect(() => {
    if (!hasRemovedCharts || !addCharts.current) return;
    addCharts.current.focus();
    setHasRemovedCharts(false);
  });

  const rows = (list: readonly Row[]) =>
    list.map((row) => (
      <ColorRow key={row.name} row={row} steps={steps} isOpen={open === row.name} onOpenChange={(isOpen) => setOpen(isOpen ? row.name : null)} onRenamed={setOpen} />
    ));

  return (
    <div className="flex flex-col gap-6 px-4 pt-3 pb-10 sm:px-5">
      <Legend />
      <Group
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
        {rows(groups.colors)}
      </Group>

      <Group
        title="Gray"
        control={
          groups.gray.length > 0 ? (
            <Choice<NeutralPreset>
              label="Gray"
              value={neutralChoice(config, grays)}
              options={[
                { value: "pure", label: "Pure" },
                { value: "tinted", label: "Tinted", isDisabled: !canTint },
                { value: "harmonic", label: "Harmonic", isDisabled: !canTint },
              ]}
              onChange={(preset) => update((c) => applyNeutral(c, preset, grays))}
            />
          ) : (
            <AddButton onClick={() => update((c) => applyNeutral(c, canTint ? "tinted" : "pure", []))}>Add gray</AddButton>
          )
        }
      >
        {rows(groups.gray)}
      </Group>

      <Group
        title="Status"
        control={
          groups.status.length > 0 ? (
            <Choice<SemanticsPreset>
              label="Status"
              value={semanticsChoice(config, statuses)}
              options={[
                { value: "classic", label: "Classic" },
                { value: "withoutRedGreen", label: "Color-blind safe" },
              ]}
              onChange={(preset) => update((c) => applySemantics(c, preset, statuses))}
            />
          ) : (
            <AddButton onClick={() => update((c) => applySemantics(c, "classic", []))}>Add status colors</AddButton>
          )
        }
      >
        {rows(groups.status)}
      </Group>

      <Group
        title="Charts"
        control={
          groups.charts.length > 0 ? (
            <Stepper
              value={chartCount(config)}
              onChange={(count) => {
                update((c) => setChartCount(c, count), "charts");
                setHasRemovedCharts(count === 0);
              }}
            />
          ) : (
            <AddButton ref={addCharts} onClick={() => update((c) => setChartCount(c, DEFAULT_CHART_COUNT))}>
              Add chart colors
            </AddButton>
          )
        }
      >
        {rows(groups.charts)}
      </Group>
    </div>
  );
}
