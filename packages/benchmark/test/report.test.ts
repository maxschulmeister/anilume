import { expect, test } from "vitest";
import { formatReport } from "../src/report.ts";
import type { BenchmarkResult } from "../src/leave-one-out.ts";

const result = (generator: string, mode: "light" | "dark", score: number): BenchmarkResult => ({
  generator,
  mode,
  score,
  scales: [
    { name: "blue", kind: "color", score, steps: [] },
    { name: "gray", kind: "gray", score: score / 2, steps: [] },
  ],
});

test("prints one score for each generator and each mode, then each scale", () => {
  const report = formatReport([
    result("radix", "light", 2.1984),
    result("radix", "dark", 2.2512),
    result("fit", "light", 1.5),
    result("fit", "dark", 1.25),
  ]);
  expect(report).toBe(
    [
      "Mean CIEDE2000 to the official scale. Lower is better.",
      "",
      "generator  light   dark",
      "radix      2.198  2.251",
      "fit        1.500  1.250",
      "",
      "scale  radix light  radix dark  fit light  fit dark",
      "blue         2.198       2.251      1.500     1.250",
      "gray         1.099       1.126      0.750     0.625",
    ].join("\n"),
  );
});
