import type { Mode } from "@color/engine";
import { ChevronDownIcon, ChevronRightIcon, Trash2Icon, XIcon } from "lucide-react";
import { useId } from "react";
import { useApp } from "@/components/app-context";
import { NameField, SwitchField } from "@/components/editor/fields";
import { RuleField } from "@/components/editor/rule-field";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useGamut } from "@/hooks/use-media";
import { dependentsOf, nameProblem, properties, removePalette, renamePalette, setAdjust, setOverride, shareShape, toColor } from "@/lib/edits";
import type { ColorRow as Row } from "@/lib/groups";
import { parseHex } from "@/lib/hex";
import { colorSource } from "@/lib/labels";
import { mainStepIndex, renameRoles } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { ColorControl } from "./color-picker";
import { Swatch } from "./swatch";

const list = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** The strip before the first result, and for a color without steps. */
function Placeholder({ cells }: { cells: number }) {
  return (
    <div aria-hidden="true" className="flex h-8 gap-px">
      {Array.from({ length: Math.max(cells, 1) }, (_, i) => (
        <div key={i} className={cn("flex-1 bg-muted", swatchShape)} />
      ))}
    </div>
  );
}

const swatchShape = "first:rounded-l-md last:rounded-r-md";

/** One swatch for each step, in one bar. A color with a count shows the main step of each member. */
function Strip({ row, steps }: { row: Row; steps: number }) {
  const { mode } = useApp();
  const isCounted = row.config.count !== undefined;
  const cells = row.palettes.flatMap((palette) => {
    const scale = palette.scales[mode]?.srgb ?? [];
    if (!isCounted) return scale.map((_, index) => ({ palette, index }));
    const index = mainStepIndex(scale);
    return index < 0 ? [] : [{ palette, index }];
  });
  if (cells.length === 0) return <Placeholder cells={row.palettes.length > 0 ? 0 : (row.config.count ?? steps)} />;
  return (
    <div role="group" aria-label={`Steps of ${row.name}`} className="flex h-8">
      {cells.map(({ palette, index }) => (
        <Swatch key={`${palette.name}-${index}`} source={row.name} palette={palette} index={index} canEdit={!isCounted} className={swatchShape} />
      ))}
    </div>
  );
}

