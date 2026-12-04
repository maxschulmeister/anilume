# Plan: Anilume, a color framework that replaces Radix Colors

Status: phases 0 to 9 and 11 to 13 are done. Phase 10 (a simple web app) is reverted: the owner rejected it. Phase 13 replaced the web app with the main screen that the owner approved in Figma: every row is a color. Open: the owner's real project (definition of done, item 4).

## Goal

One starting point to decide color for any project. A config goes in, a full set of colors comes out. A library serves agents. A web app serves humans.

## Decisions

| # | Topic | Decision |
|---|---|---|
| 1 | Scope | Engine, benchmark, web app and exports in the first version |
| 2 | Repository | This repository, new branch, clean slate. Rename when the product is ready |
| 3 | Stack | Bun workspace. `packages/engine`: pure TypeScript, Color.js only. `apps/web`: Vite, React, TanStack Router, client only. Vitest. Tailwind v4 and shadcn |
| 4 | Category | A named range on the fitted lightness ladder, with a main point and optional contrast limits. Presets: the five Radix categories. Users can define their own |
| 5 | Conflicts | The input color stays fixed by default, with a toggle for each palette to let the engine adjust it. All other steps adapt. Each deviation is reported as a warning with a one-step fix. A strict mode turns failed limits into errors |
| 6 | Palette color | Three properties (hue, chroma, lightness of the solid step). Three rules: Fix, Relate, Spread. Neutral, semantic and chart colors are presets of these rules, not engine features |
| 7 | Perception | Coordinates are for calculation. Perception models are for decisions. Color space, difference formula and contrast model are exchangeable parts, selected by measurement |
| 8 | Contrast | WCAG 2 and APCA are always calculated. Default limits use WCAG 2. APCA limits are an option |
| 9 | Base | The reference data is a package behind an interface. The first version ships the Radix base only. Manual override of single steps is in the first version |

## Core model

- **Base:** reference scales, fitted into four parts: a lightness ladder, a free solid step, a chroma curve and a hue drift. Each reference scale keeps its own parts. For an input solid color, the engine blends the parts of the reference scales by their distance in solid hue and lightness. The result is the ladder for that input.
- **Ladder positions:** category ranges are step positions on that ladder, 1-based, and can be fractional. A fractional position is interpolated between the two nearest steps.
- **Shape:** a list of categories with a count for each, for example `{ background: 2, component: 3, border: 3, solid: 2, text: 2 }`. A count of 1 gives the main point of the category. A higher count spreads the steps across its range.
- **Palette:** a name, a shape, and a rule for each of the three properties.
  - **Fix:** a given value.
  - **Relate:** follows another palette, with an offset or a factor.
  - **Spread:** free inside a range. The engine places it as far as possible from the palettes that are used together with its palette (the palettes of one count; the single palettes), measured as perceived difference, with an option for color vision deficiency. (Changed in phase 11; before: from all other palettes.)
- **Context:** a background for each mode (light, dark), and a gamut (sRGB, P3).
- **Order of calculation:** Fix, then Relate, then all Spread palettes together. The result is repeatable.
- **Result:** the colors, the alpha variants, and the diagnostics.

```ts
definePalette({
  contexts: { light: "#fff", dark: "#111" },
  shape: radix12,
  palettes: {
    brand:    { hue: fix(264), chroma: fix(0.19) },
    neutral:  { hue: relate("brand"), chroma: fix(0.01) },
    negative: { hue: spread([0, 50]), chroma: relate("brand") },
    series:   { count: 10, hue: spread(), shape: { solid: 1, text: 1 } },
  },
})
```

## Scope of the first version

| Area | In | After |
|---|---|---|
| Engine | Shapes with preset and custom categories. Fix, Relate, Spread. Contrast limits, diagnostics, suggested fixes. Toggle to keep or adjust the input. Manual override of single steps | Bring your own base. More bases |
| Modes | Light and dark. sRGB and P3. Alpha variants of each step | |
| Exports | CSS variables, Tailwind v4 theme, shadcn theme, config as JSON | Design tokens format, Figma variables |
| Agents | Library function, config schema, minimal command-line tool | Publication on npm, HTTP endpoint |
| Web app | Config editor, live preview in interface examples, warnings with one-click fixes, config in the URL | Accounts, saved palettes, preview images for links |

## Phases

Each phase uses test-driven development. Each phase ends with its checks green.

### Phase 0: setup

- Make a new branch from a clean slate. Set up the Bun workspace, the two packages and Vitest.
- Check: `bun run test` and `bun run typecheck` run with zero tests and no errors.

### Phase 1: benchmark and baseline

- Write the leave-one-out test: remove one official Radix scale from the reference data, generate it from its step 9, measure the perceived difference to the official scale. Do this for all 23 color scales and the 6 gray scales, in light and dark.
- Add the Radix generator as the baseline. Use the original source from `radix-ui/website` (license to check first), because the current port differs from it in dark mode.
- Optional competitors: Harmonizer, Leonardo, Tailwind Ink.
- Check: the benchmark prints one score for each generator and each mode.

### Phase 2: the fit (decision point)

- Fit the four parts from the Radix scales as functions of hue.
- Test which color space makes the scales most regular. Use the best one as the default.
- Fit the Tailwind palette also, to prove that the base interface is general. Do not ship it.
- Check: the fit scores better than the Radix generator in the benchmark, in light and dark. Set the threshold for "done" from this first result.
- **If the check fails: stop and decide again before the work continues.**

### Phase 3: shapes and contexts

- Categories as ranges on the ladder. Sampling for any count. The preset shape `radix-12`.
- Light and dark against a given background. sRGB and P3 with gamut mapping. Alpha variants.
- Check: `radix-12` with step 9 of a Radix scale gives that scale back within the threshold.

### Phase 4: palette rules

- Fix, Relate, Spread on hue, chroma and solid lightness.
- Perceived difference with an option for color vision deficiency. A report when the minimum distance is too small.
- Presets: neutral (pure, tinted, harmonic), semantics (classic, without red and green), categorical sets.
- Check: tests for each rule and each preset. A changed parent changes its related palettes.

### Phase 5: limits and diagnostics

- Contrast limits on categories, with WCAG 2 and APCA behind one interface.
- Corrections in a fixed priority: contrast limit, category order, nearness to the ladder.
- Diagnostics with a suggested fix for each. Keep-or-adjust toggle. Strict mode. Manual overrides that stay when other inputs change.
- Check: a test proves that each declared pair passes or shows in the diagnostics, in both modes and both gamuts.

### Phase 6: config and exports

- JSON config with a schema, validated at the entry point.
- Exports: CSS variables, Tailwind v4, shadcn. A minimal command-line tool.
- Check: snapshot tests for each export. A config that is exported and loaded again gives the same result.

### Phase 7: web app

- Editor for the config, with the ladder as a control for categories.
- Live preview in real interface examples, in light and dark.
- Warnings with one-click fixes. The config in the URL.
- Check: the app builds its own theme from the engine output. Manual test of the main flows.

### Phase 8: real use

- Make the colors for one real project with the web app.
- Let one agent make a palette with the library, without help.

### Phase 10: a simple web app

- The first web app showed the config as a form, in the words of the engine. A designer could not use it without a study of the engine.
- Build the design in `apps/web/DESIGN.md`: the colors are the interface, one screen, no description paragraphs, the words of a designer, advanced parts closed by default.
- Check: the acceptance list in `apps/web/DESIGN.md`.

### Phase 11: colors that a designer expects

- Found in the usability tests of phase 10 and by the agents of phase 8: brown status colors, and distance warnings that no fix removes.
- A muted reference color is not the natural color of its hue. Only palettes that are used together are compared. A distance fix first varies lightness.
- Check: tests for each rule; the benchmark does not change.

### Phase 12: hues that a color must not have

- The owner: users exclude hue ranges from automatic colors ("no red and no blue"). The range of a spread hue is the include part; this phase adds the exclude part.
- Check: tests for exclusion, wrap past 360 and validation; the benchmark does not change.

### Phase 13: the main screen, every row is a color

- The owner approved a final design in Figma (round 5 on the branch `prototype-main-screen`): "Colors are all the same, just with different constraints." Each row is a color with a hue, a saturation, a lightness, a number of colors and steps for each category. Kinds, the lock, strict mode, the Difference setting, saved presets and the tabs are gone.
- Check: tests for each edit and for the mapping from the engine result to the table; screenshots of the six states of the design in light and dark; the column edges are the same in each row, in the band and in the header.

### Phase 14: fixes from the UX audit, and a hue strip that is a real control

- A UX audit of the phase 13 screen found 15 problems (× removed a color, the focus went to the page, fields that did not take a click, gray text below 4.5:1, help sentences, and more). The owner agreed to a real range slider on the hue strip.
- Check: tests for the hue math, the edits and the hue names; the audit scripts again, with numbers; drag and keys on each kind of strip; undo after a drag; the column edges at 1440 px.

### Phase 15: the main screen from 320 px

- The screen was made for 1440 px: below 1100 px the panel covered columns, and below 900 px the page scrolled sideways (finding 5 of the UX audit). The owner's decision: the screen must work from 320 px. The screen at 1200 px and wider does not change.
- Check: tests for the panel width and the panel buttons; browser checks at 320 to 1440 px and at 200 % zoom (no sideways scroll in each state, the app bar, the column edges, popovers and menus in the window); a run by touch and a run by keyboard at 390 px; the phase 14 scripts at 1440 px; a pixel compare with phase 14 at 1200, 1280 and 1440 px.

### Phase 16: a local agent makes palettes with the app

- The owner: "I just want to point my local agent to localhost and have him create palettes with this tool from what I describe to him." And: "the agent needs to get the palette without me opening the url." An agent that gets only the address finds a guide, makes a config, checks it with a local API, and gets the colors and the code from the API. A link that opens the app with the config is an extra.
- Check: tests for the request function, the guide and the link reader; curl on the dev server and the preview server; an agent test of three descriptions, from `curl /` only, with each link in Chromium.

### Phase 17: deploy with Dokploy, with the guide and the API

- The owner: "lets merge current state into main. and let me know how i can deploy this via dokploy", and the API "on the deploy site too". A `Dockerfile` runs the Vite preview server (the API exists only in the dev and preview servers); the preview server accepts the domain from Vite's `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS`; the links and the guide use https behind the proxy of Dokploy.
- Check: tests for `originOf`; a Docker build and run with a domain in the Host header and `X-Forwarded-Proto: https`.

### Phase 18: a Hono server, deploy on Dokploy with Railpack

