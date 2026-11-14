import { useState } from "react";
import { useApp } from "@/components/app-context";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { activePresets, applyCategorical, applyNeutral, applySemantics, tintSource, type NeutralPreset, type SemanticsPreset } from "@/lib/edits";
import { NumberField, Section } from "./fields";

const neutralOptions: readonly { value: NeutralPreset; label: string }[] = [
  { value: "pure", label: "Pure" },
  { value: "tinted", label: "Tinted" },
  { value: "harmonic", label: "Harmonic" },
];

const semanticsOptions: readonly { value: SemanticsPreset; label: string }[] = [
  { value: "classic", label: "Classic" },
  { value: "withoutRedGreen", label: "Without red and green" },
];

function PresetRow({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-xs font-medium">{label}</h3>
        <p className="text-xs leading-snug text-pretty text-muted-foreground">{hint}</p>
      </div>
      {children}
    </div>
  );
}

/** One-click presets. Each sets palettes with fixed names, so a second click replaces the first. */
export function Presets() {
  const { config, update } = useApp();
  const active = activePresets(config);
  const source = tintSource(config);
  const [count, setCount] = useState(active.categorical ?? 5);

  return (
    <Section title="Presets" description="A preset sets palettes with one click. You can change them after that.">
      <PresetRow label="Neutral" hint={source ? `A gray palette. Tinted and harmonic use the hue of “${source}”.` : "A gray palette."}>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Neutral preset"
          value={active.neutral ?? ""}
          onValueChange={(value) => value && update((c) => applyNeutral(c, value as NeutralPreset))}
        >
          {neutralOptions.map((option) => (
            <ToggleGroupItem key={option.value} value={option.value} disabled={option.value !== "pure" && !source}>
              {option.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </PresetRow>

      <PresetRow label="Semantics" hint="Negative, warning, positive and info. The set without red and green also measures the distance for color vision deficiencies.">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Semantics preset"
          value={active.semantics ?? ""}
          onValueChange={(value) => value && update((c) => applySemantics(c, value as SemanticsPreset))}
        >
          {semanticsOptions.map((option) => (
            <ToggleGroupItem key={option.value} value={option.value}>
              {option.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </PresetRow>

      <PresetRow label="Chart colors" hint="A set of colors that are easy to tell apart, as the palette “series”.">
        <div className="flex items-end gap-2">
          <NumberField label="Number of colors" className="w-32" value={count} min={1} max={16} isInteger onChange={setCount} />
          <Button variant="outline" onClick={() => update((c) => applyCategorical(c, count))}>
            {config.palettes.series ? "Replace chart colors" : "Add chart colors"}
          </Button>
        </div>
      </PresetRow>
    </Section>
  );
}
