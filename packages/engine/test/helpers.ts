import type { PaletteResult } from "../src/index.ts";

/** The diagnostics of a result with this code, optionally for one palette. */
export const diagnosticsOf = (result: PaletteResult, code: string, palette?: string) =>
  result.diagnostics.filter((d) => d.code === code && (palette === undefined || d.palettes.includes(palette)));