- The owner: "why not just connect repo in dokploy … why dockerfile?", "is vite preview production optimized? i think no.", "can we not just use hono, and expose everything as a proper api?" A Hono app serves the guide and the API in production and in the dev server, and the build in production (Vite serves the files in development). Railpack builds it from the root scripts `build` and `start`. No Dockerfile, no command and no variable in Dokploy. No OpenAPI ("i dont care").
- Check: tests of the Hono app with `app.request()`; `bun run start` with curl; a Railpack build as Dokploy does it, and a run of the image; the dev server with an edit of the guide.

### Phase 19: a contrast slider with levels in the category panel

- The owner: "if a user doesnt know those values, its impossible to set them", and "user maybe dont want to exactly set it to those presets. maybe somewhere inbetween". From three mockups the owner selected 1, "Slider with levels".
- Check: tests for the levels, value and position, the snap, the conversion between models, the keys and the text for a screen reader; drag, snap, a typed value, the model change, keys and undo in Chromium at 1440 and 320 px, light and dark; the benchmark does not change.

### Phase 20: a contrast target on light text or dark text

- The owner: "if user wants to lower contrast target to make white text or lighter text work on a color, how could they test it? currently i think it uses white or black automatically depending on which has more contrast?" A first mockup with a control for each palette ("Text on solid: Auto/White/Dark") was rejected: "this seems inconsistent with the text steps." The owner approved a mockup that adds "on light text" and "on dark text" to the "Measured on" select of a category ("just change white text to light text").
- Check: tests for the engine (the steps meet the target in both modes and gamuts, the input color stays with a fix, the fix that lowers the target, the reserved names), `toShadcn` and the preview, the labels and problems of the table, the API and the guide; Chromium at 1440 and 320 px, light and dark; the API with curl; the benchmark does not change.

### Phase 21: palette-relative hue exclusions and clamped hue-strip dragging

- The owner wanted chart/spread colors to avoid other palettes dynamically (moving automatically when the brand or status colors change) alongside fixed hue ranges, wanted `distinct` defaults to use dynamic palette exclusions (`brand`, `positive`, `negative` wider; `warning`, `info` tighter), and noted that dragging a hue range off the left/right edge wrapping to the opposite side felt weird.
- Check: tests for the engine (schema + Ajv, palette exclusion math, dynamic target tracking, counted target palettes, staged solving order, cycle/unknown/range validation), web lib (clamped strip math, symmetric `within` resize, edits/rename/remove/preset, text rule formatting/parsing), agent guide; Chromium at 1440 and 320 px, light and dark; the benchmark does not change.

## Definition of done

1. The new engine is nearer to the official Radix scales than the Radix generator in the leave-one-out benchmark, in light and dark, and scores 1.50 or less.
2. `radix-12` with step 9 of a Radix scale gives that scale back within the threshold.
3. Each declared contrast pair passes or shows in the diagnostics. A test proves it.
4. The owner uses it on one real project, and one agent uses the library without help.

## Risks

| Risk | Effect | Answer |
|---|---|---|
| The fit does not beat the Radix generator | The central idea fails | Phase 2 is a decision point before the web app |
| 23 hues are few data points | Poor results between far neighbor hues | The benchmark shows the weak hue ranges |
| Light solid colors (sky, mint, lime, yellow, amber) behave differently | One model does not fit all hues | They can get their own rule. Measure first |
| No model matches human vision fully | Results that pass the numbers but look wrong | Real previews in context. Manual override |
| The APCA license restricts some commercial use | A risk for commercial users of the library | APCA stays an optional part |
| More than about 8 distinct colors are hard to get from hue only | Chart sets with pairs that look the same | Spread also varies lightness and chroma, and reports the minimum distance |

## Open items

