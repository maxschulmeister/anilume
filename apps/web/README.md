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

- **Editor.** Palettes (a color, or a rule for hue, chroma and lightness), presets, categories on the ladder (add, rename, remove), contrast limits, page backgrounds, distance options and strict mode.
- **Preview.** An example interface in light and dark mode at the same time.
- **Scales.** Each step of each palette, with its contrast against the page background (WCAG 2 and APCA).
- **Warnings.** Each diagnostic of the engine, with a button that applies its fix.
- **Export.** CSS variables, Tailwind CSS v4, shadcn/ui and the JSON config. You can copy or download each. In the shadcn/ui export, you select the palette of each role: primary, neutral, destructive and the 5 chart colors. The preview shows the same roles.
- **App mode.** The app itself has a light and a dark mode. The menu in the header has System, Light and Dark. The previews show light and dark mode of your palettes in each app mode.

## How it works

| Part | File | Function |
|---|---|---|
| Link | `src/lib/url.ts` | The config is in the `c` parameter of the link: compressed JSON in base64url, with the version prefix `v1.`. The default config has no parameter. A bad link shows a message, and the app shows the last valid config (from local storage) or the default config. The chosen shadcn/ui roles are in the `r` parameter, for example `primary.brand_charts.a.b.c.d.e`. A part of `r` that is not valid is ignored. |
| Undo | `src/lib/history.ts`, `src/hooks/use-config.ts` | Each edit is an undo step. Fast edits of one control (a drag, a typed number) are one step. The history keeps the config and the chosen roles together, so an undo of a palette rename or of Reset gives both back. |
| Edits | `src/lib/edits.ts` | Each edit is a function from a config to a new config. An edit removes a key when its value is the default. |
| Engine | `src/lib/engine-protocol.ts`, `src/lib/engine.worker.ts` | The engine runs in a Web Worker. While the worker is busy, only the newest config waits. The last good result stays on the screen. |
| Roles | `src/lib/roles.ts` | `selectRoles` gives the palette of each shadcn/ui role: the chosen palette, else the default of `toShadcn`. A choice that names a palette that is not there uses the default. The export and the preview use this selection. The preview does not fail when a palette or a category is missing. |
| App mode | `src/lib/appearance.ts`, `src/hooks/use-appearance.ts`, `index.html` | The mode is in local storage (`color:appearance`); the system mode has no entry. Dark mode is the class `dark` on the `html` element. A script in `index.html` sets it before the first paint, with the same rule (a test compares them). The dark variant in `src/styles/app.css` leaves out a light preview in a dark page. |
| App theme | `src/theme/app-config.ts` | The app is a user of the engine. `bun run --filter @color/web theme` writes `src/styles/theme.generated.css` from the app config with `toShadcn` and `toTailwind`. A test fails when the file is not up to date. |

## Components

The interface uses shadcn/ui (Radix base, style `radix-nova`) and Tailwind CSS v4. Add a component with the shadcn CLI from `apps/web`:

```sh
bunx shadcn@latest add <component>
```

## Rules for changes

- Do not put colors into the stylesheets by hand. Change `src/theme/app-config.ts` and make the theme again. The favicon (`public/favicon.svg`) has four steps of the brand palette as fixed colors; change them when the brand color changes.
- Use the theme variables for each color in the app, so that it has a value in light and in dark mode. A fixed color such as `outline-black/10` needs a `dark:` value.
- Keep the logic in `src/lib` free of React, and add a test in `test/` for each change.
- Write interface text in Simplified Technical English: short sentences, one meaning for each word, sentence case.
