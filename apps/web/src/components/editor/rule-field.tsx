import { fix, relate, spread, type Property, type Rule, type Solid } from "@color/engine";
import { useApp } from "@/components/app-context";
import { setRule } from "@/lib/edits";
import { NumberField, OptionField } from "./fields";

type Kind = Rule["rule"] | "natural";

interface PropertyInfo {
  readonly label: string;
  readonly max: number;
  readonly step: number;
  readonly digits: number;
  /** The range of a spread rule without a range, as in the engine. */
  readonly range: readonly [number, number];
  readonly solid: (solid: Solid) => number;
  readonly fallback: number;
}

const info: Record<Property, PropertyInfo> = {
  hue: { label: "Hue", max: 360, step: 1, digits: 1, range: [0, 360], solid: (s) => s.h, fallback: 250 },
  chroma: { label: "Chroma", max: 0.5, step: 0.005, digits: 3, range: [0.05, 0.25], solid: (s) => s.c, fallback: 0.15 },
  lightness: { label: "Lightness", max: 1, step: 0.01, digits: 3, range: [0.45, 0.85], solid: (s) => s.l, fallback: 0.6 },
};

const kindLabels: Record<Kind, string> = {
  natural: "Natural value",
  fix: "Fixed value",
  relate: "Follow a palette",
  spread: "Spread in a range",
};

interface RuleFieldProps {
  readonly palette: string;
  readonly property: Property;
  readonly rule: Rule | undefined;
  /** The solid step that the engine calculated, to start a fixed value from. */
  readonly solid: Solid | undefined;
}

/** The rule of one property of a palette: its type, and the values of that type. */
export function RuleField({ palette, property, rule, solid }: RuleFieldProps) {
  const { config, update } = useApp();
  const { label, max, step, digits, range, solid: fromSolid, fallback } = info[property];
  const set = (next: Rule | undefined, key?: string) => update((c) => setRule(c, palette, property, next), key);
  const key = `rule:${palette}:${property}`;

  // A palette can follow each other palette that is not a set.
  const targets = Object.entries(config.palettes)
    .filter(([name, other]) => name !== palette && other.count === undefined)
    .map(([name]) => name);

  const start = (kind: Kind): Rule | undefined => {
    if (kind === "fix") return fix(Number((solid ? fromSolid(solid) : fallback).toFixed(digits)));
    if (kind === "relate") return relate(targets[0]!);
    if (kind === "spread") return spread();
    return undefined;
  };

  const kinds: Kind[] = property === "hue" ? ["fix", "relate", "spread"] : ["natural", "fix", "relate", "spread"];
  const shown = rule?.rule === "spread" ? (rule.range ?? range) : range;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">{label}</legend>
      <OptionField<Kind>
        label={label}
        value={rule?.rule ?? "natural"}
        options={kinds.map((kind) => ({ value: kind, label: kindLabels[kind], isDisabled: kind === "relate" && targets.length === 0 }))}
        onChange={(kind) => set(start(kind))}
      />
      {rule?.rule === "fix" && (
        <div className="grid grid-cols-[1fr_5.5rem] items-end gap-2">
          <input
            type="range"
            aria-label={`${label}: fixed value`}
            className="h-8 w-full accent-primary"
            min={0}
            max={max}
            step={step}
            value={rule.value}
            onChange={(event) => set(fix(Number(event.target.value)), key)}
          />
          <NumberField label="Value" value={rule.value} min={0} max={max} step={step} onChange={(value) => set(fix(value), key)} />
        </div>
      )}
      {rule?.rule === "relate" && (
        <div className="grid grid-cols-[1fr_5rem_5rem] gap-2">
          <OptionField
            label="Palette"
            value={rule.palette}
            options={[...new Set([rule.palette, ...targets])].map((name) => ({ value: name, label: name }))}
            onChange={(name) => set({ ...rule, palette: name })}
          />
          {property !== "hue" && (
            <NumberField
              label="Factor"
              value={rule.factor ?? 1}
              min={0}
              step={0.05}
              onChange={(factor) => set(relate(rule.palette, { ...(factor === 1 ? {} : { factor }), ...(rule.offset ? { offset: rule.offset } : {}) }), key)}
            />
          )}
          <NumberField
            label="Offset"
            className={property === "hue" ? "col-span-2" : undefined}
            value={rule.offset ?? 0}
            min={-max}
            max={max}
            step={step}
            onChange={(offset) => set(relate(rule.palette, { ...(rule.factor === undefined ? {} : { factor: rule.factor }), ...(offset === 0 ? {} : { offset }) }), key)}
          />
        </div>
      )}
      {rule?.rule === "spread" && (
        <div className="grid grid-cols-2 gap-2">
          {/* A new range keeps the excluded hues of the rule. */}
          <NumberField label="From" value={shown[0]} min={0} max={max} step={step} onChange={(from) => set({ ...rule, range: [from, shown[1]] }, key)} />
          <NumberField label="To" value={shown[1]} min={0} max={max} step={step} onChange={(to) => set({ ...rule, range: [shown[0], to] }, key)} />
        </div>
      )}
    </fieldset>
  );
}
