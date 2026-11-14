import type { Mode, Palette, PaletteConfig } from "@color/engine";
import { Trash2Icon, XIcon } from "lucide-react";
import { useId, useState } from "react";
import { useApp } from "@/components/app-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { modes } from "@/lib/defaults";
import {
  dependentsOf,
  nameProblem,
  properties,
  removePalette,
  renamePalette,
  setAdjust,
  setCount,
  setOverride,
  shapeOf,
  toColor,
  toRules,
  shareShape,
} from "@/lib/edits";
import { ColorField, NumberField, OptionField, SwitchField } from "./fields";
import { RuleField } from "./rule-field";

const list = (names: readonly string[]) => names.map((name) => `“${name}”`).join(", ");

function NameField({ name, onRenamed }: { name: string; onRenamed: (name: string) => void }) {
  const { config, update } = useApp();
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const problem = draft === null || draft === name ? undefined : nameProblem(config, draft, name);
  const commit = () => {
    if (draft !== null && draft !== name && !problem) {
      update((c) => renamePalette(c, name, draft));
      onRenamed(draft);
    }
    setDraft(null);
  };
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        Name
      </Label>
      <Input
        id={id}
        spellCheck={false}
        autoComplete="off"
        value={draft ?? name}
        aria-invalid={problem ? true : undefined}
        aria-describedby={`${id}-hint`}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      />
      <p id={`${id}-hint`} className={problem ? "text-xs text-negative-11" : "text-xs text-muted-foreground"}>
        {problem ?? `The name is in the CSS variables, for example --${draft ?? name}-9.`}
      </p>
    </div>
  );
}

function Overrides({ name, palette, results }: { name: string; palette: PaletteConfig; results: readonly Palette[] }) {
  const { update } = useApp();
  const [mode, setMode] = useState<Mode>("light");
  const [step, setStep] = useState("1");
  const steps = results[0]?.scales[mode]?.srgb ?? [];
  const current = Object.entries(palette.overrides ?? {}).flatMap(([m, colors]) =>
    Object.entries(colors ?? {}).map(([s, color]) => ({ mode: m as Mode, step: Number(s), color })),
  );
  const chosen = steps[Number(step) - 1] ? step : "1";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-0.5">
        <h4 className="text-xs font-medium">Overrides</h4>
        <p className="text-xs leading-snug text-pretty text-muted-foreground">
          An override sets the color of one step. It stays when other values change.
        </p>
      </div>
      {current.length > 0 && (
        <ul className="flex flex-col gap-2">
          {current.map((override) => (
            <li key={`${override.mode}-${override.step}`} className="flex items-end gap-2">
              <ColorField
                className="flex-1"
                label={`Step ${override.step}, ${override.mode}`}
                value={override.color}
                onChange={(color) => update((c) => setOverride(c, name, override.mode, override.step, color), `override:${name}:${override.mode}:${override.step}`)}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove the override of step ${override.step}, ${override.mode}`}
                onClick={() => update((c) => setOverride(c, name, override.mode, override.step, undefined))}
              >
                <XIcon aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {steps.length > 0 && (
        <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
          <OptionField label="Mode" value={mode} options={modes.map((m) => ({ value: m, label: m === "light" ? "Light" : "Dark" }))} onChange={setMode} />
          <OptionField
            label="Step"
            value={chosen}
            options={steps.map((s, i) => ({ value: String(i + 1), label: `${i + 1} (${s.category})` }))}
            onChange={setStep}
          />
          <Button
            variant="outline"
            onClick={() => update((c) => setOverride(c, name, mode, Number(chosen), steps[Number(chosen) - 1]!.color))}
          >
            Add override
          </Button>
        </div>
      )}
    </div>
  );
}

interface PaletteEditorProps {
  readonly name: string;
  readonly palette: PaletteConfig;
  /** The palettes that the engine made from this one: one, or one for each color of a set. */
  readonly results: readonly Palette[];
  readonly onRenamed: (name: string) => void;
}

/** The controls of one palette. */
export function PaletteEditor({ name, palette, results, onRenamed }: PaletteEditorProps) {
  const { config, update } = useApp();
  const first = results[0];
  const solidHex = first?.scales.light?.srgb.find((step) => step.category === "solid")?.color;
  const isColor = palette.color !== undefined;
  const hasSpread = properties.some((property) => palette[property]?.rule === "spread");
  const dependents = dependentsOf(config, name);
  const isLast = Object.keys(config.palettes).length === 1;

  return (
    <div className="flex flex-col gap-5 pt-1 pb-2">
      <NameField name={name} onRenamed={onRenamed} />

      <div className="flex flex-col gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label={`How to set the color of ${name}`}
          value={isColor ? "color" : "rules"}
          onValueChange={(value) => {
            if (value === "color" && !isColor) update((c) => toColor(c, name, solidHex ?? "#3d63dd"));
            if (value === "rules" && isColor && first) update((c) => toRules(c, name, first.solid));
          }}
        >
          <ToggleGroupItem value="color">One color</ToggleGroupItem>
          <ToggleGroupItem value="rules" disabled={isColor && !first}>
            Rules
          </ToggleGroupItem>
        </ToggleGroup>

        {isColor ? (
          <ColorField label="Color of the solid step" value={palette.color} hex={solidHex} onChange={(color) => update((c) => toColor(c, name, color), `color:${name}`)} />
        ) : (
          <>
            {properties.map((property) => (
              <RuleField key={property} palette={name} property={property} rule={palette[property]} solid={first?.solid} />
            ))}
            {hasSpread && (
              <NumberField
                label="Number of palettes in the set"
                className="w-48"
                value={palette.count ?? 1}
                min={1}
                max={16}
                isInteger
                onChange={(count) => update((c) => setCount(c, name, count), `count:${name}`)}
              />
            )}
          </>
        )}
      </div>

      <SwitchField
        label="Let the engine adjust the color"
        description="When a contrast limit fails for the solid step, the engine moves its lightness."
        checked={palette.adjust ?? false}
        onChange={(adjust) => update((c) => setAdjust(c, name, adjust))}
      />

      {palette.shape && (
        <div className="flex flex-col items-start gap-1.5">
          <p className="text-xs leading-snug text-muted-foreground">
            This palette has its own steps:{" "}
            {Object.entries(palette.shape)
              .map(([category, count]) => `${category} ${count}`)
              .join(", ")}
            .
          </p>
          <Button variant="outline" size="sm" onClick={() => update((c) => shareShape(c, name))}>
            Use the shared steps ({Object.values(shapeOf(config)).reduce((sum, count) => sum + count, 0)})
          </Button>
        </div>
      )}

      <Overrides name={name} palette={palette} results={results} />

      {!isLast && (
        <div className="flex flex-col items-start gap-1.5">
          {dependents.length > 0 ? (
            <p className="text-xs leading-snug text-muted-foreground">
              You cannot remove this palette while {list(dependents)} {dependents.length === 1 ? "follows" : "follow"} it. Change those rules first.
            </p>
          ) : (
            <Button variant="destructive" size="sm" onClick={() => update((c) => removePalette(c, name))}>
              <Trash2Icon aria-hidden="true" />
              Remove palette
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
