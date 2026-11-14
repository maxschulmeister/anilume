# @color/web

The web app of the color framework. You edit a config, and you see the colors in an example interface, in light and dark mode.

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

- **Editor.** Palettes (a color, or a rule for hue, chroma and lightness), presets, categories on the ladder, contrast limits, page backgrounds, distance options and strict mode.
- **Preview.** An example interface in light and dark mode at the same time.
- **Scales.** Each step of each palette, with its contrast against the page background (WCAG 2 and APCA).
- **Warnings.** Each diagnostic of the engine, with a button that applies its fix.
- **Export.** CSS variables, Tailwind CSS v4, shadcn/ui and the JSON config. You can copy or download each.

## How it works

| Part | File | Function |
|---|---|---|
| Link | `src/lib/url.ts` | The config is in the `c` parameter of the link: compressed JSON in base64url, with the version prefix `v1.`. The default config has no parameter. A bad link shows a message, and the app shows the last valid config (from local storage) or the default config. |
| Undo | `src/lib/history.ts` | Each edit is an undo step. Fast edits of one control (a drag, a typed number) are one step. |
| Edits | `src/lib/edits.ts` | Each edit is a function from a config to a new config. An edit removes a key when its value is the default. |
| Engine | `src/lib/engine-protocol.ts`, `src/lib/engine.worker.ts` | The engine runs in a Web Worker. While the worker is busy, only the newest config waits. The last good result stays on the screen. |
| Preview colors | `src/lib/roles.ts` | Selects the palette for each role and makes the shadcn/ui variables for the preview. The mapping is the same as `toShadcn`, but it does not fail when a palette or a category is missing. |
| App theme | `src/theme/app-config.ts` | The app is a user of the engine. `bun run --filter @color/web theme` writes `src/styles/theme.generated.css` from the app config with `toShadcn` and `toTailwind`. A test fails when the file is not up to date. |

## Components

The interface uses shadcn/ui (Radix base, style `radix-nova`) and Tailwind CSS v4. Add a component with the shadcn CLI from `apps/web`:

```sh
bunx shadcn@latest add <component>
```

## Rules for changes

- Do not put colors into the stylesheets by hand. Change `src/theme/app-config.ts` and make the theme again.
- Keep the logic in `src/lib` free of React, and add a test in `test/` for each change.
- Write interface text in Simplified Technical English: short sentences, one meaning for each word, sentence case.