/** The steps that are set by hand, each with a button that resets it. */
function HandSteps({ name }: { name: string }) {
  const { config, update } = useApp();
  const steps = Object.entries(config.palettes[name]?.overrides ?? {}).flatMap(([mode, colors]) =>
    Object.entries(colors ?? {}).map(([step, color]) => ({ mode: mode as Mode, step: Number(step), color })),
  );
  if (steps.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <h4 className="text-sm">Steps set by hand</h4>
      <ul className="flex flex-col">
        {steps.map(({ mode, step, color }) => (
          <li key={`${mode}-${step}`} className="flex items-center gap-2 text-sm">
            <span aria-hidden="true" className="size-4 rounded-sm outline -outline-offset-1 outline-black/15 dark:outline-white/15" style={{ background: color }} />
            <span>
              Step {step}, {mode}
            </span>
            <span className="font-mono text-xs text-muted-foreground">{color}</span>
            <Button
              variant="ghost"
              size="icon-sm"
              className="ml-auto"
              aria-label={`Reset step ${step}, ${mode}`}
              onClick={() => update((c) => setOverride(c, name, mode, step, undefined))}
            >
              <XIcon aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The details of a color: the name, adjust for contrast, the advanced rules, and remove. */
function Details({ row, onRenamed }: { row: Row; onRenamed: (name: string) => void }) {
  const { config, update, edit } = useApp();
  const { name, config: palette } = row;
  const solid = row.palettes[0]?.solid;
  const dependents = dependentsOf(config, name);
  const isLast = Object.keys(config.palettes).length === 1;

  return (
    <div className="flex flex-col gap-4 rounded-lg bg-muted/60 p-3">
      <NameField
        name={name}
        problemOf={(draft) => nameProblem(config, draft, name)}
        onRename={(to) => {
          // A role of this color follows the new name, in the same undo step.
          edit((work) => ({
            config: renamePalette(work.config, name, to),
            roles: renameRoles(work.roles, name, to, work.config.palettes[name]?.count !== undefined),
          }));
          onRenamed(to);
        }}
      />
      <SwitchField label="Adjust for contrast" checked={palette.adjust ?? false} onChange={(adjust) => update((c) => setAdjust(c, name, adjust))} />
      <Collapsible>
        <CollapsibleTrigger className="group -mx-1 flex items-center gap-1 rounded-md px-1 py-0.5 text-sm font-medium">
          <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
          Advanced
        </CollapsibleTrigger>
        <CollapsibleContent className="flex flex-col gap-4 pt-3">
          {solid &&
            properties.map((property) => (
              <RuleField key={property} palette={name} property={property} rule={palette[property]} isColor={palette.color !== undefined} solid={solid} />
            ))}
          <HandSteps name={name} />
          {palette.shape && (
            <Button variant="outline" size="sm" className="self-start" onClick={() => update((c) => shareShape(c, name))}>
              Use the shared steps
            </Button>
          )}
        </CollapsibleContent>
      </Collapsible>
      {!isLast && (
        <div className="flex flex-col items-start gap-1.5">
          <Button
            variant="destructive"
            size="sm"
            className="text-negative-11"
            disabled={dependents.length > 0}
            aria-describedby={dependents.length > 0 ? `${name}-dependents` : undefined}
            onClick={() => update((c) => removePalette(c, name))}
          >
            <Trash2Icon aria-hidden="true" />
            Remove color
          </Button>
          {dependents.length > 0 && (
            <p id={`${name}-dependents`} className="text-xs text-muted-foreground">
              {list(dependents)} {dependents.length === 1 ? "follows" : "follow"} this color.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

interface ColorRowProps {
  readonly row: Row;
  /** The number of shared steps, for the placeholder before the first result. */
  readonly steps: number;
  readonly isOpen: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onRenamed: (name: string) => void;
}

/** One color: its name, its color control, its strip, and its details. */
export function ColorRow({ row, steps, isOpen, onOpenChange, onRenamed }: ColorRowProps) {
  const { mode, update } = useApp();
  const gamut = useGamut();
  const id = useId();
  const { name, config: palette } = row;
  const scale = row.palettes[0]?.scales[mode];
  const solidIndex = scale ? mainStepIndex(scale.srgb) : -1;
  const solidHex = scale?.srgb[solidIndex]?.color;
  const source = colorSource(palette);
  const exactHex = palette.color !== undefined ? parseHex(palette.color) : undefined;
  const text = source.kind === "exact" ? (exactHex ?? solidHex ?? "…") : source.kind === "follow" ? `Follows ${source.palette}` : "Auto";

  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-h-7 items-center gap-2">
        <h3 className="min-w-0 flex-1 truncate text-sm font-medium">{name}</h3>
        {palette.count === undefined ? (
          <ColorControl
            label={`${name} color`}
            text={text}
            swatch={scale?.[gamut][solidIndex]?.color}
            value={exactHex ?? solidHex ?? "#808080"}
            onChange={(hex) => update((c) => toColor(c, name, hex), `color:${name}`)}
          />
        ) : (
          <span className="px-2 text-sm text-muted-foreground">{text}</span>
        )}
        <Button variant="ghost" size="icon-sm" aria-label={`Details of ${name}`} aria-expanded={isOpen} aria-controls={id} onClick={() => onOpenChange(!isOpen)}>
          <ChevronDownIcon aria-hidden="true" className={cn("transition-transform", isOpen && "rotate-180")} />
        </Button>
      </div>
      <Strip row={row} steps={steps} />
      <div id={id} hidden={!isOpen} className="pt-1.5">
        {isOpen && <Details row={row} onRenamed={onRenamed} />}
      </div>
    </div>
  );
}
