import { writeFileSync } from "node:fs";
import { buildAppTheme } from "../src/theme/app-config.ts";

const file = new URL("../src/styles/theme.generated.css", import.meta.url);
writeFileSync(file, buildAppTheme());
console.log(`Wrote ${file.pathname}`);
