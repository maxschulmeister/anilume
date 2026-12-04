# @color/engine

A config goes in, a full set of colors comes out. Colors are OKLCH: hue in degrees, chroma 0 to 0.5, lightness 0 to 1.

```ts
import { definePalette, fix, relate, spread, neutral, semantics, categorical, toCss } from "@color/engine";

const result = definePalette({
  palettes: {
    brand: { color: "#3d63dd" },                       // fixes hue, chroma and lightness of the solid step
    neutral: neutral.tinted("brand"),                  // gray with the brand hue
    ...semantics.classic(),                            // negative, warning, positive, info
    accent: { hue: relate("brand", { offset: 150 }) }, // chroma and lightness: natural for the hue
    series: categorical(8),                            // 8 chart colors: series-1 to series-8
  },
});

result.palettes;    // an array; each has name, source, kind, solid ({ l, c, h }) and scales[mode][gamut]: the steps
result.diagnostics; // contrast, adjusted, order and distance findings, each with a fix
result.contexts;    // the page background of each mode; result.categories: the categories of the steps
toCss(result);      // also toTailwind, toShadcn; toJson(config) for the config
```

- **Rules** for `hue`, `chroma` and `lightness`: `fix(value)`, `relate(palette, { offset, factor })` (hue: offset only), `spread([from, to])`. A spread hue can exclude ranges or other palettes: `spread(undefined, { exclude: [[15, 45], { palette: "brand", within: 25 }] })` (JSON: `"exclude": [[15, 45], { "palette": "brand", "within": 25 }]`) gives no red and stays 25° away from `brand` on each side (it moves when `brand` moves). An excluded range can wrap past 360. The excluded parts take no space: the colors of a count share the hue that is left, and a single spread palette starts in the middle of it. The ends of an excluded range can be used. A palette with `count: n` makes `name-1` to `name-n`. The spread rules of all palettes are solved together, with any palette excluded by another solved first. A spread value goes as far as possible from the palettes that are used together with its palette: the palettes of one count are used together (the colors of a chart), and the single palettes are used together (brand, status, gray). A chart color is not compared with a single palette, so a chart color can be near the brand color unless it excludes it. A count of 1 is a count too. A single spread palette with no other single palette has nothing to go away from and stays at its first value: the middle of its range, or hue 0 for the full circle without exclude. Without a chroma or lightness rule, a palette gets the natural color of its hue: the mean of the reference colors near that hue. A muted reference color (brown) does not count, so a hue between orange and amber is a vivid color. A reference color is muted when it has less than 60 % of the chroma of its neighbors (within 45 degrees of hue, on both sides).
- **Shape and categories:** the default shape is `radix12` (steps 1 to 12) with `radixCategories`: background 1–2, component 3–5, border 6–8, solid 9–10, text 11–12. Text needs WCAG 4.5 against the page. A shape gives the number of steps of each category; the steps are numbered in ladder order from 1. With `{ solid: 1, text: 1 }` (as in `categorical`), step 1 is the solid and step 2 is the text, so the variables are `--series-1-1` and `--series-1-2`.
- **Page:** `contexts: { light, dark }` is the page background of each mode. The default page is `#ffffff` in light and `#111111` in dark. The CSS exports do not set the page background; set it yourself (the shadcn export writes it as `--background`).
- **Limits:** `categories.text.limits = [{ against: "page" | "light text" | "dark text" | category, min, model: "wcag" | "apca" }]`. Failed limits are corrected by the smallest lightness change; the input color stays unless `adjust: true`. A limit checks the steps of one palette against the page, a text color, or its own steps of another category; a palette whose shape has no steps of that category has nothing to check for it. It does not check one palette against another (for example status text on neutral surfaces); add a limit against `background` or `component` and use a margin, or check such pairs yourself.
- **Text on the steps:** `against: "light text"` (`#ffffff`) or `"dark text"` (`#202020`, see `textColors`) measures the steps of the category as the background of text in that color, for example `solid: { range: [9, 10], main: 9, limits: [{ against: "light text", min: 4.5 }] }` for white button text. The text color is the same in both modes, so the steps must pass in light and in dark mode. The solid step stays unless `adjust: true`; the other steps of the category move. The dark text is a fixed near-black, so that it does not depend on a palette of the config. A category cannot have the name `page`, `light text` or `dark text`.
- **Custom categories replace the defaults.** In TypeScript, spread them: `{ ...radixCategories, text: { ... } }`. In JSON, write all five:

  ```json
  "categories": {
    "background": { "range": [1, 2], "main": 1 },
    "component": { "range": [3, 5], "main": 3 },
    "border": { "range": [6, 8], "main": 7 },
    "solid": { "range": [9, 10], "main": 9 },
    "text": { "range": [11, 12], "main": 11, "limits": [{ "against": "page", "min": 4.5 }] }
  }
  ```
