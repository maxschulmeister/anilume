import { RotateCcwIcon, SlidersHorizontalIcon } from "lucide-react";
import { useApp } from "@/components/app-context";
import { Choice } from "@/components/choice";
import { ColorControl } from "@/components/colors/color-picker";
import { SwitchField } from "@/components/editor/fields";
import { Button } from "@/components/ui/button";

import { defaultBackgrounds, modes } from "@/lib/defaults";
import { setBackground, setDistance, setTextContrast, textContrast, type TextContrast } from "@/lib/edits";
import { parseHex } from "@/lib/hex";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      {children}
    </div>
  );
}

interface SettingsProps {
  readonly onCustomizeSteps: () => void;
  readonly onStartOver: () => void;
}

/** The settings for all colors: the backgrounds, the text contrast, the check for color blindness, the steps. */
export function Settings({ onCustomizeSteps, onStartOver }: SettingsProps) {
  const { config, update } = useApp();
  const text = textContrast(config);

  return (
    <div className="flex flex-col">
      <h2 className="sr-only">Settings</h2>
      <div className="flex flex-col gap-2 p-3">
        <span className="text-sm font-medium">Background</span>
        {modes.map((mode) => {
          const value = config.contexts?.[mode] ?? defaultBackgrounds[mode];
          const hex = parseHex(value);
          return (
            <Row key={mode} label={mode === "light" ? "Light" : "Dark"}>
              <ColorControl
                label={`${mode === "light" ? "Light" : "Dark"} background`}
                text={hex ?? value}
                swatch={value}
                value={hex ?? defaultBackgrounds[mode]}
                onChange={(color) => update((c) => setBackground(c, mode, color === defaultBackgrounds[mode] ? undefined : color), `background:${mode}`)}
              />
            </Row>
          );
        })}
      </div>
      <div className="flex flex-col gap-2 border-t p-3">
        {text !== "none" && (
          <Row label="Text contrast">
            <Choice<TextContrast>
              label="Text contrast"
              value={text === "other" ? undefined : text}
              options={[
                { value: "aa", label: "AA 4.5" },
                { value: "aaa", label: "AAA 7" },
              ]}
              onChange={(level) => update((c) => setTextContrast(c, level))}
            />
          </Row>
        )}
        <SwitchField
          label="Check for color blindness"
          checked={config.distance?.deficiencies ?? false}
          onChange={(deficiencies) => update((c) => setDistance(c, { deficiencies }))}
        />
      </div>
      <div className="flex flex-col items-start gap-1 border-t p-2">
        <Button variant="ghost" size="sm" onClick={onCustomizeSteps}>
          <SlidersHorizontalIcon aria-hidden="true" />
          Customize steps
        </Button>
        <Button variant="ghost" size="sm" onClick={onStartOver}>
          <RotateCcwIcon aria-hidden="true" />
          Start over
        </Button>
      </div>
    </div>
  );
}
