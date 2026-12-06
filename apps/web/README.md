# @color/web

The web app of Anilume. You edit a config, and you see the colors in an example interface, in light and dark mode.

## Commands

Run these commands from the repository root.

```sh
bun install
bun run dev                          # start the app
bun run build                        # make the production build in apps/web/dist
bun run start                        # start the production server (port 3000, or PORT)
bun run --filter @color/web theme    # make the theme of the app again
bun run test                         # run all tests
bun run typecheck
```

## Use the app with an agent

Start the app (`bun run dev`), then tell your agent: "Use http://localhost:5173 to make a palette: <your words>." The agent reads the guide at `/llms.txt`, checks its config with the local API (`/api/theme`, `/api/schema`), and gets the colors and the code (CSS, Tailwind, shadcn/ui or JSON) from it: you do not have to open a page. It also gives you a link that opens the app with the config, if you want to see or change it. The production server (`bun run build`, then `bun run start`) has the same guide and API. `vite preview` has only the page. The API only calculates: it does not write files and does not change an open app. A link can also hold a plain JSON config: `/?config=<URL-encoded JSON>`.

## Deploy with Dokploy

The production server (`src/server/server.ts`, Hono on Node) serves the page, the guide (`/llms.txt`) and the API. Railpack builds it from the root `package.json`: `bun run build`, then `bun run start`. You do not set a command or a variable.

