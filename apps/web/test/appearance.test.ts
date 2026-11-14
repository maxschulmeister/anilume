import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { APPEARANCE_KEY, appearances, isDark, parseAppearance } from "../src/lib/appearance.ts";

test("a stored value that is not a mode gives the system mode", () => {
  expect(appearances.map(parseAppearance)).toEqual(["system", "light", "dark"]);
  for (const value of [null, undefined, "", "Dark", "auto", 1, {}]) expect(parseAppearance(value)).toBe("system");
});

test("the system mode follows the system, and a chosen mode does not", () => {
  expect(isDark("system", true)).toBe(true);
  expect(isDark("system", false)).toBe(false);
  expect(isDark("dark", false)).toBe(true);
  expect(isDark("light", true)).toBe(false);
});

/** Runs the script of index.html that sets the mode before the first paint. Returns whether the page is dark. */
function firstPaint(stored: string | null | Error, systemIsDark: boolean): boolean {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;
  let dark = false;
  const localStorage = {
    getItem: (key: string) => {
      expect(key).toBe(APPEARANCE_KEY);
      if (stored instanceof Error) throw stored;
      return stored;
    },
  };
  const matchMedia = (query: string) => ({ matches: query === "(prefers-color-scheme: dark)" && systemIsDark });
  const document = { documentElement: { classList: { toggle: (name: string, on: boolean) => name === "dark" && (dark = on) } } };
  new Function("localStorage", "matchMedia", "document", script)(localStorage, matchMedia, document);
  return dark;
}

test("the page has the same mode at the first paint as after it", () => {
  for (const stored of ["system", "light", "dark", "other", null]) {
    for (const systemIsDark of [true, false]) {
      expect(firstPaint(stored, systemIsDark), `${stored}, system dark: ${systemIsDark}`).toBe(isDark(parseAppearance(stored), systemIsDark));
    }
  }
});

test("without storage, the first paint follows the system", () => {
  expect(firstPaint(new Error("no storage"), true)).toBe(true);
  expect(firstPaint(new Error("no storage"), false)).toBe(false);
});
