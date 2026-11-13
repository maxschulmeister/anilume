import { radixBase } from "@color/base-radix";
import { leaveOneOut } from "./leave-one-out.ts";
import { radixGenerator } from "./radix-generator.ts";
import { formatReport } from "./report.ts";

const generators = [radixGenerator];
const modes = ["light", "dark"] as const;

console.log(formatReport(generators.flatMap((g) => modes.map((mode) => leaveOneOut(g, radixBase, mode)))));
