# Harbor colors

Harbor is a logistics dashboard. Brand: `#ea580c`. Plain CSS variables and Tailwind CSS v4.

## Commands

Run these from the repo root. `bun run` runs the tool from the repo root, so relative paths start there (see problem 1).

```sh
bun install
bun run color --schema > /tmp/schema.json
bun run color examples/harbor/color.json --format css --out examples/harbor/colors.css
bun run color examples/harbor/color.json --format tailwind --out examples/harbor/tailwind.css
```

## Config choices

- `brand`: `{ "color": "#ea580c" }`. Step 9 is `#ea580c` in both modes.
- `neutral`: the `neutral.pure()` JSON (hue 0, chroma 0).
- `negative`, `warning`, `positive`, `info`: the `semantics.classic()` ranges. `negative` also has `lightness: fix 0.54` (see diagnostics).
- `chart`: `categorical(8)` (`chart-1` to `chart-8`), plus `lightness: spread [0.5, 0.85]`. The README gives this rule only above 8. I added it at 8 because it removes most distance warnings.
- `contexts`: light `#ffffff` (I could not find the default; see problem 6), dark `#0b0d10`.
- `categories`: all five Radix categories. `text` has two limits: WCAG 4.5 against `page` and WCAG 4.5 against `background` (steps 1–2 of the same palette).
- `distance.deficiencies: true`: distances also use protan, deutan and tritan vision.
- `strict: true`: if a contrast limit fails, the tool stops with exit code 1.

## Diagnostics and what I did

First run (classic semantics, `categorical(8)` without a lightness spread): 17 `distance` warnings and 1 `adjusted`.

1. `distance`: `"brand" and "negative"`, 2.7 (minimum 10). With protan or deutan vision, orange and red look almost the same. The fix it gave was "Let the engine choose the hue of brand". I did not use it because the brand color must stay `#ea580c`. Instead I made `negative` darker with `lightness: fix`. Results: 0.58 → 6.7, 0.55 → 9.4, 0.54 → no warning. `negative-9` is now `#c62925`.
2. `distance`: 15 warnings for chart pairs, chart vs. status, and status vs. status (for example `chart-3`/`chart-7` 6.2, `negative`/`positive` 7.1). The fix it gave was "Lower the minimum distance to 6". I did not use it because it hides the problem. Instead I added a lightness spread to the chart palettes. Two warnings stayed (9.8). After the change to `negative`, the spread moved again and they went away.
3. `adjusted`: `"chart-3" step 2 (text, light) moved from #9c7100 to reach WCAG 4.5 against the page` (first run). Later runs have `"warning" step 11 (text, light) moved from #a56a00 to reach WCAG 4.5 against "background"`. I kept the correction because we need AA. Its fix would lower the limit to 4.36.

Final diagnostics (both formats): 1 `adjusted` warning (warning step 11, light), 0 `distance`, 0 `contrast`. Exit code 0.

## My own checks (sRGB hex values parsed from `colors.css`, WCAG 2)

- Smallest contrast of a text step (11 and 12; step 2 for charts) against the page and against steps 1–2: light 4.51 (`warning`), dark 8.55 (`negative`). All pass AA.
- Chart solids against the page: some are below 3:1. Light: `chart-5` 2.87, `chart-6` 1.89, `chart-7` 2.18, `chart-8` 1.67. Dark: `chart-1` 2.89. The README says chart colors do not contrast with the page. Use outlines (for example `neutral-12`), markers or labels for lines and small marks. I did not add a `solid` limit against the page because it would also change `brand-9` and the status solids.
- I did not check the P3 values.

## Usage

- Import only one file. `tailwind.css` has all the variables from `colors.css` plus `@custom-variant dark` and `@theme inline`. Put it after `@import "tailwindcss";`. Use `colors.css` alone in pages without Tailwind.
- Set the page background yourself (`body { background: #fff }`, `.dark body { background: #0b0d10 }`). The output has no page variable.
- Chart colors: `--chart-N-1` is the solid (fill/line) and `--chart-N-2` is the text step (Tailwind: `bg-chart-3-1`, `text-chart-3-2`).

## Problems with the library and its documentation

1. **Paths are wrong in the README.** It says "Paths are relative to the folder where you type the command." That is false for `bun run color`. In `examples/harbor/`, `bun run color color.json ...` failed with `ENOENT ... open '<repo root>/color.json'`. `bun run` starts the script in the repo root. I had to give paths from the repo root.
2. **Step names in a custom shape are not documented.** With `shape: { solid: 1, text: 1 }` the variables are `--chart-1-1` and `--chart-1-2`, not `-9` and `-11`. Diagnostics also use these numbers ("step 2 (text)"). The README does not say how steps are numbered when the shape is not `radix12`. I found it in the output. The names `chart-1-1` / `chart-1-2` are also hard to read.
3. **Limits against a category the palette does not have.** The chart palettes have no `background` steps, but my `text` limit against `background` applies to all palettes. There was no diagnostic. I guess the tool skips the limit for those palettes. The README does not say this.
4. **Bad suggested fixes for `distance`.** For brand vs. negative the fix changes the brand hue, so the brand color would be lost. The README says `color` "fixes" the palette. A fix that changes a given brand color is never correct. For the other pairs the fix only lowers the minimum. Neither fix helped. The fix that worked (make one palette lighter or darker) was not offered.
5. **`semantics.withoutRedGreen()` does not suit an orange brand.** Its `negative` range `[35, 55]` is around the hue of an orange brand (`#ea580c` is hue 41). For an orange brand it makes the brand/negative conflict worse. The README says nothing about how status hues interact with the brand hue.
6. **Default page colors are not given.** `contexts` defaults to "the backgrounds of the base" (schema). The README does not give the values. I set light to `#ffffff` explicitly as a guess.
7. **The output has no page variable.** `contexts` sets the page color for contrast checks, but `toCss`/`toTailwind` do not write it. You must copy it by hand, and it can get out of sync with the config.
8. **`categorical(n)` lightness.** The README gives `lightness: spread [0.5, 0.85]` only "above 8". At exactly 8 with `deficiencies: true`, the default gave 4 chart/chart warnings (6.2 to 9.0). The lightness spread fixed them. The README could recommend it for CVD at any count.
9. **Spread palettes depend on each other.** A spread palette is placed away from *all* other palettes, so a change to `negative` moved the chart hues. The README says "placed as far as possible from the other palettes" only in the schema. Also, the README does not say whether chart vs. status distance warnings matter.
10. **The `tailwind` output contains the `css` output.** The README does not say this. A reader can think that both files must be imported.
11. **`parseConfig(json)` takes a parsed object, not a JSON string.** I passed a string from `readFileSync` in a scratch script and got `config: must be an object`. The README name `json` made me guess a string. Also, `result.palettes` is an array of palette objects, not a record by name. "per palette" in the README does not say which.
12. **Engine import from a scratch script.** `@color/engine` cannot be imported from the repo root (it is not linked in the root `node_modules`), and its `exports` points to `src/index.ts`. To look at hue values I had to import `./packages/engine/src/index.ts` directly. The stack trace of problem 11 showed me a few lines of `packages/engine/src/config.ts`. I did not read the engine source on purpose.
13. **No way to see the computed hues from the command line.** `--format json` writes only the config. To find the hues of the spread palettes I had to use the TypeScript API.

## Update after phase 11

The outputs in this folder were made again with the engine of phase 11. The engine now compares only palettes that are used together (the chart colors with each other, the single palettes with each other), so the chart colors and the status colors changed (for example negative step 9: `#c62925` before, `#c62d00` now). The notes above describe the engine as it was when the agent made this example.
