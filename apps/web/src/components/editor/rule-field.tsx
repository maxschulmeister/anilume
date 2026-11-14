import { fix, relate, spread, type Property, type Rule, type Solid } from "@color/engine";
import { useApp } from "@/components/app-context";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { setRule, toRules } from "@/lib/edits";
import { ruleChoice, type RuleChoice } from "@/lib/labels";
import { NumberField, OptionField } from "./fields";

interface PropertyInfo {
  readonly label: string;
  readonly max: number;
  readonly step: number;
  readonly digits: number;
  /** The range of a spread rule without a range, as in the engine. */
  readonly range: readonly [number, number];
  readonly solid: (solid: Solid) => number;
}

const info: Record<Property, PropertyInfo> = {
  hue: { label: "Hue", max: 360, step: 1, digits: 1, range: [0, 360], solid: (s) => s.h },
  chroma: { label: "Chroma", max: 0.5, step: 0.005, digits: 3, range: [0.05, 0.25], solid: (s) => s.c },
  lightness: { label: "Lightness", max: 1, step: 0.01, digits: 3, range: [0.45, 0.85], solid: (s) => s.l },
};

const choices: readonly { value: RuleChoice; label: string }[] = [
  { value: "exact", label: "Exact" },
  { value: "follow", label: "Follow" },
  { value: "auto", label: "Auto" },
];

interface RuleFieldProps {
  readonly palette: string;
  readonly property: Property;
  readonly rule: Rule | undefined;
  /** True when the palette is one exact color. A change makes rules from its solid step first. */
  readonly isColor: boolean;
  /** The solid step that the engine calculated, to start an exact value from. */
  readonly solid: Solid;
}

/**
 * How one property of a color gets its value: exact (a value), follow (another color), or auto.
 * Auto is a range for hue, and the natural value of the base for chroma and lightness.
 */
export function RuleField({ palette, property, rule, isColor, solid }: RuleFieldProps) {
  const { config, update } = useApp();
  const { label, max, step, digits, range, solid: fromSolid } = info[property];
  const set = (next: Rule | undefined, key?: string) => update((c) => setRule(isColor ? toRules(c, palette, solid) : c, palette, property, next), key);
  const key = `rule:${palette}:${property}`;
  const current: Rule | undefined = isColor ? fix(Number(fromSolid(solid).toFixed(digits))) : rule;

  // A color can follow each other color that has no count.
  const targets = Object.entries(config.palettes)
    .filter(([name, other]) => name !== palette && other.count === undefined)
    .map(([name]) => name);

  const start = (choice: RuleChoice): Rule | undefined => {
    if (choice === "exact") return fix(Number(fromSolid(solid).toFixed(digits)));
    if (choice === "follow") return relate(targets.includes("brand") ? "brand" : targets[0]!);
    return property === "hue" ? spread() : undefined;
  };
  const shown = current?.rule === "spread" ? (current.range ?? range) : range;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">{label}</legend>
      <div className="flex items-center justify-between gap-3">
        <span aria-hidden="true" className="text-sm">
          {label}
        </span>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label={label}
          value={ruleChoice(current)}
          onValueChange={(value) => value && value !== ruleChoice(current) && set(start(value as RuleChoice))}
        >
          {choices.map((choice) => (
            <ToggleGroupItem key={choice.value} value={choice.value} disabled={choice.value === "follow" && targets.length === 0}>
              {choice.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {current?.rule === "fix" && (
        <div className="grid grid-cols-[1fr_5.5rem] items-center gap-3">
          <input
            type="range"
            aria-label={`${label} slider`}
            className="h-8 w-full accent-primary"
            min={0}
            max={max}
            step={step}
            value={current.value}
            onChange={(event) => set(fix(Number(event.target.value)), key)}
          />
          <NumberField label={`${label} value`} isLabelHidden value={current.value} min={0} max={max} step={step} onChange={(value) => set(fix(value), key)} />
        </div>
      )}
      {current?.rule === "relate" && (
        <div className="grid grid-cols-[1fr_5rem_5rem] gap-2">
          <OptionField
            label="Color"
            value={current.palette}
            options={[...new Set([current.palette, ...targets])].map((name) => ({ value: name, label: name }))}
            onChange={(name) => set({ ...current, palette: name })}
          />
          {property !== "hue" && (
            <NumberField
              label="Factor"
              value={current.factor ?? 1}
              min={0}
              step={0.05}
              onChange={(factor) => set(relate(current.palette, { ...(factor === 1 ? {} : { factor }), ...(current.offset ? { offset: current.offset } : {}) }), key)}
            />
          )}
          <NumberField
            label="Offset"
            className={property === "hue" ? "col-span-2" : undefined}
            value={current.offset ?? 0}
            min={-max}
            max={max}
            step={step}
            onChange={(offset) => set(relate(current.palette, { ...(current.factor === undefined ? {} : { factor: current.factor }), ...(offset === 0 ? {} : { offset }) }), key)}
          />
        </div>
      )}
      {current?.rule === "spread" && (
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="From" value={shown[0]} min={0} max={max} step={step} onChange={(from) => set(spread([from, shown[1]]), key)} />
          <NumberField label="To" value={shown[1]} min={0} max={max} step={step} onChange={(to) => set(spread([shown[0], to]), key)} />
        </div>
      )}
    </fieldset>
  );
}
