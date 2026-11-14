import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { buildAppTheme } from "../src/theme/app-config.ts";

test("the theme of the app is the engine output of the app config", () => {
  const file = new URL("../src/styles/theme.generated.css", import.meta.url);
  expect(readFileSync(file, "utf8"), "Run `bun run theme` in apps/web").toBe(buildAppTheme());
});

test("the theme has the shadcn variables and the palette steps, for light and dark", () => {
  const theme = buildAppTheme();
  for (const part of ["--primary:", "--color-background: var(--background)", "--neutral-12:", "--color-warning-11: var(--warning-11)", ".dark {"]) {
    expect(theme).toContain(part);
  }
  // The dark variant of the app is in app.css.
  expect(theme).not.toContain("@custom-variant");
  expect(readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8").match(/@custom-variant dark/g)).toHaveLength(1);
});
