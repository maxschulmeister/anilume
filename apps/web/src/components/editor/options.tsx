import { useApp } from "@/components/app-context";
import { Button } from "@/components/ui/button";
import { defaultBackgrounds, modes } from "@/lib/defaults";
import { setBackground, setDistance, setStrict } from "@/lib/edits";
import { ColorField, NumberField, Section, SwitchField } from "./fields";

/** The page background of each mode. */
export function Backgrounds() {
  const { config, update } = useApp();
  return (
    <Section title="Page backgrounds" description="The contrast of each step is measured against the page background of its mode.">
      <div className="grid grid-cols-2 gap-3">
        {modes.map((mode) => (
          <div key={mode} className="flex flex-col items-start gap-1.5">
            <ColorField
              label={mode === "light" ? "Light mode" : "Dark mode"}
              value={config.contexts?.[mode]}
              placeholder={defaultBackgrounds[mode]}
              onChange={(color) => update((c) => setBackground(c, mode, color), `background:${mode}`)}
            />
            {config.contexts?.[mode] !== undefined && (
              <Button variant="ghost" size="xs" onClick={() => update((c) => setBackground(c, mode, undefined))}>
                Use {defaultBackgrounds[mode]}
              </Button>
            )}
          </div>
        ))}
      </div>
    </Section>
  );
}

/** Distance and strict mode. */
export function Options() {
  const { config, update } = useApp();
  return (
    <Section title="Checks">
      <NumberField
        label="Minimum distance between palettes (CIEDE2000)"
        className="w-full"
        value={config.distance?.minimum ?? 10}
        min={0}
        max={100}
        onChange={(minimum) => update((c) => setDistance(c, { minimum: minimum === 10 ? undefined : minimum }), "distance")}
      />
      <SwitchField
        label="Measure for color vision deficiencies"
        description="The distance is also measured as seen with protan, deutan and tritan vision. The calculation takes longer."
        checked={config.distance?.deficiencies ?? false}
        onChange={(deficiencies) => update((c) => setDistance(c, { deficiencies }))}
      />
      <SwitchField
        label="Strict mode"
        description="A contrast limit that fails is an error, not a warning."
        checked={config.strict ?? false}
        onChange={(strict) => update((c) => setStrict(c, strict))}
      />
    </Section>
  );
}
