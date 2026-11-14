import type { Diagnostic, Mode } from "@color/engine";
import { ChevronDownIcon, Trash2Icon, XIcon } from "lucide-react";
import { useId, useState, type FocusEvent, type KeyboardEvent } from "react";
import { useApp } from "@/components/app-context";
import { DisclosureTrigger } from "@/components/disclosure";
import { NameField, SwitchField } from "@/components/editor/fields";
import { RuleField } from "@/components/editor/rule-field";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";
import { useGamut } from "@/hooks/use-media";
import { dependentsOf, nameProblem, properties, renamePalette, setAdjust, setOverride, shareShape, toColor } from "@/lib/edits";
import type { ColorRow as Row } from "@/lib/groups";
import { parseHex } from "@/lib/hex";
import { stepIssues } from "@/lib/issues";
import { colorSource, list, sourceHint } from "@/lib/labels";
import { mainStepIndex, renameRoles } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { ColorControl } from "./color-picker";
import { Swatch } from "./swatch";

const swatchShape = "first:rounded-l-md last:rounded-r-md";
/** One empty list for each swatch without issues, so that the swatch does not render again. */
const noIssues: readonly Diagnostic[] = [];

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

/** The keys that move the focus in a strip, to a place from the current place. */
const moves: Record<string, (current: number, last: number) => number> = {
  ArrowLeft: (current) => current - 1,
  ArrowRight: (current) => current + 1,
  Home: () => 0,
  End: (_, last) => last,
};

/**
 * One swatch for each step, in one bar. A color with a count shows the main step of each member.
 * The strip is one stop for the Tab key; the arrow keys, Home and End move between its swatches.
 */
function Strip({ row, steps }: { row: Row; steps: number }) {
  const { mode, result } = useApp();
  const gamut = useGamut();
  const [active, setActive] = useState(0);
  const isCounted = row.config.count !== undefined;
  const cells = row.palettes.flatMap((palette) => {
    const scale = palette.scales[mode];
    if (!scale) return [];
    const main = mainStepIndex(scale.srgb);
    const indexes = isCounted ? (main < 0 ? [] : [main]) : scale.srgb.map((_, index) => index);
    return indexes.map((index) => ({ palette: palette.name, scale, index, isMain: index === main }));
  });
  if (cells.length === 0) return <Placeholder cells={row.palettes.length > 0 ? 0 : (row.config.count ?? steps)} />;
  const tabStop = Math.min(active, cells.length - 1);

  // The events of the swatch panels come here too, through the portal. Only the keys on a swatch move the focus.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const move = moves[event.key];
    const swatches = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-swatch]")];
    const current = swatches.indexOf(event.target as HTMLElement);
    if (!move || current < 0) return;
    event.preventDefault();
    swatches[Math.min(Math.max(move(current, swatches.length - 1), 0), swatches.length - 1)]?.focus();
  };
  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    const cell = (event.target as HTMLElement).dataset.cell;
    if (cell !== undefined && event.currentTarget.contains(event.target)) setActive(Number(cell));
  };

  return (
    <div role="toolbar" aria-label={`Steps of ${row.name}`} className="flex h-8" onKeyDown={onKeyDown} onFocus={onFocus}>
      {cells.map(({ palette, scale, index, isMain }, cell) => {
        const step = scale.srgb[index]!;
        const issues = result ? stepIssues(result.diagnostics, palette, mode, index + 1, isMain) : noIssues;
        return (
          <Swatch
            key={`${palette}-${index}`}
            source={row.name}
            palette={palette}
            index={index}
            cell={cell}
            mode={mode}
            gamut={gamut}
            color={step.color}
            shown={scale[gamut][index]!.color}
            isLight={step.oklch[0] > 0.65}
            isSetByHand={step.source === "override"}
            issues={issues.length > 0 ? issues : noIssues}
            canEdit={!isCounted}
            isTabStop={cell === tabStop}
            className={swatchShape}
          />
        );
      })}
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

/** The details of a color: the name, the advanced rules with adjust for contrast, and remove. */
function Details({ row, onRenamed, onRemove }: { row: Row; onRenamed: (name: string) => void; onRemove: () => void }) {
  const { config, edit, update } = useApp();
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
      <Collapsible>
        <DisclosureTrigger>Advanced</DisclosureTrigger>
        <CollapsibleContent className="flex flex-col gap-4 pt-3">
          {solid &&
            properties.map((property) => (
              <RuleField key={property} palette={name} property={property} rule={palette[property]} isColor={palette.color !== undefined} solid={solid} />
            ))}
          <SwitchField
            label="Adjust for contrast"
            help="The app changes this color a little to reach the contrast targets."
            checked={palette.adjust ?? false}
            onChange={(adjust) => update((c) => setAdjust(c, name, adjust))}
          />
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
            onClick={onRemove}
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
  /** A key that stays the same when the color gets a new name. The focus code finds the row with it. */
  readonly rowKey: string;
  /** The number of shared steps, for the placeholder before the first result. */
  readonly steps: number;
  readonly isOpen: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onRenamed: (name: string) => void;
  readonly onRemove: () => void;
  /** The color picker of the row opens or closes. While it is open, the row stays in its group. */
  readonly onPickerOpenChange: (open: boolean) => void;
}

/** One color: its name, its color control, its strip, and its details. */
export function ColorRow({ row, rowKey, steps, isOpen, onOpenChange, onRenamed, onRemove, onPickerOpenChange }: ColorRowProps) {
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
    <div data-row={rowKey} className="flex flex-col gap-1">
      <div className="flex min-h-7 items-center gap-2">
        <h3 className="min-w-0 flex-1 truncate text-sm font-medium">{name}</h3>
        {palette.count === undefined ? (
          <ColorControl
            label={`${name} color`}
            text={text}
            hint={sourceHint(palette)}
            // An exact color shows as it is, also when its main step is set by hand: the swatch and the text are one value.
            swatch={exactHex ?? scale?.[gamut][solidIndex]?.color}
            value={exactHex ?? solidHex ?? "#808080"}
            onChange={(hex) => update((c) => toColor(c, name, hex), `color:${name}`)}
            onOpenChange={onPickerOpenChange}
          />
        ) : (
          <span className="px-2 text-sm text-muted-foreground">{text}</span>
        )}
        <Button
          data-details
          variant="ghost"
          size="icon-sm"
          aria-label={`Details of ${name}`}
          aria-expanded={isOpen}
          aria-controls={id}
          onClick={() => onOpenChange(!isOpen)}
        >
          <ChevronDownIcon aria-hidden="true" className={cn("transition-transform", isOpen && "rotate-180")} />
        </Button>
      </div>
      <Strip row={row} steps={steps} />
      <div id={id} hidden={!isOpen} className="pt-1.5">
        {isOpen && <Details row={row} onRenamed={onRenamed} onRemove={onRemove} />}
      </div>
    </div>
  );
}
