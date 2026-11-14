import type { PaletteConfig } from "@color/engine";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { addPalette, properties } from "@/lib/edits";
import { useGamut } from "@/hooks/use-media";
import { Section } from "./fields";
import { PaletteEditor } from "./palette-editor";

const ruleNames = { fix: "fixed", relate: "follows", spread: "spread" } as const;

/** One line that tells how the palette gets its color. */
function summary(palette: PaletteConfig): string {
  if (palette.color !== undefined) return palette.color;
  const hue = palette.hue;
  const parts = [
    hue?.rule === "fix" ? `hue ${hue.value}` : hue?.rule === "relate" ? `hue of ${hue.palette}` : hue ? "hue spread" : "",
    ...properties.slice(1).flatMap((property) => (palette[property] ? [`${property} ${ruleNames[palette[property].rule]}`] : [])),
    palette.count ? `${palette.count} palettes` : "",
  ];
  return parts.filter(Boolean).join(", ");
}

/** The palettes of the config. One is open at a time. */
export function PaletteList() {
  const { config, result, update } = useApp();
  const gamut = useGamut();
  const [open, setOpen] = useState<string | null>(null);

  const add = () => {
    const { config: next, name } = addPalette(config);
    update(() => next);
    setOpen(name);
  };

  return (
    <Section
      title="Palettes"
      description="Each palette is a scale of steps around one solid color."
      action={
        <Button variant="outline" size="sm" onClick={add}>
          <PlusIcon aria-hidden="true" />
          Add palette
        </Button>
      }
    >
      <ul className="flex flex-col gap-1">
        {Object.entries(config.palettes).map(([name, palette]) => {
          const results = result?.palettes.filter((p) => p.source === name) ?? [];
          const solids = results.map((p) => p.scales.light?.[gamut].find((step) => step.category === "solid")?.color ?? "transparent");
          return (
            <li key={name}>
              <Collapsible open={open === name} onOpenChange={(isOpen) => setOpen(isOpen ? name : null)} className="rounded-xl data-open:bg-muted/60">
                <CollapsibleTrigger className="group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-muted">
                  <span aria-hidden="true" className="flex size-7 shrink-0 overflow-hidden rounded-md outline -outline-offset-1 outline-black/10 dark:outline-white/10">
                    {solids.map((color, i) => (
                      <span key={i} className="flex-1" style={{ background: color }} />
                    ))}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">
                      {name}
                      <span className="sr-only">, </span>
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{summary(palette)}</span>
                  </span>
                  <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
                </CollapsibleTrigger>
                <CollapsibleContent className="px-2.5">
                  <PaletteEditor name={name} palette={palette} results={results} onRenamed={setOpen} />
                </CollapsibleContent>
              </Collapsible>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
