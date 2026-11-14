import type { Palette } from "@color/engine";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
const WIDTH = 320;
const HEIGHT = 140;
const GAP = 2;

/** Example data that is the same on each render. */
const value = (series: number, month: number) => 14 + ((series * 13 + month * 7 + series * month * 3) % 17) * 2;

/** A stacked bar chart with one color for each chart palette. Neighbor segments show how well the colors separate. */
export function Chart({ palettes }: { palettes: readonly Palette[] }) {
  const totals = months.map((_, month) => palettes.reduce((sum, _palette, series) => sum + value(series, month), 0));
  const scale = (HEIGHT - 18) / Math.max(...totals);
  const band = WIDTH / months.length;
  const barWidth = band * 0.62;

  return (
    <figure className="flex flex-col gap-3">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`Example chart: requests for each month, in ${palettes.length} series`} className="w-full">
        {months.map((month, m) => {
          let y = HEIGHT - 16;
          return (
            <g key={month}>
              {palettes.map((palette, s) => {
                const height = value(s, m) * scale;
                y -= height;
                return (
                  <rect
                    key={palette.name}
                    x={m * band + (band - barWidth) / 2}
                    y={y + GAP / 2}
                    width={barWidth}
                    height={Math.max(height - GAP, 1)}
                    rx={2}
                    fill={`var(--pv-chart-${s + 1})`}
                  />
                );
              })}
              <text x={m * band + band / 2} y={HEIGHT - 3} textAnchor="middle" className="fill-muted-foreground text-[10px]">
                {month}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {palettes.map((palette, s) => (
            <li key={palette.name} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-xs" style={{ background: `var(--pv-chart-${s + 1})` }} />
              {palette.name}
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
