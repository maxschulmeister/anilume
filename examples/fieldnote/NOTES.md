# Fieldnote colors

## Use

- Brand: `#0f766e`, preserved at step 9 in both modes. Neutral: brand hue,
  chroma 0.012. Status solids: error plum `#701a75`, warning amber `#fbbf24`,
  success emerald `#10b981`, info blue `#1d4ed8`.
- Color-distance checks include protan, deutan and tritan vision, with minimum
  CIEDE2000 distance 10. The final run has no distance warnings. This is a tool
  check, not a user study. Keep status labels and icons; do not rely on color alone.
- Put `tailwind.css`, then `shadcn.css`, after `@import "tailwindcss"` in the app
  stylesheet. Add `.dark` to the app root for dark mode. Keep radius in app CSS.
- Use palette steps 11–12 for text on steps 1–5 or neutral steps 1–5.
  Do not use solid colors as body text. On status solid fills, use white for
  error/info and black for warning/success. These pairs pass AA in both gamuts.
- Six chart solids are `--series-1-9` through `--series-6-9`, also available as
  Tailwind colors such as `bg-series-6-9`. shadcn maps only the first five.
  For series six, use `var(--series-6-9)` directly in the chart configuration.
- Chart fills need `neutral-12` outlines, distinct marker shapes/dashes and text
  labels. Some fills have less than 3:1 contrast against the page: the lowest
  is 1.39:1 in light mode and 1.72:1 in dark mode. Do not use these fills alone
  for thin lines or essential boundaries. No chart UI is included here.
- shadcn emits no `--destructive-foreground`. Use white on destructive fills;
  use `text-error-11`, not `text-destructive`, for plain error text in dark mode.

## Commands

Run from the repository root. Only the engine README, printed schema, and
CLI outputs were read to learn the library. No engine source was read and no
file under `packages/` was changed.

```sh
bun install
# Working tree was clean; branch starts at the original HEAD, 1ba14a1.
git switch -c example-fieldnote
bun run color --schema
bun run color examples/fieldnote/color.json --format json --out /tmp/fieldnote-result.json
bun run color examples/fieldnote/color.json --format tailwind --out examples/fieldnote/tailwind.css
# Failed: six shadcn roles are not supported.
bun run color examples/fieldnote/color.json --format shadcn --primary brand --neutral neutral --destructive error --charts series-1,series-2,series-3,series-4,series-5,series-6 --out examples/fieldnote/shadcn.css
# Final successful export:
bun run color examples/fieldnote/color.json --format shadcn --primary brand --neutral neutral --destructive error --charts series-1,series-2,series-3,series-4,series-5 --out examples/fieldnote/shadcn.css
python3 /tmp/verify-fieldnote.py
# Repeated both successful exports to /tmp/*-repeat.css, then:
cmp examples/fieldnote/tailwind.css /tmp/fieldnote-tailwind-repeat.css
cmp examples/fieldnote/shadcn.css /tmp/fieldnote-shadcn-repeat.css
git diff --exit-code HEAD -- packages bun.lock
git diff --cached --check
git -c user.name='Max Schulmeister' -c user.email='mail@maxschulmeister.com' commit -m 'Add Fieldnote color example'
```

The temporary verifier used Python's standard library to read the emitted CSS
and calculate WCAG contrast from sRGB and Display P3 luminance. It checked
both text steps of all 12 palettes against their own and neutral steps 1–5,
ten shadcn foreground/background pairs, and four status fill/text pairs,
in both modes and gamuts: **1,016 checks, zero failures, minimum 4.6073:1**.
It also checked all 12 steps and the exact sRGB brand solid in both modes.
The verifier is temporary, not a shipped project test. Both repeat exports
were byte-identical. No browser integration or user study was run.

## Diagnostics and actions

Final result, per export: **12 warnings, zero errors, zero distance warnings**.
Both exports report the same 12 findings; that is 24 warning lines across the
two commands, not 24 different findings. Each warning reports a light-mode
step-11 correction: brand, neutral, error, warning, success, info, and series
1–6. I kept every correction and the 4.8 contrast limits. I did not apply the
suggested fixes that lower those limits, sometimes to 3.59 (below AA).

Earlier runs:

- Five distance warnings: brand/series-3 (8.9), neutral/success (1.8), and
  series-1/series-2, series-1/series-3, series-2/series-3 (8.1 each).
  I changed success from `#0d9488` to `#10b981` and let chart chroma and
  lightness spread as well as hue. All five warnings cleared without lowering
  the minimum distance or disabling deficiency checks.
- Six shadcn roles: exit 1, "needs 5 chart palettes and has 6". I exported five
  roles and kept all six palettes in Tailwind output.
- Text-only custom categories: exit 1, unknown category `background`. I added
  all five category definitions, using the README's step ranges and explicit
  main points. Each main point was my choice, not a copied documented default.
- At contrast limit 4.6, the CLI succeeded, but the verifier found warning-11
  against neutral-5 below AA: 4.4318 sRGB and 4.4156 P3. I raised the limits to
  4.8; all checks then passed. Limits against a palette's own categories do not
  guarantee contrast against another palette's surfaces.
- My own mistakes: one edit omitted a JSON comma (parse error; fixed), and
  `python` was unavailable (used `python3`). These were not library defects.

## Documentation and tool problems

1. The README does not show JSON equivalents for the semantic helpers or the
   color-vision-deficiency option. I used fixed status colors and found
   `distance.deficiencies`, `contexts` and `strict` in the printed schema.
2. The README suggests setting `categories.text.limits`, but does not explain
   that a custom `categories` object replaces the default category set. A
   text-only definition lost `background`; the schema did not explain this.
3. shadcn's five-chart default is documented, but its exact five-role limit is
   not explicit. Six roles fail rather than extending the output.
4. CLI `--format json` is not described separately. It returned the config,
   not resolved colors or diagnostics. The README's `toJson(config)` example
   is consistent with this, but I had to inspect CSS for resolved values.
5. Correction warnings label reduced contrast requirements as "Fix". Some
   proposals break AA. I kept the corrections instead.
6. The scope of category contrast checks is not explicit about cross-palette
   use. A successful strict run did not catch the two neutral-surface failures.
   The explicit 4.8 limits and independent CSS checks address this example.
7. The tool checks text limits and palette distance, but does not flag low
   chart/page contrast or supply accessible marker styles. The usage rules
   above are necessary; these CSS files alone do not make a chart accessible.
8. The README does not list the shadcn variables or explain the missing
   destructive foreground. I inspected the export and checked the text pairs
   separately; destructive fill and destructive text need different usage.

## Update after phase 11

The outputs in this folder were made again with the engine of phase 11. The engine now compares only palettes that are used together (the chart colors with each other, the single palettes with each other), so the chart colors changed. The notes above describe the engine as it was when the agent made this example.
