#!/usr/bin/env bun
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { configSchema, definePalette, parseConfig, toCss, toJson, toShadcn, toTailwind } from "@color/engine";

const usage = `Usage: color <config.json> [--format css|tailwind|shadcn|json] [--out <file>]
       color <config.json> --format shadcn [--primary <palette>] [--neutral <palette>] [--destructive <palette>] [--charts <a,b,c,d,e>]
       color --schema

Makes a full set of colors from a config. Diagnostics go to stderr.
The exit code is 1 when the config is not valid or a diagnostic is an error (strict mode).`;


function main(args: string[]): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      format: { type: "string", default: "css" },
      out: { type: "string" },
      schema: { type: "boolean" },
      help: { type: "boolean" },
      primary: { type: "string" },
      neutral: { type: "string" },
      destructive: { type: "string" },
      charts: { type: "string" },
    },
  });
  if (values.help) {
    console.log(usage);
    return 0;
  }
  if (values.schema) {
    console.log(JSON.stringify(configSchema, null, 2));
    return 0;
  }
  const [file] = positionals;
  const format = values.format;
  if (!file || positionals.length > 1 || !["css", "tailwind", "shadcn", "json"].includes(format)) {
    console.error(usage);
    return 1;
  }
  if (format !== "shadcn" && (values.primary || values.neutral || values.destructive || values.charts)) {
    console.error("The role options --primary, --neutral, --destructive and --charts work only with --format shadcn.");
    return 1;
  }
  // npm and pnpm set INIT_CWD to the folder where the command was typed. Bun does not: with `bun run`, paths are relative to the repo root.
  const config = parseConfig(JSON.parse(readFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), file), "utf8")));
  const result = definePalette(config);
  for (const d of result.diagnostics) console.error(`${d.severity}: ${d.message} Fix: ${d.fix.label}.`);
  const roles = {
    ...(values.primary ? { primary: values.primary } : {}),
    ...(values.neutral ? { neutral: values.neutral } : {}),
    ...(values.destructive ? { destructive: values.destructive } : {}),
    ...(values.charts ? { charts: values.charts.split(",") } : {}),
  };
  const output =
    format === "json" ? toJson(config) : format === "tailwind" ? toTailwind(result) : format === "shadcn" ? toShadcn(result, roles) : toCss(result);
  if (values.out) writeFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), values.out), output);
  else process.stdout.write(output);
  return result.diagnostics.some((d) => d.severity === "error") ? 1 : 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
