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

result.palettes;    // per palette: solid, and steps per mode ("light", "dark") and gamut ("srgb", "p3")
result.diagnostics; // contrast, adjusted, order and distance findings, each with a fix
toCss(result);      // also toTailwind, toShadcn; toJson(config) for the config
```

- **Rules** for `hue`, `chroma` and `lightness`: `fix(value)`, `relate(palette, { offset, factor })` (hue: offset only), `spread([from, to])`. A palette with `count: n` makes `name-1` to `name-n`.
- **Shape and categories:** the default shape is `radix12` (steps 1 to 12) with `radixCategories`: background 1–2, component 3–5, border 6–8, solid 9–10, text 11–12. Text needs WCAG 4.5 against the page.
- **Limits:** `categories.text.limits = [{ against: "page" | category, min, model: "wcag" | "apca" }]`. Failed limits are corrected by the smallest lightness change; the input color stays unless `adjust: true`.
- **Fixes:** `applyFix(config, diagnostic.fix)` returns a new config.
- **JSON:** `parseConfig(json)` checks a config against `configSchema` (JSON Schema 2020-12).
- **shadcn/ui:** `toShadcn(result, { primary, neutral, destructive, charts })`. Defaults: the first color palette, the first gray palette, a palette named destructive, negative, danger or error, and 5 other color palettes (for example `categorical(5)`). Your radius stays in your own stylesheet.

## JSON config

The same config as JSON, for the command line. Rules are plain objects; a preset is a shorthand for them.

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

## Where the output goes

- `toCss`: a stylesheet with the variables. Use them as `var(--brand-9)`. Dark mode applies on `.dark`.
- `toTailwind`: put it after `@import "tailwindcss";`. It gives classes such as `bg-brand-9` and `text-neutral-12`, and a `dark:` variant for `.dark`.
- `toShadcn`: replace the color variables (`:root`, `.dark` and the `@theme inline` colors) in the `globals.css` of a shadcn/ui project.

## Command line

```sh
bun run color color.json --format css|tailwind|shadcn|json [--out theme.css]
bun run color color.json --format shadcn --destructive red --charts a,b,c,d,e   # shadcn roles: --primary, --neutral, --destructive, --charts
bun run color --schema > color.schema.json
```

Paths are relative to the folder where you type the command. Diagnostics go to stderr. The exit code is 1 for an invalid config or an error (strict mode).
