import type { PaletteResult } from "../src/index.ts";

/** The diagnostics of a result with this code, optionally for one palette. */
export const diagnosticsOf = (result: PaletteResult, code: string, palette?: string) =>
  result.diagnostics.filter((d) => d.code === code && (palette === undefined || d.palettes.includes(palette)));

/** Steps that a correction moved but that no diagnostic covers: "palette mode gamut step". */
export const uncovered = (result: PaletteResult) =>
  result.palettes.flatMap((palette) =>
    (["light", "dark"] as const).flatMap((mode) =>
      (["srgb", "p3"] as const).flatMap((gamut) =>
        (palette.scales[mode]?.[gamut] ?? []).flatMap((step, i) => {
          if (step.source !== "adjusted") return [];
          const covered = result.diagnostics.some(
            (d) =>
              d.palettes[0] === palette.name &&
              d.mode === mode &&
              d.gamuts?.includes(gamut) &&
              (d.step === i + 1 || d.moved?.includes(i + 1)),
          );
          return covered ? [] : [`${palette.name} ${mode} ${gamut} ${i + 1}`];
        }),
      ),
    ),
  );
