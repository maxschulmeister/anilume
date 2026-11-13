import { radixBase } from "@color/base-radix";
import type { Mode, ReferenceBase } from "@color/engine";
import { fitGenerator } from "./fit-generator.ts";
import type { Generator } from "./generator.ts";
import { leaveOneOut } from "./leave-one-out.ts";
import { radixGenerator } from "./radix-generator.ts";
import { formatReport } from "./report.ts";
import { tailwindBase } from "./tailwind-base.ts";

function run(base: ReferenceBase, generators: Generator[], modes: Mode[]) {
  console.log(`Base: ${base.name}\n`);
  console.log(formatReport(generators.flatMap((g) => modes.map((mode) => leaveOneOut(g, base, mode)))));
  console.log();
}

run(
  radixBase,
  [radixGenerator, fitGenerator("oklch"), fitGenerator("lch"), fitGenerator("cam16-jmh"), fitGenerator("jzczhz")],
  ["light", "dark"],
);
// Tailwind has no dark mode. It shows that the fit works on another base.
run(tailwindBase, [fitGenerator("oklch")], ["light"]);