- The name of the product: **Anilume** (the owner's decision; the other candidate was Unspoil). From aniline, the base of the first synthetic dyes, which Otto Unverdorben first isolated (1826), and "lume" (light). The GitHub repository is `maxschulmeister/anilume`. The packages keep the scope `@color/`.

## Facts from phase 21

- **Engine (`packages/engine`).** `spread.exclude` now accepts both fixed `[from, to]` ranges and palette exclusions `{ palette: string, within: number }` (`±within` degrees around every member of `palette`, exported via `PaletteExclusion`, `HueExclusion`, `isPaletteExclusion`). `configSchema` defines `$defs.exclusion` (`oneOf`: array or object) and `parseConfig` validates type-discriminated `oneOf` branches (matching Ajv 2020-12 strict mode). `expand()` validates `0 <= within <= 180`, unknown targets, and self-exclusion; `place()` uses topological SCC staging (`stagesOf`) so excluded palette groups solve before groups that exclude them (existing configs without palette exclusions are bit-for-bit unchanged; benchmark stays `1.472 / 1.476`), and detects exclusion/relate cycles.
- **Defaults & edits (`apps/web/src/lib`).** `defaultConfig.palettes.distinct` now excludes `brand ±25°`, `positive ±25°`, `negative ±25°`, `warning ±10°`, and `info ±10°` (0 diagnostics across blue, orange, teal, red, purple, and yellow brands, and with `withoutRedGreen` + `deficiencies`). `addPreset("distinct")` filters those exclusions to palettes present in the config; `renamePalette` renames excluded targets; `removeKeepingFollowers` drops exclusions targeting removed palettes; `parseRule("hue", "not ...")` parses both hue names and palette names (with optional `±N`).
- **Clamped hue strip & Avoid UI (`apps/web/src/components/table`).** Non-wrapping fixed ranges (`from <= to`) clamp at `0°` and `360°` when dragged or resized (`moveRange`/`resizeRange`), while already-wrapped ranges from JSON slide/unwrap cleanly into `[0, 360]`. `HueStrip` renders palette exclusions as dimmed zones with a colored anchor hairline at the target hue and symmetric edge-handle dragging (`resizeWithin`, `5°..175°`). Below the hue strip on spread palettes, an `Avoid` row (`row.det.blocks`) shows active palette chips (`[● name − ±N° + ×]`) and one-click pills (`+ ● name`) for unblocked chromatic single palettes (filtering out any palette that depends on the edited palette to prevent cycles). `AddRange` adds a third option (`Not a color`) using `Select`. `.nm` now sets `max-width: 100%` so long constraint summaries truncate with ellipsis instead of overflowing into the color column.
- **Checked** in Chromium (production build on port 3155, 1440 px light/dark and 320 px light with touch): `distinct` opens with 5 anchor hairlines, 5 chips, `not brand, positive, negative, warning, info`, 0 problem rows, exact column alignment (`[262, 359, 501, 643, 741]`); chip `±` step/remove/re-add works; fixed range `[170, 220]` clamps to `[0, 50]` on left drag and `[310, 360]` on right drag without wrapping; dragging `brand`'s strip handle resizes `±within` symmetrically (`±25°` → `±49°`); changing `brand` to `#ea580c` moves the `brand` anchor hairline to `11.4%`; 320 px has zero horizontal scroll (`320 <= 320`) and the `AddRange` popover stays inside the viewport; 0 console/page errors.

## Facts from phase 20

- **Config.** A limit can have `"against": "light text"` or `"against": "dark text"`. The steps of the category are then the background, and the text color is the foreground of the contrast (this is important for APCA). The JSON values have a space, so the app's name rule (a letter, then letters, digits and hyphens) already refuses them as category names; the engine refuses the names `page`, `light text` and `dark text` (`validateCategories`), and the API gives that message as a 400.
- **Colors** (`textColors` in `packages/engine/src/shape.ts`). Light text: `#ffffff`. Dark text: `#202020`, a fixed near-black. The darkest neutral text of light mode (the automatic dark choice of `toShadcn`) is a step of a palette that the same engine calculates, and a config can have no neutral palette, so the engine, the labels and the export use the fixed color. The automatic choice without a target does not change (for example `#221f1e` for a warm neutral).
- **Modes.** A target is the same in light and dark mode, as all limits. The engine checks each mode and gamut with the same text color: with "on light text", a solid step in dark mode must also be dark enough for white text. The export agrees: with a target, `--primary-foreground` and `--sidebar-primary-foreground` are that text color in both modes (sRGB `#ffffff` or `#202020`; P3 `color(display-p3 1 1 1)` or `color(display-p3 0.1255 0.1255 0.1255)`). The first limit of `solid` on a text color decides (`solidText(result)`); without one, each mode keeps the automatic choice.
- **Engine.** A limit on a text color is a fixed target, as the page: the engine corrects it in the first pass, before the limits against other categories. The solid step stays unless the palette has `"adjust": true`, as for the other limits; the diagnostic says "against light text: the input color stays." and its fix sets `adjust`. When no lightness reaches the target, the fix lowers it ("Lower the limit of "solid" against dark text to …"). `PaletteResult` has `categories` now, so that `toShadcn` can find the target. Other results do not change: the benchmark stays at fit 1.472 / 1.476.
- **App.** The "Measured on" select has "on page", "on light text", "on dark text", then "on <category>". The cells of such a category show the contrast of the text on the step in the existing label style, drawn in the text color (`labelColor`); the tooltip says "5.2:1 with light text". A problem says "needs 4.5:1 on light text" and has Adjust color and Accept. The preview takes `--primary-foreground` from the same choice (`PreviewRoles.solidText`). No new control; the column edges at 1440 px do not change. At 320 px the labels do not fit in the steps and do not show, as the text labels.
- **API and guide.** `contrast` of `/api/theme` gives the label of the first limit on the page or on a text color of each category. `/llms.txt` gives the two values with their colors, and an example for "white text on buttons".
- **Checked** in Chromium (dev server, 1440 px, light and dark): solid "on light text" Min 3 labels the brand `#3d63dd` with 5.2 in white; Min 4.5 moves the second solid steps to 4.5:1 and shows a problem for each solid step that stays (warning 1.3:1, orange 2.9:1); Adjust color on the orange moves its solid step from `#f17300` to `#c15800` (4.5:1); Min 7 keeps the exact brand at 5.2:1 with a problem; a yellow brand `#ffc53d` "on dark text" shows 10.3 in `#202020`, and the preview button and the export use `#202020`; "on light text" Min 1 gives `#ffffff`; at 320 px the popover is in the window and the page does not scroll sideways; no console errors. The API: a solid target on light text with an orange brand that can adjust gives `#d14800` (4.5:1) in both modes, and `format=shadcn` gives `--primary-foreground: #ffffff`; the same config without the target gives `#f76b15` and `#221f1e`.

## Facts from phase 19

- **Slider.** In the category panel, "Contrast target" has three rows: the model (WCAG or APCA) and the Min field; the slider (`src/components/table/contrast-slider.tsx`); "on page / on <category>" and the trash button. The popover stays 288 px wide. A category without a target shows the "Contrast target" button, as before.
- **Levels** (`src/lib/contrast-target.ts`). WCAG: `Large` 3, `AA` 4.5, `AAA` 7; the track is a log scale from 1 to 10 (position = ln v / ln 10). APCA: `Large` 45, `Content` 60, `Body` 75; linear from 0 to 100. The labels show only the names; the label of the level that equals the value is bold. A drag or a click gives a value in steps (WCAG 0.1, APCA 1); less than 2.5 % of the width from a mark, it gives the level.
- **Typed values.** The Min field accepts any value of 0 or more, as before. Out of the track the thumb stays at its end; the ARIA range stays the track, and `aria-valuetext` gives the value (for example "21, above AAA").
- **Model change.** The value keeps its place between the anchors WCAG [1, 3, 4.5, 7, 10] and APCA [0, 45, 60, 75, 100]: linear between two anchors, then rounded to the step of the new model (a half step goes up: 3.75 → 52.5 → 53). Out of the track the value goes to the end of the other track (WCAG 21 → APCA 100).
- **Keys.** Arrow keys: one step (a typed value between two steps goes to the next step). Shift with an arrow key, Page Up and Page Down: the next level or the end of the track. Home and End: the ends of the track. The keys do not take a value out of the track farther out (WCAG 21: Right stays 21, Left gives 10). `aria-valuetext`: "4.5, AA", "6.3, between AA and AAA", "21, above AAA".
- **Drag** as on the hue strip: the slider shows its own value at once, and the config follows in a React transition; each drag has the key `target:<category>:<start time>` and is one undo step. The keys use `target:<category>` and join when they are fast. In the production build the config follows 20 to 220 ms after the pointer up; after a drag the engine needs about 1 s (the run in work, then the newest config).
- **Checked** in Chromium (dev server): a drag to 6.3 ("between AA and AAA") moves the text steps from 6.0:1 and 5.9:1 to 6.3:1; one undo gives 4.5 again; a click near AA gives 4.5; WCAG 4.5 → APCA 60 → WCAG 4.5; a typed 21 puts the thumb at the end, and APCA gives 100; Home 0, End 100, Left 99, Shift+Left 75, Page Down 60, Up 61, Shift+Right 75, Page Up 100; the trash button removes the target and the button shows; the column edges at 1440 px do not change; at 320 px the popover is in the window and the page does not scroll sideways; no console errors.

## Facts from phase 18

- **Server.** `apps/web/src/server/app.ts`: `createApp({ api, run, dist })` gives a Hono app. Agent paths (`isAgentPath`) go to `respond` of the API module, with the same body limit and cut, `originOf` and `Cache-Control: no-store`; a failure of the API module or of the thread gives the JSON 500. With `dist`: `/assets/*` with `Cache-Control: public, max-age=31536000, immutable` (a missing asset gives 404, not the page); the other files and `index.html` with `no-cache`; each other GET path gives `index.html`. `compress()` of Hono: gzip or deflate for text of 1 KB or more (Hono's middleware has no brotli). No host check.
- **Production.** `apps/web/src/server/server.ts` runs the app with `@hono/node-server` on Node (`bun run start` in the root runs `node apps/web/src/server/server.ts`). Port from `PORT`, else 3000; all addresses. SIGTERM and SIGINT close the engine thread and the server; a run in work gets the JSON 500; requests in work get 3 s, then the server closes their connections (a POST that does not end cannot keep it open; `test/server-stop.test.ts`); Node ends in less than 0.1 s without such a request (`docker stop`: 0.45 to 0.5 s, exit 0). `bun run start` gives SIGTERM to Node. `vite` and `@vitejs/plugin-react` are dev dependencies again.
- **Why Node.** The dev server (Vite) and the tests (Vitest) run on Node, so one adapter (`@hono/node-server`) serves both servers, and the engine thread runs on the same runtime as in the tests. Railpack installs Node in any case, because the root `package.json` has `packageManager`. Node 22.18 or later removes the types of the `.ts` files.
- **Dev server.** The Vite plugin in `vite.config.ts` gives the agent paths to the same app (`getRequestListener`); the app loads `api.ts` with `server.ssrLoadModule` at each request, so an edit of an app file applies at the next request without a restart. The config imports `app.ts`, which imports only the type of the API. An edit of `app.ts` restarts the dev server. `vite preview` has no API now.
- **Railpack** (Dokploy runs `railpack prepare`, then `docker buildx build` with the frontend `railpack-frontend:v0.15.4`; 0.15.4 is the default Railpack version of Dokploy): Node provider, Bun as the package manager, Node 22.23.5 (from `engines.node` `>=22.18`), Bun 1.4.4 (from `packageManager`); `bun install --frozen-lockfile`, `bun run build`, `bun run start`. Railpack 0.44.0 makes the same plan. Railpack and Dokploy do not set `PORT`: the server uses 3000. The image has Node, Bun, mise and all dependencies, also the tools of the build (to remove them needs the variable `RAILPACK_PRUNE_DEPS`; they are about 65 MB). The server uses about 100 to 170 MB after the first themes; the server runs as root (the Railpack image has no other user; the server only calculates and reads `dist`); the Node process has a peak of about 390 MB during a run that the time limit stops.
- **Dokploy.** The default build type of Dokploy is Nixpacks, so the user selects Railpack (one setting). Nixpacks 1.41.0 (the version of Dokploy) makes a plan with `bun i --no-save`, `bun run build` and `bun run start`, Node 24.10.0 and Bun 1.3.0; the build fails: Bun 1.3.0 makes a bad `node_modules` (`picomatch` is missing).
- **Checked** (local and in the Railpack image): the page and `/?c=…` 200 (HTML, `no-cache`); an asset with the one-year header and gzip; `/llms.txt` with `X-Forwarded-Proto: https` names `https://color.example.com/api/theme`; `/api/theme` GET and POST give `#ff5a1f`; `format=css` and `format=shadcn` 200; a body of 100000 characters gives the 400 "too long"; a heavy config gives 400 after 10.0 s, and during it `/llms.txt` and `/` answer in 0.005 to 0.02 s.

## Facts from phase 17

- **Gone in phase 18:** the `Dockerfile`, `.dockerignore`, the variable `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` and the API in the Vite preview server.
- **Docker.** See `Dockerfile` (root) and `.dockerignore`. Bun installs and builds; Node runs `vite preview` as the user `node`; Bun is not in the final image, and it has only the production dependencies (`vite` and `@vitejs/plugin-react` are dependencies of `apps/web` now, because the preview server needs them). The image is 468 MB (was 686 MB in the first build); a running container uses about 300 MB after the first theme.
- **Host and scheme.** The domain goes into Vite's variable `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS`: Vite refuses another host name (403), and always accepts localhost and IP addresses. `originOf(headers)` (`src/lib/agent-paths.ts`) gives the origin of a request from the Host header and `X-Forwarded-Proto` (only http or https; the first value of a list). `respond` takes this origin in place of the host, so the link and the guide have https behind Dokploy. A false header changes only the links in the answer to the same client (`no-store`).
- **Checked in Docker** (the domain `color.example.com`): the page via the domain and via an IP address 200; another domain 403; `/?c=…` 200; `/llms.txt` with `X-Forwarded-Proto: https` names `https://color.example.com/api/theme`; `/api/theme` gives `#ff5a1f` and an https link; `format=shadcn` 200; a heavy config 400 after 10.0 s, and during it `/llms.txt` answers in 0.012 s; the user is uid 1000; `docker stop` ends with SIGTERM (exit 143).

## Facts from phase 16

- **Guide** at `/llms.txt` (`src/lib/guide.ts`), plain text Markdown, 129 lines. The server makes it for each request: the address comes from the Host header; the default config, the status presets, the default categories and shape, the default page colors, the ladder size, the chart lightness range, the "no green" range (from `hueRange`), the hue names of the app, the size limit, the count limit, the step limit and the number of chart roles come from the code. It has the steps, the API, the config, "From words to a config", the problems, the link, the code and three examples. A test runs each example through the API (no problems) and compares the default config and the hue names.
- **API** (`src/lib/api.ts`): `respond(method, url, body, host)` gives `{ status, type, body }`, or undefined for a path that is not for the API. A Vite plugin in `vite.config.ts` (`configureServer` and `configurePreviewServer`) sends `/llms.txt` (also with a query; HEAD gives no body), `/api` and `/api/…` to it (`isAgentPath` in `src/lib/agent-paths.ts`, a file without imports; `/apis` is not the API). No new server and no new dependency. The engine runs in a Node worker thread of the server (see "After the council (round 2)").
  - The config does not import `api.ts`: the module loads at the first request. The dev server uses `server.ssrLoadModule`, so an edit of an app file applies at the next request (the engine thread starts again after an edit), and an edit in `src/lib` gives HMR (the log shows `(ssr) page reload`, which is only for the server side). The preview server uses `import()` of the `.ts` file (Node removes the types).
  - `GET /api/theme?config=<URL-encoded JSON>` and `POST /api/theme` (the config is the body). Query: `format` (css, tailwind, shadcn, json: the export of the app, as text; `exportFormats` and `exportCode` in `src/lib/roles.ts` are the one list and the one function for Export and the API), `roles` (the `r` format of the app), `mode` (the mode of the problem text). `GET /api/schema`: `configSchema`.
  - 200: `{ ok, link, palettes, problems, roles }`. `link` is `http://<host>/?c=v1.…` (and `&r=`). `palettes`: one object for each palette, `{ name, source, solid: { l, c, h }, categories: { background: [1, 2], … }, light: [hex…], dark: [hex…], contrast: { light: { "11": "6.0" }, dark: … } }`. `contrast` has the label of the table (`labelOf`) for each step whose category has a limit against the page. `problems`: `problemsOf` of the app as a list, with the label of each fix and the full config after it (`applyFix`, as the app does; an Accept fix on a config without categories gets the five default categories). `roles`: the palettes of the shadcn/ui roles (`selectRoles`).
  - 400 `{ ok: false, message }`: no config, bad JSON (a GET adds that a `#` must be encoded), a `ConfigError`, a category that the app cannot use, an engine error (the message of the worker), an unknown format or mode, a shadcn/ui export without its palettes, a count above 12 (`MAX_COLORS` in `src/lib/defaults.ts`, the limit of the app: a count of 100 stopped the server for about 57 s), a config longer than 20000 characters (the message of `readConfigJson`; a POST body stops at the limit). 404 for another `/api/` path, 405 for another method.
  - Time on the dev server: about 1 s for the first request (the module loads), then about 0.5 s for the default config, 0.03 to 0.07 s for two or three palettes.
  - Size of the answer for the default config: 4321 B, `palettes` 3811 B with the contrast labels (was 6534 B and 6024 B, with one object for each step).
- **Link** `?config=<URL-encoded JSON>` (`readConfigJson` in `src/lib/url.ts`): the checks of `?c=`, and the same notice for a bad config. After the load, the app writes `?c=` and removes `config`. It goes before `c` when both are there.
- **Page.** `index.html` has `<link rel="help" type="text/plain" href="/llms.txt">` and a `<noscript>` line for agents. With JavaScript the screen does not change.
- **Agent test** (from `curl http://localhost:5187/` only, then the guide): (1) "Brand #0f766e (teal). A gray that is a little warm. Status colors. Five chart colors without green.": brand `color`, a gray with hue 70 and chroma 0.008, the classic status colors, 5 chart colors. The first try excluded green as `[120, 165]` and got the green `#35a77f` (hue 165.5, the end of the range); with `[110, 175]` the chart colors are `#65d2be #3082f7 #ce44ad #f76920 #ffde00`. No problems. (2) "Dark-first SaaS app, brand purple around hue 300, page #0b0b0f in dark mode, text with APCA 75 on the page.": hue 300 (`#8551cc`), a tinted gray, the status colors, `contexts.dark`, the five categories with an APCA 75 limit on text, checked with `mode=dark`. No problems; the engine moved the text steps to Lc 75 or more. (3) "Only a brand #e11d48 and a neutral, 3 steps of background, no other colors.": two palettes, the shape with `background: 3` (13 steps; the solid steps are 10 and 11). No problems; `format=shadcn` gives a message, because shadcn/ui needs a negative and 5 chart colors. Each link opened in Chromium (dev and production build, light; the second also dark): the table has the same hex values as the API, no notice, no problem rows, no console errors.
- **Guide changes from the agent test:** an excluded range about 10° wider than the hue name; `mode=dark` for a dark-first theme, and the mode is not in the link; without "only", add a gray and status colors; without the palettes for shadcn/ui, give css or tailwind.
- **Second agent test** (a fresh agent, from the address only): three themes in 13 requests, no error. From its notes: the contrast labels in the answer (it calculated the ratios itself), the text on `mode` (the checks cover both modes; `mode` only sets the mode that the texts name; the link is the same), and the chart roles (with fewer than 5 chart palettes, other color palettes fill the other roles, for example `warning`). After the fixes: health app (`#4a7fd4`, a gray, status colors, 4 chart colors without red), coffee shop (brown brand, cream and dark-roast pages, text 7:1) and `#ff5a1f` with the shadcn/ui CSS each give no problems at the first request; each link opens in Chromium (light and dark, dev and preview server) with the same hex values as the API, no notice and no console errors.
- **Known limits.** Node refuses a request head longer than 16 KB with 431 and no body, so a long GET config gets no JSON message; the guide says to use POST. The API and the guide are only in the dev server and the preview server: a static host of `dist` has neither. The link uses `http`. The mode of the app is not in the link.
- **After the council (round 1).** More limits before the engine runs, because the engine runs in the process of the server: a shape of 1,000,000,000 steps stopped a preview server for good, a shape of 30000 took 9 s, and 45 palettes took 9 s. Now: 24 palettes or fewer after the counts (`MAX_PALETTES`; 24 take about 2 s, 3.6 to 4.3 s with `"distance": { "deficiencies": true }`), 6 steps or fewer in a category of the shared shape and of a palette shape (`MAX_STEPS`), 12 categories or fewer. A role that names a palette that is not there gives 400 (the app uses the default then). Two engine messages are changed for JSON: a color that is not a color, and the shadcn/ui export without 5 chart palettes. Each palette has `solid` (OKLCH of the main step), so that an agent can change one value of a given color. The guide puts the colors and the code first (the link is an extra), and says: "Adjust color" moves a color that the user gave; text on a solid step is not checked; the color-blind status colors make the error color orange.
- **After the council (round 2).** The cheap limits did not hold: a config of about 1.4 KB inside all limits took 44 s (12 categories of 1 step with page limits, 2 × count 12) to 336 s (12 categories of 6 steps with page limits), because the time grows fast with the steps that have contrast limits. During such a run the server answered nothing, also not the open app, and each web page can send such a GET to localhost.
  - The API runs the engine in a `node:worker_threads` thread (`src/lib/engine-thread.ts`, `src/lib/engine-thread.worker.ts`), with `handleRequest` of the app's worker, so the result and the messages stay the same. One thread stays for all requests (the engine loads in about 0.5 s); it sends one message when it has loaded. Runs go one at a time, in a queue.
  - Time limit: 10 s for one run (`TIME_LIMIT_MS`; normal configs take 0.01 to 4 s). The start of the thread and the wait in the queue do not count, so a config does not fail because of the config before it. After the limit the thread stops (`terminate()`), the next request starts a new one, and the answer is 400 "The config takes more than 10 s to calculate. Use fewer palettes, steps or contrast limits."
  - Queue: 4 requests or fewer, with the one that runs (`QUEUE_LIMIT`). More give 503 at once. So a request waits about 30 s or less before its run (measured: the 4th of 4 heavy requests answered after 41.7 s, with three thread starts).
  - `respond` is async and gets the run as a parameter: the plugin gives the thread, the tests give a run in their process (fast), a run that gives `time` or `busy`, or one that must not run (for the cheap limits). The tests of the thread use small test threads (`eval`) and one real engine thread.
  - Node loads the thread file in both servers (it removes the types; the engine is TypeScript that Node can load). The plugin stops the thread when the HTTP server closes. In the dev server, a change of a watched file makes the next request start a new thread, so the API uses the new engine code. Thread count of the dev server: 23 without and 24 with the thread, the same after 4 restarts (touch of `vite.config.ts`).
  - A new cheap limit: 4 contrast limits or fewer in a category (`MAX_LIMITS`; the app shows one). 500 equal limits took more than 15 s; now 400 at once.
  - Measured on the dev server and the preview server (the machine had a load of about 7 on 3 cores): each config of the council's table gives 400 after 10.0 to 10.3 s; 24 palettes with spread hue, chroma and lightness and `deficiencies` give 200 after 8.7 to 9.7 s (3.6 to 4.3 s on a machine without load, from the council); 500 limits give 400 in 0.01 s. During each run `/llms.txt` and `/` answer in 0.002 to 0.07 s. The default config takes 0.4 to 0.9 s alone, and waits for the run before it in the queue (8 to 12 s during a heavy run). 6 heavy requests at once: 4 get the 400 after 10, 20, 31 and 42 s, 2 get 503 at once.
  - Messages for JSON: the shadcn/ui export without a gray palette gives a JSON example of a gray (`neutral.tinted("brand")`) and `roles=neutral.<name>`; without a destructive or primary palette it gives `roles=destructive.<name>` or `roles=primary.<name>`. The guide gives the limits of categories, contrast limits and time, and says that the default checks and the `contrast` labels are against the page (a custom limit can be against another category).
- **After the council (round 3).** `close()` of the engine thread marks it closed: the requests in the queue get `busy`, and no new thread starts after the server closes (before, a request in the queue started a thread that nothing stopped). A thread has its own error and exit listeners until it ends: a thread that ends or fails while it waits is forgotten, the next request makes a new one at once, and its error does not stop the process. A failure of the thread or of the API module gives a JSON 500, not the error page of the server. The gray example of the shadcn/ui message follows the first palette of the config. Checked on the dev server: 3 heavy requests, then a restart of the server: no thread stays.

## Facts from phase 15

- **Breakpoints come from the content**: the table needs 640 px, the panel 360 px (`src/lib/layout.ts`, and the same numbers in `styles/screen.css`).
- **Panel.** From 1000 px the panel is next to the table. It shows the width that the user wants (560 px by default, or the drag), but not more than the window minus 640 px (`panelWidth`); the drag and the arrow keys of the grip use the same limit (was 70 % of the window). So at 1000 to 1200 px the panel is 360 to 560 px and the table keeps all columns. Below 1000 px the table or the panel fills the window: Preview and Export switch, a press on the pressed button goes back to the table (`nextPanel`), there is no grip, and the table shows first after a load. The editor keeps its state (an open color) while it is hidden.
- **App bar.** Below 1100 px Copy link and Preview show only their icon (with a tooltip; the text stays for a screen reader) and the text "Background" goes. The bar wraps by groups that stay together (the two page colors; undo and redo; Copy link, Preview and Export): 1 row from 900 px, 2 rows from about 440 px, 3 rows at 320 to 430 px. Below 560 px the separators go and the gaps are smaller.
- **Table below 620 px of its own width** (a container query on the editor, `container: editor`; the table needs 640 px, and a scroll bar of the editor can take up to 20 px of that; the table has no minimum width, so the editor does not scroll sideways). A row has two lines: the name and summary, the color and the row button; then the steps at the full width. The header puts each count above its name, centered over the column (the name is cut with an ellipsis and stays 24 px or wider), then "Color" and "Add a category" on a second line. The color in work uses the stacked structure of fewer than 3 columns (`.span` gets the full width); Duplicate and Remove go to a last line, so that the Tab order follows the screen: the band has them twice in the DOM, and only one place shows. The step columns of the rows, the header and the band keep equal edges.
- **Below 1200 px, a table narrower than 920 px** stacks the controls of the color in work too (the number of colors needs about 100 px). At 1280 px "5 colors" still goes past its box, as in phase 14 (not changed, because the screen at 1200 px and wider stays).
- **Contrast labels.** A label that goes more than 1 px past its step does not show (a flex-wrap rule in CSS; the text stays in the title and the aria-label). At 1200 px this hides the labels that phase 14 cut by 7 px; at 1280 and 1440 px nothing changes.
- **Popovers, menus and tooltips** keep 8 px from the edges of the window (`collisionPadding`), and a tooltip is never wider than the window.
- **Touch** (`hover: none`, `pointer: coarse`): the remove button of a row and the × of an excluded range show without a hover; text fields use 16 px text; a tap gives the focus to a count of the header, and only the focus opens its − and + (with a hover, the tap that opens the count also hit −); the steps of a page background are two rows of 6; the × of an excluded range has a hit area of 24 × 24 px above the strip, which moves down 20 px. Each hit area is 24 px or more and does not overlap (a check samples 24 × 24 px around each control).
- **Preview.** Two columns of cards when each can be 220 px wide, else one. Token tiles: 7 in a row, or fewer when a tile gets narrower than 60 px; in a preview narrower than 480 px, tiles of 76 px or more.
- **Check.** At 320, 390, 640, 768, 999, 1000, 1100, 1280 and 1440 px and at 200 % zoom (720 px): no sideways page scroll with the table, a band open, Preview, Export and each of 28 popovers, menus and tooltips; the app bar controls in the window, no overlap, no wrapped text; 5 columns in the editor. The phase 14 scripts give the same output. A pixel compare with phase 14: 1280 and 1440 px are the same in 8 states (5 pixels in dark at 1280 px, a label edge); 1200 px differs only in the cut labels.
- **After the reviews.** When the window gets narrower than 1000 px with the panel open, the table shows (the panel stays closed when the window gets wide again); with the focus in the panel, the focus goes to its button. `--want` is a registered property that is not inherited, so a drag of the grip recalculates only the panel. The grip gives its values to a screen reader from the window width, also after a resize. Below 1200 px the open count of the last column goes to the left by what does not fit (`translate` with a container unit), so that it does not cover "Add a category". The focus goes with Duplicate or Remove when a window resize changes the table to the other layout. At each width, a click on a count number does not keep the count open: only a hover, the focus on − or +, or a tap without a hover opens it.
- **Known.** In the stacked band from 620 to 919 px, the Tab order goes Duplicate, the hue strip, the Hue field, and the strip is above Duplicate on the screen. A focused Copy link or Preview button loses the focus when the window crosses 1100 px. In the header below 620 px, the Tab order goes by column (count, then name), because each column is one unit. The Phase 14 limit stays: in the category popover, Escape closes the popover and does not reset a bad text first.

## Facts from phase 14

- **The hue strip is a range slider** (`src/components/table/hue-strip.tsx`, math in `src/lib/hue.ts`). A hue that the user controls (an exact color, a fixed hue) has a thumb: a drag or a click sets the hue, the arrow keys change it by 1° (Shift: 10°) and wrap at 0/360. An included range and each excluded range have a handle at each end (a slider for the keyboard) and move with a drag inside; they wrap past 360 and keep 5° or more (and leave 5° free). An excluded range shows × on hover and on focus; a click on its body does nothing. A followed hue is a flat tick; the colors of a free hue are small dots with a hairline. Each handle has a hit area of 24 px that goes 16 px out of the range and up to 8 px into it, so the handles of a narrow range do not overlap.
- **During a drag** the strip shows its own value at once and sends each change to the config in a React transition; the local value also ends in a transition, so the mark does not jump back and the end of a drag sends no second config. Each drag has its own key (`hue:<color>:<start time>`) and is a gesture in the history (`isGesture` in `src/lib/history.ts`): one drag is one undo step, also after a pause. Arrow keys use the key `hue:<color>` and join when they are fast. A click on the thumb changes nothing; a click on a free part of the strip sets the value with one engine run. A drag takes the focus to a mark of the strip.
- **Marks and hit areas.** A mark (`.mk`) is at the end of its range; its handle (`.hd`) is only a hit area of 24 px: 8 px into the range and the rest out. The two hit areas of a range do not overlap: they meet in the middle of a narrow range and in the middle of the free part of a range of almost the full circle. A hit area goes at most 8 px out of the strip. Only a range that is narrow and at the end of the strip (350–355°) has a smaller hit area. An excluded range is above the frame of an included range.
- **Remove an excluded range.** The × is above the strip, after the range (it shows on hover and on focus). A press on × that moves more than 3 px is a drag of the range; without a move it removes the range. After a remove, the focus goes to a mark that stays, else to the Hue field.
- **The Hue field takes hue names**: "red" is the range of red (from the middle to the center before it, to the middle to the next center: red 5–40°), "not red, blue" excludes these ranges and keeps the included range. A color with the name of a hue goes first. A rule with only excluded ranges shows as "not red, blue", as in the summary; in "not …" a name is each excluded range of the color with that name, else the range of the name, so the text of a rule gives the same rule. A typed hue range has a width from 5° to 355°, as on the strip and in "Add a hue range".
- **Fields** (`ValueField`). The typed text is a draft. Without a draft a field shows its value, also when another control changes it. A draft ends when it applies, on Escape, and when another control changes the color (the fields of a color pass its palette as the source).
- **Close and remove.** × of the band closes it; Remove (trash icon) is in the band and on the hover of a closed row. Duplicate is in the hue row; the icons align with the name.
- **Focus.** An open band puts the focus on its name (also for a new color from "+ Color" or Duplicate; the menu holds the focus until it closes, so "+ Color" gives the focus itself). A close (Escape, ×, a click outside) gives the focus back to the name of the row; a remove gives it to the next row, the row before, or "+ Color". A click on a row does not move the page: the band scrolls into view only for a new color.
- **Escape** closes only the top layer: a popover, a menu or a tooltip marks the event as handled (Radix calls `preventDefault`). A field with a changed text resets it and marks the event; else Escape closes the band, also from a text field.
- **Hover and cursor**: one rule set. Text fields have the I-beam; a disabled control has the arrow and is dim. A closed row has a quiet hover background. The label and the input of a field fill its box, so each click in the box focuses the input; the color input covers 28 × 28 px. Fields have a 2 px focus ring. The − and + of a header chip are 24 px wide when they show (was 18).
- **Words.** No row labels Hue and Color in the band; category names as typed; "Looks like brand."; no help sentences ("Add a hue range", the preview card, the export formats); "Lightness range". A message is below its field: in the flow in a popover, a bubble in the band.
- **Contrast.** Gray text is `--fg2`, 5.28:1 or more in light and 7.39:1 or more in dark; `--fg3` is for icons and placeholders. The error bubble is 16.3:1. Contrast labels on the steps are 11 px. The header gap is 3 px (was 6), so "background" fits at 1440 px.
- **Wait cue.** While the engine calculates, the steps dim to 70 %, from 150 ms after the start.
- **Preview.** The sample controls are real elements (buttons, a switch, a field, a text area) with the hover and focus states of shadcn/ui, from the variables of the export only. They have no effect; Cancel clears the fields. A token tile that opens a menu has a chevron.
- **Remove** has the trash icon everywhere (a row, the band, a category, a contrast target); × closes.
- **Not done.** Narrow windows (phase 15). In the category popover, Escape closes the popover and does not reset a bad text first (Radix gets the key first).

## Facts from phase 13

- **The screen.** An app bar (page backgrounds, Light and Dark, Color-blind safe, undo, redo, Copy link, Preview, Export), the table of colors at the left and a panel at the right (560 px; its left edge drags; Preview shows or hides it; Export shows the code in its place). The Light and Dark control is the mode of the app; the table and the preview show the same mode. There is no "System" choice any more: without a stored choice the app follows the system, as before.
- **Columns.** A column for each category, in the order of the start of its range. Its width is its range on the ladder (a CSS grid of `minmax(0, Nfr)` with 8 px gaps; N is the number of ladder cells). Each row, the band and the header use the same grid, so the edges are equal to the pixel. At 1440 px with the panel the edges are those of the Figma file (262, 351.3, 359.3, 493.3, 501.3, 635.3, 643.3, 732.7, 740.7, 830). The steps of a palette divide its column; a palette with fewer steps than the shared number puts each step in the slot of the nearest shared step (the main step for one step). Logic in `src/lib/table.ts` (`columnsOf`, `linesOf`, `problemsOf`), with tests.
- **Constraints as text** (`src/lib/constraints.ts`): a value ("267"), a range ("70–80"), a color to follow ("brand + 30", "brand × 0.5") or Auto (empty). Saturation is a percent of chroma 0.4, lightness a percent. The summary under a name: "Exact", "Follows brand", "Hue 15–35°", "× 5 · not red, blue" (the name of an excluded range comes from its middle).
- **Edits** (`src/lib/edits.ts`): own steps of a color (`setPaletteSteps`; a number equal to the shared number follows it, also when the shared number changes), `setConstraint`, `addHueRange` (include replaces the range, exclude adds), `removeExclude`, `setColors` (more than one color needs a free value: a color without one gets a free hue; a color that others follow keeps one color, because the engine cannot follow a count), `addPreset` (Blank, Neutral, Negative, Warning, Positive, Info, Distinct), `duplicatePalette`, `removeKeepingFollowers`, `setColorBlindSafe` (status colors are found by their hue range, so a renamed status color changes too).
- **Problems.** `contrast`, `order` and `distance` diagnostics show under their row; `adjusted` notes do not (the colors already pass). The engine gives one fix for each diagnostic. Its label comes from its patches: an override removal is "Adjust step", `adjust: true` or a new hue or lightness rule is "Adjust color", a lower limit is "Accept 3.1:1", a lower minimum is "Accept the difference". The app adds the Accept fix when the engine fix is not one: it lowers the target to the contrast of the step (the smaller of both modes, because a target is the same in both), or the minimum to the distance. A problem in both modes shows once; a problem of the other mode says its mode.
- **Default colors.** `series` is now `distinct`: 5 colors without red and blue (`exclude: [[350, 40], [215, 300]]`). The ranges are wide because the ends of an excluded range can be used, and OKLCH hues near 10 and 270 still look red and blue; narrower ranges gave a crimson or a color next to the brand. The default config has no diagnostics with these ranges.
- **Removed.** The old editor, the tabs, the scales and warnings views, the shadcn/ui components, and the edits that only they used (presets of the old editor, adjust, overrides, strict, shared shape).
- **Review fixes.** A color with its own shape has no steps in a category that its shape does not name (a new category too); an edit of its steps does not add the shared numbers. The names of the colors of a count (`info-1`, `info-2`) are taken names: a new name skips them, and "one color more" is off when a new name is taken. A fix label comes from the values of its patches; a fix that removes an override and lowers a target says both ("Adjust step and accept 3.9:1"); a WCAG and an APCA target each have their own value. Accept the difference uses the new `distance` number of the engine diagnostic. An exact color gets its rules from its own color, also before the first result. The summary of a color with a free hue shows a saturation or lightness that is not Auto. The band of fewer than 3 categories puts each control on its own row. The count chip, the color picker and the exact color field show the focus. The app theme has no `series` palette, and the dependencies of the removed shadcn/ui components are gone.
- **Not in the engine** (the design needs it, the app does not invent it): "Adjust palette" (all steps change) has no engine fix; the engine gives one fix for each problem, so most problems show two buttons, not three. The ends of an excluded range can be used, so an excluded range must be a little wider than the hues to avoid.

## Facts from phase 12

- A spread hue rule has `exclude`: a list of hue ranges that the hue does not go into ("no red, no blue"). A range can wrap past 360; it works with or without `range`. Only a hue can exclude; a rule that excludes all of its hues is an error.
- The search maps its value onto the parts of the range that are left, end to end, so an excluded part takes no space and the colors of a count share the hue that is left.
- Without `exclude`, the results do not change: the benchmark is still 1.472 / 1.476.

## Facts from phase 11

Found when a first-time designer used the web app (phase 10), and by the two agents of phase 8: the colors and the warnings were not what a designer expects.

- **No brown status colors.** Without a chroma or lightness rule, a palette gets the natural color of its hue, from the reference solids near that hue. Radix brown (hue 61, chroma 0.08) was the only reference between orange (45) and amber (81), so hues from 55 to 70 gave a brown: the warning of a yellow brand, and the negative of the set without red and green. Now a reference with less than 60 % of the chroma of its neighbors (within 45 degrees of hue, on both sides) is a muted color and does not count. The most muted goes first and the others are measured again, so muted colors side by side (brown with gold and bronze) do not hide each other. A color without a neighbor on each side is not muted: its low chroma can be the limit of the gamut (teal, sky in a small base). Only brown is muted in the Radix base (0.42; the next is sky at 0.84), and none in the Tailwind base. A brown input color still gives the brown scale.
- **Distance only between palettes that are used together.** Before, each pair of palettes was compared, also a chart color with a status color or with the gray. With the color vision check and 13 or more palettes, some pair was always below the minimum (with `deficiencies`: the default colors, 7 warnings; with the set without red and green, 6; a teal brand, a pure gray, the set without red and green, 8 chart colors and an accent `#7c3aed`, 17), and no fix helped. Now the palettes of one count are compared with each other (a count of 1 is a count), and the single palettes with each other. The spread search uses the same pairs, so chart colors spread on the full hue circle. The same cases now give 0, 1 and 4 warnings; the ones that stay are true (a blue brand and a purple info look the same with a color vision deficiency).
- **A distance fix first changes a color that the engine placed,** not a color that the user gave: "Let the engine vary the lightness" of that palette or count. A count gets the full range (0.45 to 0.85). A single palette gets 0.15 on each side of its lightness: with the full range, the warning of a yellow brand went to the dark end and was a brown again (`#814300`); now it is a dark gold (`#cea600`). The engine places the hue again too. Then the fix frees a fixed hue, and at last it lowers the minimum. Before, the fix of `info` and a given `accent` freed the hue of the accent. A fix can need more steps, as before; each sequence in review ended without warnings in 1 to 4 steps, and the number depends on the order of the fixes.
- The lightness fix of a count doubles its spread values: `categorical(8)` with `deficiencies` goes from about 0.4 s to 1.0 s. The search itself is not slower: mixed configs calculate 40 to 50 % fewer pair distances.
- This changes the Spread rule of the core model: a value goes as far as possible from the palettes that are used together with its palette, not from all other palettes. A single spread palette with no other single palette stays at its first value: the middle of its range, or hue 0 for the full circle.
- The council approved (Opus 8/10, GPT Sol 9/10). Both ran brands around the hue circle with each status set, with and without the color vision check, and 5, 8 and 12 chart colors (144 and 216 configs): no brown status color, each result repeatable, each fix sequence ends without warnings. All 9 new tests fail with the old engine. The benchmark did not change (1.472 / 1.476).
- Known limits, not changed:
  - In 24 of 144 configs with the color vision check, the last fix lowers the minimum: the colors do not get apart, the check gets weaker. The minimum is one value for the config, so a lower minimum can also hide other true warnings.
  - A brand and the gray can be near with a color vision deficiency (teal and gray with protan vision: 1.7). The only fix of a pair with a gray is a lower minimum, when no palette of the pair was placed by the engine.
  - With the color vision check, the search raises the smallest distance over all vision types. It can give up distance for normal vision for a small gain there (the Harbor example: negative moves 6 degrees toward the orange brand, 16.6 to 13.1 for normal vision, for 10.4 to 10.8 in the smallest). No warning shows.
  - The lightness fix can make a negative of the set without red and green a light peach (`#ffb376`). It is not a brown.

## Facts from phase 10

**Reverted.** The owner rejected this app: "UX stayed as bad or even got worse. Collapsibles are an anti-pattern most of the time. I cannot find the option to select the step count per palette anymore. Definite regression." The cause: the design read "simple" as "hide the complex parts". It put the steps, the groups, the rules and the contrast targets behind ten panels, dialogs and collapsibles, and the step count went three levels deep. The owner asked to convey the complex parts, not to hide them. The usability tests with agents measured if a control can be found, not if the app is good to use. The code is in the history (merge `1122f20`, and the app fixes in `59856ed`); its logic in `src/lib` (groups, labels, issues, hex, status) can be used again. The facts below describe that app.

The web app is one screen, as `apps/web/DESIGN.md` tells. The first design showed the config as a form.

- **Structure.** The header has the name, the issues, undo and redo, the light and dark switch, the settings ("Settings" with text from 1024 px), "Copy link" and "Export". Your colors are on the left (30rem), the preview on the right. Below 1024 px, a switch shows "Colors" or "Preview"; below 768 px, undo, redo and "Copy link" go into a menu, and below 360 px the settings too.
- **Your colors.** A legend names the groups of steps. Four groups: Colors, Gray, Status, Charts. A row has the name, the color control and a strip with one swatch for each step. A swatch opens a panel with the values, the contrast, the issues of the step and "Edit this step". The details of a color open below its strip. The tabs, the scales table, the presets, the side-by-side preview, the description paragraphs and the System/Light/Dark menu are gone.
- **New logic in `src/lib`, with tests:** `groupColors` (groups.ts); `ruleChoice`, `colorSource`, `groupLabel`, `legend` (labels.ts); `splitIssues`, `issueTitle`, `issueMessage`, `fixLabel`, `stepIssues` (issues.ts); `textContrast`, `setTextContrast`, `chartCount`, `setChartCount` (edits.ts); `parseHex` (hex.ts).
  - A palette is gray when it has no exact color and the engine makes it gray, so an exact gray brand stays in Colors. Before the first result, the chroma rule decides (fixed below 0.04, or a factor of 0.25 or less).
  - The text contrast is the WCAG limit of the category `text` against the page: 4.5 is AA, 7 is AAA. A return to AA removes the categories when they are equal to the default, so the link stays short.
  - The chart stepper changes the first palette with a count. The chart preset stays a preset (`categorical(n)`, with the lightness spread above 8); a changed palette keeps its rules and gets the new count. 0 removes each palette with a count. A count above 12 (from an old link) becomes 12.
  - `fixLabel` makes the label of a fix from its patches, in the words of the app ("Reset step 11", "Lower the text contrast target to 4.5", "Make the hue of accent auto"). An unknown patch keeps the label of the engine. `issueMessage` removes the place from the message of the engine and changes its words.
  - The preview chart shows up to 12 chart colors (was 10).
- **Small changes in existing logic:** `addPalette` takes a name (the app uses "accent"); the name messages say "color" and "group".
- **Light and dark.** The switch keeps `light` or `dark`; without a choice the mode follows the system. The strips, the preview and the app use the same mode. An old link with `tab` opens, and the router removes the parameter.
- **Color picker.** `react-colorful` (about 2 kB): a color area, a hue slider and a hex field. The picker sets an exact color. A palette with a count has no color control, because an exact color would remove its count.
- **Problems in practice.** The engine corrects most contrast problems itself, so a low brand color with AAA text gives notes ("Adjusted for contrast", 11 for the default config), not problems. Problems come from steps set by hand, from colors that are too similar, and from step order.
- **Check.** A script in headless Chromium ran the acceptance list at 1440, 1024 and 390 px, in light and dark: each item passes; the tasks take 1 to 3 actions (brand color 2, pure gray 1, color-blind safe 1, 8 chart colors 3, second color 1, copy brand 9 2, dark mode 1, dark background 3, step by hand and reset 3, find and fix a problem 2, copy Tailwind 3). The same script passes on the production build. No horizontal scroll from 320 px in each state. Each text of the app has WCAG AA contrast in light and dark, also in the panels and dialogs. No console errors, no failed requests.
- **Review fixes** (three code reviews and a usability test with a first-time designer; `apps/web/DESIGN.md` has the changes of the design):
  - The Gray and Status controls change the rows of their group with their names (`applyNeutral`, `applySemantics` take the names; `neutralChoice`, `semanticsChoice` replace `activePresets`). A status color gets the preset of its role, with the names that `src/lib/status.ts` knows; a missing role gets its preset name; "Add gray" uses a free name. An option is selected only when the rows are equal to it. With two grays, each gray gets the preset.
  - A row stays in its group while its color picker is open (`groupColors` takes pinned rows). After the picker closes, the row moves, and the focus goes to its color control again.
  - A color without steps shows an empty strip (`mainStepIndex` gives -1). Before, the app failed, also after a reload.
  - Issues: "Colors too similar" is one item for all pairs, with one button for each different fix (`issueItems`); the header count is the number of items. The main swatch of each color of a pair has the mark and the fix. A note has no button. `issueMessage` also changes "the override of step N", "APCA Lc" and the names of groups; a test for each message variant uses engine results and matches numbers with a pattern. If the engine changes its messages, these tests fail.
  - Keyboard and focus: a strip is one Tab stop (a toolbar with the arrow keys, Home and End); 25 Tab stops in the left column of the default colors (was 95). The focus goes to the next control when a button goes away (the add buttons, "Remove color", a fix in the swatch panel, Escape in the settings below 360 px). A row has a key that does not change with a rename. Each popover has a name. Undo and redo keys do nothing while a dialog is open.
  - Speed: a swatch is memoized and gets its values as props; its panel mounts when it opens. The engine state changes only when the pending flag changes, and `useMedia` keeps its subscribe function. A 40-move drag in the brand color picker (production build, headless Chromium, the two builds in turn, three runs each): main thread time for each move from 141–153 ms to 66–69 ms, script time from 95–103 ms to 27–29 ms. `matchMedia` calls during 10 moves: from 6141 to 0.
  - The legend has the step numbers. The names are 10.5 px; when a name is wider than its steps (below about 430 px of column width), the names go on two lines. The left column keeps the space of its scroll bar.
- **Open.** Some texts of the example interface are below 4.5:1 with the default colors (status text on tinted surfaces 4.1 to 4.4, the "Remove member" button 3.4 in light). They are the colors of the user, as before; the engine limits are against the page only.
- Second usability test (a new first-time designer, a dark orange brand): each of the 12 goals reached, 1 wrong attempt. Fixed after it: a hex field applied each valid value while the user typed, so `#0b0d10` showed for some seconds as the bright green `#0b0`; now a value applies with 6 digits, and 3 digits apply with Enter or when the user leaves the field. The color picker opens with the focus in the hex field and its text selected, so that a click and then a typed value works. The message of similar colors has no numbers. The tooltip of a swatch says what its mark means. The color control of an exact color shows that color, also when its main step is set by hand.
- The council approved (Opus 8/10, GPT Sol 9/10). Known limit: some text of the example interface is below AA with the default colors (status text on tinted surfaces, 3.4 to 4.4), because the default contrast target of text is against the page only.

## Facts from phase 9

Four improvements to the web app, which phase 7 left open.

- **Favicon.** `apps/web/public/favicon.svg` shows four steps of the brand palette of the app. The colors are fixed values from the app theme. The `theme-color` of the page is the page background of the app mode; the app sets it.
- **shadcn/ui roles.** The shadcn/ui export has a selection for primary, neutral, destructive and the 5 chart colors. `selectRoles` in `src/lib/roles.ts` is the one source: the chosen palette, else the default of `toShadcn`. The export gives the selection to `toShadcn`, and the preview uses the same selection, so the two agree (a test compares them, also for chosen roles). The negative status color of the preview is the destructive role.
  - The choice is in the `r` parameter of the link, for example `primary.info_charts.a.b.c.d.e`. A palette name has only letters, digits and hyphens, so the text needs no escape. A part that is not valid is ignored. A choice that is the default is not kept.
  - A role that names a palette that is not there (after a remove, or from an old link) uses the default. The name stays in the link, so an undo of the remove gives the role back. A palette rename changes the name in the roles, in the same undo step; for a palette with a count also its numbered palettes (`series-1`), and only then, so a separate palette `brand-2` keeps its role when `brand` gets a new name.
  - An invalid selection (the same chart palette twice, a palette without the necessary category) shows the message of `toShadcn`. A role without a default shows “No palette”; the chart places fill from the first.
  - The roles are part of the undo history: the history keeps the config and the roles together (`Work` in `src/hooks/use-config.ts`), and the link writes `c` and `r` together. Reset removes the roles, and an undo gives back the config and the roles. While the engine works on a newer config, the role selection, copy and download of the export are disabled, because they belong to the result. After a palette rename, the preview shows the default role until the engine has the new result (about 1 s).
- **Category rename.** `renameCategory` changes the key in `categories`, in the shared shape, in the shape of each palette, and in each limit `against` it. The name rules are those of a new category. The colors do not change. It is one undo step.
- **Dark mode of the app.** The header has a menu with System, Light and Dark. The choice is in local storage (`color:appearance`); a script in `index.html` sets the class `dark` before the first paint, and a test runs that script against the rule in `src/lib/appearance.ts`.
  - The dark page stays the default of the engine (`#111111`). The app config did not change.
  - The dark variant of the app is `.dark` without `.light` (in `app.css`, not in the generated theme), so a light preview in a dark app keeps its light component styles. `color-scheme` follows the same classes, so the controls of the browser match.
  - In dark mode, `--ring` is step 11 of the brand palette. The solid step, which `toShadcn` gives, has 3.5:1 on the page but 2.7:1 to 2.9:1 on the tinted surfaces. With step 11, each focus indicator has 6.9:1 or more.
  - Fixed colors now have a dark value: the outlines of swatches and previews (black in light, white in dark), the number on the warning count, and the step numbers of the ladder.
  - Found in the same check, and corrected in both modes: the inactive tabs (3.46:1 in light), the text of the two “Remove” buttons (3.85:1 in light), the focus indicator of those buttons, and the tab panel, which had no focus indicator.
- Manual test in headless Chromium at 1440 px and 390 px, in light and dark app mode: each view, the role selection (defaults, a choice, the link, a reload, a rename, a remove, the same chart twice, one palette only, six bad `r` values), the category rename with a bad name and an undo, the app mode (system, a change of the system, a choice, a reload, a bad stored value, the keyboard). No console errors, no failed requests, no horizontal page scroll (also at 320 px). A script measured the contrast of each text and of each focus indicator.

## Facts from phase 8

- Two agents made a palette from `packages/engine/README.md` and the CLI only, without the engine source and without help: GPT-6.1 Sol made `examples/fieldnote` (teal brand, shadcn, 6 chart colors, status colors for color vision deficiency); Claude Opus 5.5 made `examples/harbor` (orange brand, plain CSS and Tailwind, 8 chart colors for color vision deficiency, a dark page `#0b0d10`). Both ended with no errors and no distance warnings, kept the `adjusted` corrections for WCAG AA, and checked the text contrast of the output themselves. Each wrote a `NOTES.md` with the problems it had.
- The README now answers each problem: JSON for each preset, custom categories replace the defaults, the scope of a limit (one palette; nothing to check without the category), what an `adjusted` fix does, distance fixes and the better lightness change, the shadcn variables and the page as `--background`, step numbers of a custom shape, the default page colors, spread rules solved together, the orange negative of `withoutRedGreen`, chart contrast against the page, `parseConfig` takes a parsed value, the import, `--format json`, and CLI paths.
- A distance fix that frees a hue does not always reach the minimum (found in review). With `deficiencies: true`, fixed lightness 0.6, chroma 0.04, hues 0 and 1 and minimum 20, freeing "b" gives 10.3, and freeing "a" next removes the warning. With `deficiencies: false`, chroma 0.045 and minimum 40, three fixes: free "b" (36.1), free "a" (37.4), lower the minimum to 37. Each new diagnostic has its own fix, so the warning goes away in some steps. The phase 5 guarantee holds for contrast, adjusted and order fixes; the README says so. A check run of the spread search for each distance fix would close the gap, at about 1 s for each run.
- Bun does not set `INIT_CWD`, so `bun run color` reads paths from the repo root. From another folder, run `bun <repo>/packages/cli/src/cli.ts`.
- Open: the owner makes the colors for one real project with the web app (definition of done, item 4).

## Facts from phase 7

- The web app is in `apps/web`: Vite, React 19, TanStack Router (one route, client only), Tailwind CSS v4, shadcn/ui (Radix base). `apps/web/README.md` describes the parts.
- The config is in the link: the `c` parameter holds compressed JSON (deflate, base64url) with the prefix `v1.`. The default config has no parameter; the default config with a changed brand color is about 250 characters. A bad link (also one with categories that the engine cannot sample) gives a message with the path of the problem, and the app shows the last valid config (kept in local storage) or the default config. The router reads a value such as `123` as a number and keeps the raw value of a key that the validation leaves out; the route sets each key and changes other types to text.
- Undo and redo keep 100 steps. Edits with the same key that follow each other in less than 1 second (a drag, a typed number) are one step. The link changes with `replace`, so the browser history does not get an entry for each edit.
- The engine runs in a Web Worker. The scheduler sends one config at a time; while the worker is busy, only the newest config waits. A result always shows; an error shows only for the newest config, and the last good result stays. First result after page load: about 1.4 s in the production build.
- The ladder control shows each category as a lane on the 12 steps: the range, the main point and the sampled steps. The ends and the main point are sliders (drag, arrow keys in steps of 0.5, Page Up and Page Down in steps of 1, Home, End), and number fields set the same values. The parts stay in order: a part that passes another part pushes it. A typed value pushes from the category as it was when the field got the focus, so that the keystrokes of one number do not push for good. The ends of a range sit outside it, so that the main point on the same step does not cover them.
- The preview sets the shadcn/ui variables on a container for each mode, so the real components show the new colors. The mapping is the same as `toShadcn` (a test compares them), with fallbacks: a missing category uses the step nearest to its Radix position; without a gray palette, the primary palette is the neutral; without chart palettes, the other color palettes are the chart colors.
- The app makes its own theme: `src/theme/app-config.ts` goes through `definePalette`, `toShadcn` and `toTailwind`, and the output is `src/styles/theme.generated.css`. A test fails when the file is not up to date. The app config has a text limit against `component`, because the app puts colored text on tinted surfaces; without it, the warning text had 4.39 on the page and 4.16 on its step 3.
- Manual test in headless Chromium (desktop, 390 px and 320 px): edit a color, pending state, link in a new page, four bad links, undo and redo, warnings and fixes, ladder with keys and with a drag, steps, limits, presets, add, rename and remove a palette, an engine error and its undo, the four exports, copy and download. No horizontal page scroll from 320 px.
- Findings on the engine, fixed at the merge: `toShadcn` now uses the page background (the result has `contexts`) for `--background`, `--card` and `--popover`, because the limits are measured against it; `--ring` is the solid step of the primary palette (it was step 8, about 2.4 against the page). Not changed: `--input` (neutral step 7, about 1.5), as in shadcn's own defaults.
- Not done: an interface for the shadcn roles in the export (the defaults of `toShadcn` are used, and its error message shows when a role has no palette). A rename of a category. Dark mode for the app itself.

## Facts from phase 6

- `parseConfig` walks `configSchema` (JSON Schema 2020-12) itself, so the schema is the one source of the structure, and names the path of the first problem. A test runs the parser and Ajv (a dev dependency) on the same valid and invalid configs. Checks that need the whole config (bounds, relations, categories) stay in `definePalette`. Palette names start with a letter and have only letters, digits and hyphens, because they become CSS variable names.
- Exports: `toCss` (Radix names `--brand-1` and `--brand-a1`, light on `:root`, dark on `.dark`, P3 inside `@supports` and `@media (color-gamut: p3)`), `toTailwind` (the same, plus `@custom-variant dark` and `@theme inline` colors such as `bg-brand-9`), `toShadcn` (the shadcn/ui color variables by role: neutral, primary, destructive, 5 distinct chart palettes; defaults by kind and name; text on the primary is white or the dark neutral text, chosen once per mode; the radius stays in the user's stylesheet), `toJson`. Snapshot tests for each; a config exported as JSON and loaded again gives the same result.
- CLI: `packages/cli`, `bun run color <config.json> --format css|tailwind|shadcn|json [--out file]`, shadcn roles with `--primary`, `--neutral`, `--destructive`, `--charts`, and `--schema`. Diagnostics go to stderr; exit code 1 for an invalid config or an error.
- The workspace uses Bun (merged from `chore/bun`).

## Facts from phase 5

- A category can have contrast limits: `{ against: "page" | category, min, model: "wcag" | "apca" }` (`"page"` is the page background; the name avoids a clash with the Radix category `background`). A limit against a category applies to each of its steps in the same palette; with no such steps in the shape, it has nothing to check. Limits are checked at entry (known category, not its own, known model, min of 0 or more). Each step carries its contrast to the background in both models. The Radix categories require WCAG 4.5 for text against the background; Radix orange and yellow step 11 (4.37 and 4.43 on white) get a small correction.
- Corrections, in priority: (1) contrast limits, by the smallest lightness change: 64 samples find where all limits of the step pass (also inside the range), and a binary search refines the edge; limits against the background only move a step away from the background. The solid step goes first, and the other solid steps keep their lightness gap to it; then limits against the background, then limits against categories. (2) The order of the steps outside the solid category; the steps after an override follow it. An order move keeps the limits of the step; where no ordered lightness meets them, the step stays and an `order` diagnostic reports it. Contrast and order passes repeat until nothing moves (at most 4 rounds), because an order move can change the contrast of a limit against the moved step. A correction first stays on its own side of the steps it is measured against, and of the page background; it crosses them only when nothing passes there. (3) Nearness to the ladder: a last pass moves each corrected step back toward its ladder color, as far as its limits, the order and every passing limit allow; a step that gets back to the ladder has no diagnostic. The solid steps stay together. Contrast is measured against the background as shown: mapped into the gamut, not rounded.
- The input solid stays by default (`adjust: false`). Overrides (`overrides: { light: { "12": "#101010" } }`, by step number in the shape) stay as given when other inputs change; they are checked but not corrected.
- Diagnostics: `contrast` (limits fail: input kept, override, or unreachable; an error in strict mode), `adjusted` (a correction moved a step, or another step's limits hold it away from the ladder; the steps that moved with it are listed in `moved`), `order`, `distance`. Every step that a correction moved is covered by a diagnostic; tests check this. One diagnostic covers both gamuts, with the union of the failing limits and the smallest contrast of each. Each has a one-step fix: a list of patches (`{ path, value }`); `applyFix` applies them. A lowered limit takes the smaller contrast of the ladder color at the time of the correction and at the end; a second run of the palette's scales with the lowered limits checks that the finding goes away, and lowers further if not (at last to 0). When several fixes set the same number, each takes the smallest. Guarantee: each fix removes its own diagnostic. A lowered limit is checked by a second run of the palette's scales; limits of other categories that still hold the step join the fix; a shared value is used only when the check passes with it. Removing an override or setting `adjust` is offered only when a check run shows that it helps; a fix can also remove an override and lower the limits that then hold the step. A fuzz of 150 random configs (1 to 3 extra limits, a second palette, adjust, overrides, custom backgrounds; 1253 fixes) found no fix that leaves its diagnostic and no moved step without a diagnostic. Applying all fixes at once usually clears all diagnostics; when it does not, the remaining diagnostics have their own fixes. The distance fix frees the hue of a palette with a fixed hue or a color shorthand (keeping its chroma and lightness); for two grays, or when no palette can move, it lowers the minimum.
- The check test covers more than 1000 declared pairs over the 29 Radix solids, two backgrounds, both modes and both gamuts, and matches each failing pair to a diagnostic for that limit.
- Not reported: an order move whose cause is neither a correction nor an override (a ladder that is out of order by itself). It is unlikely; the step keeps its limits.
- Note for phase 6: `applyPatch` creates objects, not arrays, for index keys on a missing path, and a removal by index shifts later indexes. Current fixes do not do this.

## Facts from phase 4

- Rules are plain objects (`fix`, `relate`, `spread` make them), so a JSON config can hold them. A `color` shorthand fixes all three properties. Without a rule, chroma and lightness take the natural solid of the base at the hue (the inverse-distance mean of the reference solids by hue, with the weights of the fit). A palette with an OKLCH chroma below 0.04 uses the gray reference scales.
- Each solid is a function of the spread values: fix, relate (value * factor + offset; hue takes only an offset; recursive, with cycle detection) and the natural defaults. Hue wraps into [0, 360), chroma stays at 0 or more, lightness stays in [0, 1]. Relate to a palette with a count is an error.
- `count` belongs to the palette: it makes `name-1` to `name-n`, each with its own spread values.
- Spread: a repeatable coordinate search (36 candidates per variable, 3 rounds on finer grids). It compares the sorted distances between each moving palette (spread directly or through relate) and every other palette, smallest first (leximin), in CIEDE2000 between the sRGB-mapped solids. With `distance.deficiencies`, the distance is the smallest over normal, protan, deutan and tritan vision (Machado 2009, full severity). Pairs nearer than `distance.minimum` (default 10) get a warning.
- Presets: `neutral.pure`, `neutral.tinted`, `neutral.harmonic`; `semantics.classic` (red, amber, green, blue), `semantics.withoutRedGreen` (orange, yellow, blue, purple); `categorical(count)`, which also spreads lightness above 8 colors. 10 chart colors stay 10 or more apart, also with deficiencies.
- Speed: `categorical(10)` with a brand takes about 0.8 s, 1.5 s with deficiencies. The web app must run the engine off the main thread.

## Facts from phase 3

- Radix category presets, in 1-based step positions: background 1 to 2 (main 1), component 3 to 5 (main 3), border 6 to 8 (main 7), solid 9 to 10 (main 9), text 11 to 12 (main 11, the colored text step).
- A base declares the background that its scales were made for (Radix: #ffffff and #111111). For another background, the ladder lightness goes through a piecewise linear map with anchors: the reference background moves to the background, the far end of the ladder stays, and the solid step stays while it is between the background and the far end. The map keeps the order of the steps. While the solid anchor holds, steps past the solid step (the text steps) do not move. Light solid colors (sky, mint, lime, yellow, amber) sit off the ladder and lose the solid anchor when the background passes them; then the text steps move a little. Two earlier weights (by position, then by lightness squared) put steps in the wrong order; a test now checks the order on seven backgrounds, including step 9 and 10 where the official scale is ordered.
- Between a step without chroma and a colored step, chroma and hue are interpolated on the chroma plane, so the step without chroma adds no hue.
- Solid colors and backgrounds must be opaque.
- Not checked: a background on the wrong side of the ladder, for example a dark background in light mode. The steps then lose their order.
- Colors are mapped into the gamut with the CSS method. The alpha color is the smallest alpha over the background, in the encoded RGB of the gamut, rounded up to the output precision.
- `radix-12` from step 9 gives each Radix scale back: mean 0.056 light, 0.048 dark, worst 0.60. The check passes.

## Facts from phase 2

- The fit stores each reference scale relative to its solid step: a lightness ladder, a chroma curve (ratio to the solid chroma), and a hue drift. A new scale takes the inverse-distance weighted mean of the reference scales, with the distance measured in solid hue (unit 25 degrees) and solid lightness (unit 0.07), power 3. The steps that follow the solid step (Radix step 10) keep their lightness offset. The hue drift is a circular mean. Gray scales keep the hue of the solid step.
- Measured and rejected: ignoring the hue distance for achromatic scales (gray scores rise from 0.43 to 2.2, because the pure gray scale takes all the weight).
- The weights make the fit exact at the reference scales: in-sample, each color scale comes back with a difference of 0. Gray scales come back within 0.6, because they have no hue drift.
- Leave-one-out, mean CIEDE2000: fit light 1.472, dark 1.476. Radix generator light 2.116, dark 2.245. The check passes.
- Color spaces, leave-one-out light and dark: OKLCH 1.472 and 1.476, CIE LCh 1.466 and 1.518, CAM16 JMh 1.663 and 1.603, JzCzHz 1.574 and 1.560. OKLCH and CIE LCh are equal within the tuning bias (sums 2.948 and 2.984). OKLCH is the default because it has the best sum and is native to CSS. The weights were tuned in OKLCH; the other spaces were not tuned.
- The fit is weaker than the Radix generator on these scales. Light: orange, yellow, amber, grass, tomato, green, mauve, sage. Dark: sand, sage, mauve. The largest losses are yellow and amber in light mode (0.5 and 0.3). Orange is the weakest scale in light mode (5.7), sky in dark mode (5.9). Orange: its steps 2 to 5 drift by up to 34 degrees, and no neighbor hue does this.
- The three weight values were selected on the same leave-one-out score, so the score is not a fully independent test. Nearby values (hue unit 15 to 40, lightness unit 0.04 to 0.12, power 2 to 4) all beat the Radix generator, the worst by about 0.5. The Tailwind base, which was not used for tuning, scores 1.806.
- The Tailwind v4.3 palette (26 scales, 11 steps, light only) fits through the same interface. In-sample within 0.6, leave-one-out 1.806. It is not shipped.
- **Threshold for "done" (in-sample reconstruction):** generated from its own solid step with the full base, the mean CIEDE2000 of each scale, after P3 gamut mapping, is 1.0 or less. This is not a guarantee for unseen hues.
- **Leave-one-out guard:** the fit scores 1.50 or less in light and dark. A test keeps it.

## Facts from phase 1

- The original Radix generator source (radix-ui/website) has the MIT license. The benchmark uses a port of it, checked against the original output.
- Leave-one-out baseline of the Radix generator, mean CIEDE2000 over 29 scales after P3 gamut mapping: light 2.116, dark 2.245.
- The gray scales are measured: the generator scores 0.14 to 0.68 on them. The weak scales are the light solid colors (sky, mint, lime, yellow, amber), orange and brown, 2.6 to 7.8.
- Competitors (Harmonizer, Leonardo, Tailwind Ink) are not in the benchmark. They were optional.

## Facts from the design session

- The current port matches the original Radix generator in light mode (0 of 276 steps differ) and differs in dark mode (182 of 276 steps). The cause is not known.
- The original Radix generator does not reproduce the official scales (5 to 12 of 12 steps differ for each scale). The official scales are hand-tuned.
- In the Radix light scales, the lightness spread across hues is 0.001 to 0.022 for ten of the 12 steps, and 0.115 for steps 9 and 10. Tailwind 3.4 has 0.007 to 0.058. Tailwind v4 was not measured.
- The Radix hue drift along a scale is up to 34° (orange). The Radix generator removes it.
- Nearest existing tools: Harmonizer (Evil Martians), Adobe Leonardo, Material Color Utilities. None was found that joins role pairs, a fitted reference base, palette rules and exports.
