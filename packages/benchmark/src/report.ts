import type { BenchmarkResult } from "./leave-one-out.ts";

/** Aligns the first column to the left and the other columns to the right. */
function table(rows: string[][]): string {
  const widths = rows[0]!.map((_, col) => Math.max(...rows.map((row) => row[col]!.length)));
  return rows
    .map((row) =>
      row.map((cell, col) => (col === 0 ? cell.padEnd(widths[col]!) : cell.padStart(widths[col]!))).join("  "),
    )
    .join("\n");
}

const format = (score: number) => score.toFixed(3);

/** Formats a summary table of generator by mode, then a table of each scale. */
export function formatReport(results: readonly BenchmarkResult[]): string {
  const generators = [...new Set(results.map((r) => r.generator))];
  const modes = [...new Set(results.map((r) => r.mode))];
  const find = (generator: string, mode: string) =>
    results.find((r) => r.generator === generator && r.mode === mode)!;

  const summary = table([
    ["generator", ...modes],
    ...generators.map((g) => [g, ...modes.map((m) => format(find(g, m).score))]),
  ]);
  const scales = table([
    ["scale", ...results.map((r) => `${r.generator} ${r.mode}`)],
    ...results[0]!.scales.map(({ name }) => [
      name,
      ...results.map((r) => format(r.scales.find((scale) => scale.name === name)!.score)),
    ]),
  ]);
  return ["Mean CIEDE2000 to the official scale. Lower is better.", "", summary, "", scales].join("\n");
}
