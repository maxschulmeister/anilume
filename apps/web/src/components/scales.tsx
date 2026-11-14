import type { Mode, Palette, PaletteResult, Step } from "@color/engine";
import { memo } from "react";
import { useApp } from "@/components/app-context";
import { useGamut } from "@/hooks/use-media";
import { modes } from "@/lib/defaults";

const sourceLabels: Record<Step["source"], string | null> = { ladder: null, adjusted: "moved", override: "override" };

/** The neighbor steps of one category, as one header cell. */
function categorySpans(steps: readonly Step[]): { category: string; span: number }[] {
  const spans: { category: string; span: number }[] = [];
  for (const step of steps) {
    const last = spans.at(-1);
    if (last?.category === step.category) last.span++;
    else spans.push({ category: step.category, span: 1 });
  }
  return spans;
}

const rowHeader = "sticky left-0 bg-background py-1 pr-3 text-left text-xs font-normal whitespace-nowrap text-muted-foreground";

function ModeRows({ palette, mode, background }: { palette: Palette; mode: Mode; background: string }) {
  const gamut = useGamut();
  const scales = palette.scales[mode];
  if (!scales) return null;
  const label = mode === "light" ? "Light" : "Dark";
  return (
    <>
      <tr>
        <th scope="row" className={rowHeader}>
          <span className="font-medium text-foreground">{label}</span>
        </th>
        {scales[gamut].map((step, i) => (
          <td key={i} className="p-0" style={{ background }}>
            <div className="m-1.5 h-9 rounded-md" style={{ background: step.color }} />
          </td>
        ))}
      </tr>
      <tr>
        <th scope="row" className={rowHeader}>
          sRGB
        </th>
        {scales.srgb.map((step, i) => (
          <td key={i} className="px-1 py-1 text-center font-mono text-[0.6875rem]">
            {step.color}
            {sourceLabels[step.source] && <span className="block font-sans font-medium text-warning-11">{sourceLabels[step.source]}</span>}
          </td>
        ))}
      </tr>
      <tr>
        <th scope="row" className={rowHeader}>
          WCAG 2
        </th>
        {scales.srgb.map((step, i) => (
          <td key={i} className="px-1 py-1 text-center text-xs tabular-nums">
            {step.contrast.wcag.toFixed(2)}
          </td>
        ))}
      </tr>
      <tr>
        <th scope="row" className={`${rowHeader} pb-3`}>
          APCA
        </th>
        {scales.srgb.map((step, i) => (
          <td key={i} className="px-1 pt-1 pb-3 text-center text-xs tabular-nums">
            {Math.abs(step.contrast.apca).toFixed(0)}
          </td>
        ))}
      </tr>
    </>
  );
}

const ScaleTable = memo(function ScaleTable({ palette, contexts }: { palette: Palette; contexts: PaletteResult["contexts"] }) {
  const steps = palette.scales.light?.srgb ?? palette.scales.dark?.srgb ?? [];
  const { l, c, h } = palette.solid;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h3 className="text-sm font-medium">{palette.name}</h3>
        <p className="font-mono text-xs text-muted-foreground">
          oklch({l.toFixed(3)} {c.toFixed(3)} {h.toFixed(1)})
        </p>
      </div>
      {/* The table can be wider than a small screen. Then it scrolls, also with the keyboard. */}
      <div role="region" aria-label={`Steps of ${palette.name}`} tabIndex={0} className="overflow-x-auto rounded-md">
        <table className="border-separate border-spacing-0">
          <caption className="sr-only">
            The steps of {palette.name} in light and dark mode, with the contrast of each step against the page background.
          </caption>
          <thead>
            <tr>
              <th scope="col" className={rowHeader}>
                Category
              </th>
              {categorySpans(steps).map(({ category, span }, i) => (
                <th key={i} scope="colgroup" colSpan={span} className="px-1 py-1 text-center text-xs font-normal text-muted-foreground">
                  <span className="block truncate">{category}</span>
                </th>
              ))}
            </tr>
            <tr>
              <th scope="col" className={rowHeader}>
                Step
              </th>
              {steps.map((_, i) => (
                <th key={i} scope="col" className="min-w-16 px-1 py-1 text-center text-xs font-medium tabular-nums">
                  {i + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {modes.map((mode) => (
              <ModeRows key={mode} palette={palette} mode={mode} background={contexts[mode]!} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
});

/** Each palette as a table: its steps in each mode, and the contrast of each step. */
export function Scales() {
  const { result } = useApp();
  if (!result) return null;
  const sources = [...new Set(result.palettes.map((palette) => palette.source))];

  return (
    <div className="flex flex-col gap-8">
      <h2 className="sr-only">Scales</h2>
      <p className="max-w-prose text-sm text-pretty text-muted-foreground">
        Each step is shown on the page background of its mode. The contrast is measured against that background: WCAG 2 as a ratio, APCA as Lc.
      </p>
      {sources.map((source) => (
        <div key={source} className="flex flex-wrap gap-x-8 gap-y-6">
          {result.palettes
            .filter((palette) => palette.source === source)
            .map((palette) => (
              <ScaleTable key={palette.name} palette={palette} contexts={result.contexts} />
            ))}
        </div>
      ))}
    </div>
  );
}