1. In Dokploy: Create Service → Application. Provider: GitHub ([connect GitHub first](https://docs.dokploy.com/docs/core/github); or Git with the URL, for a public repository), this repository, branch `main`.
2. Build Type: Railpack. Do not use Nixpacks (the default of Dokploy): its Bun 1.3.0 does not install `picomatch`, so the build fails. An application from phase 17 (Dockerfile): change its Build Type to Railpack, remove the variable `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS`, and deploy again.
3. Domains: your domain (a DNS A record to the server), Path `/`, Container Port `3000`, HTTPS on, Certificate Provider: Let's Encrypt.
4. Deploy. Open `https://<your domain>/llms.txt`: its API addresses must start with `https://`. Then tell an agent: "Use the color tool at https://<your domain>".

The API is public. The engine runs in a thread with a time limit and a queue, so one request cannot stop the server, but each visitor can use it. To limit it, use Basic Auth of Dokploy (Advanced → Security); an agent then needs the user and password (for example `curl -u user:password`). The server uses about 100 to 170 MB, and up to about 400 MB during a long calculation: a memory limit must be 512 MB or more.

## What the app does

One screen. Every row is a color with constraints.

- **App bar.** The page background of light and dark mode (a step of your palettes or a hex value), Light and Dark (the mode of the app, the table and the preview), Color-blind safe (status colors without red and green, and the check of similar colors includes color blindness), Simulate (the whole page as with protanopia, deuteranopia, tritanopia, achromatopsia or contrast loss; a view only, not in the link or the undo steps), undo, redo, Copy link, Preview and Export.
- **Table.** A column for each category, from light to dark. The width of a column is its range on the 12-step ladder. The header has the shared number of steps of each category (hover or Tab to it for − and +) and its name (click for the name, the range, the main step, the contrast target and Remove). A row has the name, a summary of the constraints, the color and the steps. Text steps show their contrast with the page. The steps of a category with a target "on light text" or "on dark text" show the contrast of that text on them, in that text color.
- **Color in work.** A click on a row shows its constraints: the steps of each category (the shared number or its own), the hue (a value, a range to include, ranges to exclude, or another color to follow), saturation, lightness and the number of colors. Duplicate and Remove are there too; × closes it, and so does Escape. The focus goes to its name.
- **Hue strip.** A range slider: drag the thumb of a value, the handles of a range or the inside of a range; arrow keys change a value or an end by 1° (Shift: 10°). × above an excluded range removes it. The Hue field also takes hue names ("red", "not red, blue").
- **Problems.** A problem shows under its row, with its fixes: Adjust step, Adjust color, Accept (a lower target or a smaller difference).
- **Right panel.** The preview in your theme, in shadcn/ui cards. Click a token tile to choose the palette of its shadcn/ui role. The sample controls show their hover and focus colors. Export shows the code in the same place: CSS, Tailwind, shadcn/ui and JSON, to copy or to download. Drag the left edge to change the width. The panel always leaves 640 px for the table.
- **Narrow windows** (from 320 px). Below 1000 px the table or the panel fills the window: Preview and Export switch, and a press on the pressed button goes back to the table. Below 1360 px Copy link and Preview show only their icon, and the app bar wraps to more rows. Below 640 px of table width, a row has two lines (the name and the color, then the steps), and the color in work puts each control on a line of its own. Touch shows the controls that need a hover, and text fields use 16 px text.

## How it works

| Part | File | Function |
|---|---|---|
| Link | `src/lib/url.ts` | The config is in the `c` parameter of the link: compressed JSON in base64url, with the version prefix `v1.`. The default config has no parameter. The app also reads a plain JSON config from the `config` parameter and then writes `c`. A bad link shows a message, and the app shows the last valid config (from local storage) or the default config. The chosen shadcn/ui roles are in the `r` parameter, for example `primary.brand_charts.a.b.c.d.e`. A part of `r` that is not valid is ignored. |
| Undo | `src/lib/history.ts`, `src/hooks/use-config.ts` | Each edit is an undo step. Fast edits of one control (a drag, a typed number) are one step. The history keeps the config and the chosen roles together, so an undo of a palette rename or of Reset gives both back. |
| Edits | `src/lib/edits.ts` | Each edit is a function from a config to a new config. An edit removes a key when its value is the default. |
| Table | `src/lib/table.ts`, `src/lib/constraints.ts` | The columns, the rows and the problems from the config and the engine result. The constraints of a color as text, and the text of a field as a rule. |
| Hue strip | `src/lib/hue.ts`, `src/components/table/hue-strip.tsx` | Position and degrees, the wrap at 360, a move and a change of one end of a range (5° or more). During a drag the strip shows its own value; the config follows in a React transition, and one drag is one undo step. |
| Contrast target | `src/lib/contrast-target.ts`, `src/components/table/contrast-slider.tsx` | The levels of each model, the value and the position on the track, the snap at a level, the change of the model and the keys. The Min field accepts any value of 0 or more. The drag works as on the hue strip. |
| Layout | `src/lib/layout.ts`, `src/styles/screen.css` | The table needs 640 px and the panel 360 px, so the panel is next to the table from 1000 px. `panelWidth` limits the width that the user wants; `nextPanel` is the result of a press on Preview or Export. The rest is CSS: media queries for the window, and a container query on the editor for the table. |
| Agents | `src/lib/guide.ts`, `src/lib/api.ts`, `src/lib/engine-thread.ts`, `src/server/`, `vite.config.ts` | The guide at `/llms.txt` gets the default config, the presets, the categories and the address from the code for each request. `respond` answers `/api/theme` (GET with `?config=`, POST with the config as the body) with the link, the steps of each palette as hex with the contrast labels of the table, and the problems of the app with the config after each fix; or with the code (`format=css`, `tailwind`, `shadcn`, `json`, from `exportCode`, as Export); and `/api/schema`. A count above 12, more than 24 palettes, more than 6 steps or 4 contrast limits in a category, or more than 12 categories give 400 before the engine runs. An unknown palette in `roles` gives 400. `src/server/app.ts` (Hono) connects it to the production server and, with a Vite plugin, to the dev server; it also serves the build: the files in `/assets/` have a one-year cache; the other paths get `index.html`, which the browser checks at each load. The dev server loads `api.ts` with Vite at each request, so an edit of an app file gives HMR and the API uses the newest code. The engine runs in one Node worker thread, one config at a time: a run longer than 10 s stops the thread and gives 400, more than 4 requests in the queue give 503, and the server stays free. |
| Embed | `src/lib/embed.ts`, `src/hooks/use-embed.ts` | Only in an iframe. After each result of the engine for the newest config (and after a change of the roles or the mode), the app posts `{ type: "anilume:theme", version: 1, link, config, css, palettes, problems }` to the parent page (target origin `*`). `css` is the CSS of `/api/theme?format=css`; `palettes` (name, light, dark, categories) and `problems` (palette, message, step) are those of `/api/theme`, without the contrast labels and the fixes. The problems are for the mode of the app. The parent can send `{ type: "anilume:request" }` to get the newest theme again, and `{ type: "anilume:set-config", config }` to load a config: it is one undo step. The app reads the config as JSON (a value that JSON does not keep is not valid) with the length limit of `?config=` and the limits of the API, then runs the engine for it in a worker of its own; it loads the config only when the engine can use it. Only the newest config counts. A config that is not valid, and a message that is not from the parent, are ignored. |
| Engine | `src/lib/engine-protocol.ts`, `src/lib/engine.worker.ts` | The engine runs in a Web Worker. While the worker is busy, only the newest config waits. The last good result stays on the screen. |
| Roles | `src/lib/roles.ts` | `selectRoles` gives the palette of each shadcn/ui role: the chosen palette, else the default of `toShadcn`. A choice that names a palette that is not there uses the default. The export and the preview use this selection. The preview does not fail when a palette or a category is missing. |
| App mode | `src/lib/appearance.ts`, `src/hooks/use-appearance.ts`, `index.html` | The mode is in local storage (`color:appearance`); the system mode has no entry. Dark mode is the class `dark` on the `html` element. A script in `index.html` sets it before the first paint, with the same rule (a test compares them). The dark variant in `src/styles/app.css` leaves out a light preview in a dark page. |
| App theme | `src/theme/app-config.ts` | The app is a user of the engine. `bun run --filter @color/web theme` writes `src/styles/theme.generated.css` from the app config with `toShadcn` and `toTailwind`. A test fails when the file is not up to date. |

## Components

The screen uses headless primitives (popover, dropdown menu, tooltip) with the styles of `src/styles/screen.css`. The preview uses `src/styles/preview.css` with the shadcn/ui variables of your theme. The chrome is neutral: it uses only the neutral steps of the app theme. A control has a hover state and the hand cursor; a text field has the I-beam; a disabled control is dim and has the arrow. Text uses `--fg` or `--fg2` (4.5:1 or more); `--fg3` is for icons and placeholders.

## Rules for changes

- Do not put colors into the stylesheets by hand. Change `src/theme/app-config.ts` and make the theme again. The favicon (`public/favicon.svg`) has four steps of the brand palette as fixed colors; change them when the brand color changes.
- Use the theme variables for each color in the app, so that it has a value in light and in dark mode. A fixed color such as `outline-black/10` needs a `dark:` value.
- Keep the logic in `src/lib` free of React, and add a test in `test/` for each change.
- Write interface text in Simplified Technical English: short sentences, one meaning for each word, sentence case.
