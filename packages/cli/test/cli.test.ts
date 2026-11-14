import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";

const cli = join(import.meta.dirname, "../src/cli.ts");
const run = (...args: string[]) => spawnSync("bun", [cli, ...args], { encoding: "utf8" });
const write = (config: unknown) => {
  const file = join(mkdtempSync(join(tmpdir(), "color-")), "color.json");
  writeFileSync(file, JSON.stringify(config));
  return file;
};

test("writes CSS variables for a config", () => {
  const { status, stdout } = run(write({ palettes: { brand: { color: "#3d63dd" } } }));
  expect(status).toBe(0);
  expect(stdout).toContain("--brand-9: #3d63dd;");
});

test("writes the other formats to a file", () => {
  const config = write({ palettes: { brand: { color: "#3d63dd" } } });
  const out = join(mkdtempSync(join(tmpdir(), "color-")), "theme.css");
  expect(run(config, "--format", "tailwind", "--out", out).status).toBe(0);
  expect(readFileSync(out, "utf8")).toContain("--color-brand-9: var(--brand-9);");
  expect(JSON.parse(run(config, "--format", "json").stdout)).toEqual({ palettes: { brand: { color: "#3d63dd" } } });
});

test("prints diagnostics to stderr and exits with 1 on errors in strict mode", () => {
  const config = {
    strict: true,
    categories: {
      solid: { range: [9, 10], main: 9, limits: [{ against: "page", min: 3 }] },
      text: { range: [11, 12], main: 11 },
    },
    shape: { solid: 1, text: 1 },
    palettes: { amber: { color: "#ffc53d" } },
  };
  const { status, stderr } = run(write(config));
  expect(status).toBe(1);
  expect(stderr).toMatch(/^error: "amber" step 1 \(solid, light\)/m);
});

test("rejects a config that does not match the schema", () => {
  const { status, stderr } = run(write({ palettes: { brand: { colour: "#3d63dd" } } }));
  expect(status).toBe(1);
  expect(stderr).toBe('error: /palettes/brand: has an unknown key "colour"\n');
});

test("prints the config schema", () => {
  const { status, stdout } = run("--schema");
  expect(status).toBe(0);
  expect(JSON.parse(stdout)).toMatchObject({ title: "Color config", required: ["palettes"] });
});

test("passes the shadcn roles", () => {
  const config = write({
    palettes: {
      brand: { color: "#3d63dd" },
      gray: { hue: { rule: "fix", value: 0 }, chroma: { rule: "fix", value: 0 } },
      red: { color: "#e5484d" },
      series: { count: 5, hue: { rule: "spread" }, shape: { solid: 1, text: 1 } },
    },
  });
  const charts = ["series-1", "series-2", "series-3", "series-4", "series-5"].join(",");
  const { status, stdout, stderr } = run(config, "--format", "shadcn", "--destructive", "red", "--charts", charts);
  expect([status, stderr]).toEqual([0, ""]);
  expect(stdout).toContain("--destructive: #e5484d;");
});

test("rejects an unknown format", () => {
  const { status, stderr } = run(write({ palettes: { brand: { color: "#3d63dd" } } }), "--format", "constructor");
  expect(status).toBe(1);
  expect(stderr).toContain("Usage: color");
});

test("rejects duplicate chart palettes and role options for other formats", () => {
  const config = write({ palettes: { brand: { color: "#3d63dd" }, gray: { color: "#8d8d8d" }, negative: { color: "#e5484d" } } });
  const duplicate = run(config, "--format", "shadcn", "--charts", "brand,brand,brand,brand,brand");
  expect([duplicate.status, duplicate.stderr]).toEqual([1, "error: The shadcn chart palettes must be 5 different palettes\n"]);
  expect(run(config, "--format", "css", "--primary", "brand").status).toBe(1);
});
