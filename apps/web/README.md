# @color/web

The web app of the color framework. You give a brand color, and you see a full color system as scales and in an example interface. `DESIGN.md` is the design.

## Commands

Run these commands from the repository root.

```sh
bun install
bun run dev                          # start the app
bun run --filter @color/web build    # make the production build in apps/web/dist
bun run --filter @color/web theme    # make the theme of the app again
bun run test                         # run all tests
bun run typecheck
```

## What the app does

The app has one screen. Your colors are on the left, the preview is on the right. On a screen narrower than 1024 px, a switch at the top shows one of the two.

- **Header.** The name, the issues, undo and redo, the light and dark switch, the settings, "Copy link" and "Export". From 1024 px the settings button has the text "Settings". On a narrow screen, undo, redo, "Copy link" (and below 360 px the settings) go into one menu. Undo and redo keys do nothing while a dialog is open.
- **Your colors.** A legend names each group of steps (Backgrounds, Components, Borders, Solid, Text) and below them the step numbers. A name never wraps: when a name is wider than its steps, the names go on two lines. The column keeps the space of its scroll bar, so the strips do not move. Four groups: Colors (with "Add"), Gray (Pure, Tinted, Harmonic), Status (Classic, Color-blind safe) and Charts (a count from 0 to 12). The Gray and Status controls change the colors of their group, with the names that they have; each option has a tooltip. A row has the name, the color control (a hex value, "Auto" or "Follows brand", with a tooltip that tells how the app selects the color; a click opens a color picker) and a strip with one swatch for each step. A row stays in its group while its color picker is open. A color with a count shows the main step of each member. A color without steps shows an empty strip.
- **A swatch.** A strip is one stop for the Tab key; the arrow keys, Home and End move between its swatches. Pointer or focus shows the step number and the hex value. A click, Enter or Space opens a panel: the hex and OKLCH values with copy buttons (a copy that fails says so), the contrast against the background ("WCAG 4.52:1 · APCA 75"), each problem with its fix and each note, and "Edit this step" (a step set by hand, with "Reset step"). Similar colors are issues of the main swatch of each color.
- **Details of a color.** Name, and "Advanced": hue, chroma and lightness (Exact, Follow or Auto; for an exact color they wait while the engine calculates), "Adjust for contrast" with one line of help, the steps set by hand, and "Use the shared steps". Then "Remove color".
- **Issues.** The header shows "No issues" or the number of items in the list (low contrast, step order, colors too similar). Colors too similar is one item: it lists each pair and has one button for each different fix. The notes ("Adjusted for contrast") are in a closed part; a note says what the app changed and why, and has no button.
- **Settings.** The background for light and dark, the text contrast (AA or AAA), the check for color blindness, "Customize steps" (the steps editor: the groups of steps on the scale, contrast targets, minimum difference, fail on low contrast) and "Start over".
- **Export.** CSS, Tailwind, shadcn/ui and JSON, to copy or download. The shadcn/ui format has a closed part "Roles": the color of primary, neutral, destructive and the 5 chart colors. The preview uses the same roles.
- **Light and dark.** One switch sets the strips, the preview and the app. The first value comes from the system; a choice is kept.

## How it works

| Part | File | Function |
|---|---|---|
| Link | `src/lib/url.ts`, `src/main.tsx` | The config is in the `c` parameter of the link: compressed JSON in base64url, with the version prefix `v1.`. The default config has no parameter. A bad link shows a message, and the app shows the last valid config (from local storage) or the default config. The chosen shadcn/ui roles are in the `r` parameter, for example `primary.brand_charts.a.b.c.d.e`. A part of `r` that is not valid is ignored. An old link with the `tab` parameter opens; the app removes the parameter. |
| Undo | `src/lib/history.ts`, `src/hooks/use-config.ts` | Each edit is an undo step. Fast edits of one control (a drag, a typed number) are one step. The history keeps the config and the chosen roles together, so an undo of a rename or of "Start over" gives both back. |
| Edits | `src/lib/edits.ts` | Each edit is a function from a config to a new config. An edit removes a key when its value is the default. The chart count (`chartCount`, `setChartCount`; a count above 12 becomes 12) and the text contrast (`textContrast`, `setTextContrast`) are edits too. The group controls take the names of the rows of their group: `applyNeutral` and `neutralChoice` for the grays, `applySemantics` and `semanticsChoice` for the status colors, by role. |
| Groups | `src/lib/groups.ts`, `src/lib/status.ts` | `groupColors` sorts the palettes into Colors, Gray, Status and Charts, from the config and the result. A palette with a count is a chart color. A palette with a name of a status role (`status.ts` has the names of each role) is a status color. A palette without an exact value that the engine makes gray is a gray. The others are colors, with "brand" first. A pinned row stays in its group. |
| Words | `src/lib/labels.ts`, `src/lib/issues.ts` | The words of a designer for the parts of the config: Exact, Follow and Auto for a rule, the source of a color and its hint, the names of the groups of steps, the shared steps and the legend. The diagnostics as problems and notes, with a title, a message and a fix label; `issueItems` makes one item for all similar colors. |
| Engine | `src/lib/engine-protocol.ts`, `src/lib/engine.worker.ts` | The engine runs in a Web Worker. While the worker is busy, only the newest config waits. The last good result stays on the screen. |
| Roles | `src/lib/roles.ts` | `selectRoles` gives the palette of each shadcn/ui role: the chosen palette, else the default of `toShadcn`. A choice that names a palette that is not there uses the default. The export and the preview use this selection. The preview does not fail when a palette or a category is missing. |
| Mode | `src/lib/appearance.ts`, `src/hooks/use-appearance.ts`, `index.html` | The switch keeps `light` or `dark` in local storage (`color:appearance`). Without an entry, the mode follows the system. Dark mode is the class `dark` on the `html` element. A script in `index.html` sets it before the first paint, with the same rule (a test compares them). The strips and the preview use the same mode. |
| App theme | `src/theme/app-config.ts` | The app is a user of the engine. `bun run --filter @color/web theme` writes `src/styles/theme.generated.css` from the app config with `toShadcn` and `toTailwind`. A test fails when the file is not up to date. |

## Components

The interface uses shadcn/ui (Radix base, style `radix-nova`) and Tailwind CSS v4. Add a component with the shadcn CLI from `apps/web`:

```sh
bunx shadcn@latest add <component>
```

The color picker is `react-colorful` (a color area and a hue slider, with keyboard support).

## Rules for changes

- Do not put colors into the stylesheets by hand. Change `src/theme/app-config.ts` and make the theme again. The favicon (`public/favicon.svg`) has four steps of the brand palette as fixed colors; change them when the brand color changes.
- Use the theme variables for each color in the app, so that it has a value in light and in dark mode. A fixed color such as `outline-black/10` needs a `dark:` value.
- Keep the logic in `src/lib` free of React, and add a test in `test/` for each change.
- Write interface text in the words of a designer (see the vocabulary in `DESIGN.md`): short labels in sentence case, and no description paragraphs on the main screen. Write docs and code comments in Simplified Technical English.