- **Diagnostics:** `contrast` (a limit fails; an error in strict mode), `adjusted` (the engine moved a step to meet a limit, or an override or another step's limit holds it away from the ladder; the colors already pass), `order` (a step cannot keep the ladder order and its limits), `distance`. Each has a fix; `applyFix(config, diagnostic.fix)` returns a new config.
  - The fix of a `contrast`, `adjusted` or `order` diagnostic removes it. For `contrast` it sets `adjust` or removes the override when that helps; else it lowers the limit. For `adjusted` and `order` it removes the overrides that lead the step and lowers the limits that still hold it, so that the ladder color passes. Limits are part of the categories, so a lower limit applies to all palettes, and it can go below WCAG AA. Keep the correction when you need the limit.
  - A `distance` diagnostic is about two palettes that are used together (see Rules). Its `distance` field is the distance of the two palettes, on the scale of `distance.minimum`. Its fix first changes a color that the engine placed, not a color that you gave: it lets the engine vary the lightness of that palette, which also separates colors for color vision deficiencies. A count gets the full default range (0.45 to 0.85). A single palette gets 0.15 on each side of its lightness, so that a warm color does not become a brown; the engine also places its hue again inside its range. If the palette has a lightness rule already, the fix frees a fixed hue, and at last it lowers the minimum. A fix does not always reach the minimum in one step; then a new `distance` diagnostic follows with its own fix.
- **JSON:** `parseConfig(value)` checks a parsed value (`JSON.parse` first, not a string) against `configSchema` (JSON Schema 2020-12) and returns the config.
- **Import:** add `@color/engine` as a dependency. In this repo it is a workspace package: a workspace package can import it; a script at the repo root imports `./packages/engine/src/index.ts`.
- **shadcn/ui:** `toShadcn(result, { primary, neutral, destructive, charts })`. Defaults: the first color palette, the first gray palette, a palette named destructive, negative, danger or error, and exactly 5 chart palettes (the palettes of a count first, for example `categorical(5)`). It writes the shadcn v4 color variables: background, foreground, card, popover, primary, secondary, muted, accent, destructive, border, input, ring, chart-1 to chart-5 and the sidebar set. `--background`, `--card` and `--popover` are the page background of each mode (`contexts`), because the contrast limits are measured against it; `--ring` is the solid step of the primary palette. `--primary-foreground` (and `--sidebar-primary-foreground`): when the `solid` category has a limit against `"light text"` or `"dark text"`, that text color in both modes (the first such limit; `solidText(result)` gives it). Else, for each mode, white or the darkest neutral text of light mode, whichever has more WCAG contrast on the primary solid. shadcn v4 has no `--destructive-foreground`: put white or the darkest neutral text on destructive fills. Your radius stays in your own stylesheet. More palettes stay available through `toTailwind` and `toCss`.

## JSON config

The same config as JSON, for the command line. Rules are plain objects; a preset is a shorthand for them:

| Preset | JSON |
|---|---|
| `neutral.pure()` | `{ "hue": { "rule": "fix", "value": 0 }, "chroma": { "rule": "fix", "value": 0 } }` |
| `neutral.tinted("brand")` | `{ "hue": { "rule": "relate", "palette": "brand" }, "chroma": { "rule": "fix", "value": 0.012 } }` |
| `neutral.harmonic("brand")` | `{ "hue": { "rule": "relate", "palette": "brand" }, "chroma": { "rule": "relate", "palette": "brand", "factor": 0.1 } }` |
| `semantics.classic()` | `negative`, `warning`, `positive`, `info` with `{ "hue": { "rule": "spread", "range": [15, 35] } }`, ranges `[65, 95]`, `[135, 165]`, `[230, 265]` |
| `semantics.withoutRedGreen()` | the same names with ranges `[35, 55]`, `[90, 110]`, `[235, 265]`, `[290, 330]`; add `"distance": { "deficiencies": true }`. Its negative is orange (35–55): with an orange brand, give negative another range or a darker lightness |
| `categorical(n)` | `{ "count": n, "hue": { "rule": "spread" }, "shape": { "solid": 1, "text": 1 } }`; above 8 also `"lightness": { "rule": "spread", "range": [0.5, 0.85] }`. With `deficiencies`, hue alone keeps up to 7 colors apart; for 8, the fix of the `distance` diagnostic adds a lightness spread with the default range |

Other top-level keys: `contexts` (page background per mode), `shape`, `categories`, `strict`, and `distance` (`deficiencies` for protan, deutan and tritan vision; `minimum` distance, default 10). `bun run color --schema` prints the full schema.

```json
{
  "palettes": {
    "brand": { "color": "#3d63dd" },
    "neutral": { "hue": { "rule": "relate", "palette": "brand" }, "chroma": { "rule": "fix", "value": 0.012 } },
    "negative": { "hue": { "rule": "spread", "range": [15, 35] } },
    "series": { "count": 5, "hue": { "rule": "spread" }, "shape": { "solid": 1, "text": 1 } }
  }
}
```

## Charts

Chart colors are spread to be far apart from each other, not to contrast with the page. Thin lines and small marks need more: add outlines (for example neutral step 12), marker shapes or labels, or add a limit on the solid category against the page.

## Where the output goes

- `toCss`: a stylesheet with the variables. Use them as `var(--brand-9)`. Dark mode applies on `.dark`.
- `toTailwind`: the `toCss` output and more, so use one of the two. Put it after `@import "tailwindcss";`. It gives classes such as `bg-brand-9` and `text-neutral-12`, and a `dark:` variant for `.dark`.
- `toShadcn`: replace the color variables (`:root`, `.dark` and the `@theme inline` colors) in the `globals.css` of a shadcn/ui project.

## Command line

```sh
bun run color color.json --format css|tailwind|shadcn|json [--out theme.css]
bun run color color.json --format shadcn --destructive red --charts a,b,c,d,e   # shadcn roles: --primary, --neutral, --destructive, --charts
bun run color --schema > color.schema.json
```

`--format json` writes the config (for example after fixes), not the colors; the colors are in the CSS formats, and the computed values in `definePalette(config).palettes`. `bun run` starts the tool in the repo root, so paths are relative to the repo root. From another folder, run `bun <repo>/packages/cli/src/cli.ts` instead; then paths are relative to that folder. Diagnostics go to stderr. The exit code is 1 for an invalid config or an error (strict mode).
