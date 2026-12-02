# Anilume

Anilume makes color palettes for interfaces from a short config. Each palette gets 12 steps for light mode and 12 for dark mode, from background to text, with contrast checks. The output is CSS, Tailwind or shadcn/ui code.

Live: [anilume.maxschulmeister.dev](https://anilume.maxschulmeister.dev)

```json
{
  "palettes": {
    "brand": { "color": "#3d63dd" },
    "neutral": { "hue": { "rule": "relate", "palette": "brand" }, "chroma": { "rule": "fix", "value": 0.012 } },
    "negative": { "hue": { "rule": "spread", "range": [15, 35] } }
  }
}
```

## Ways to use it

| Way | For | Start |
|---|---|---|
| Web app | People: edit the palettes and see them in an example interface | Open the live site, or run `bun run dev` |
| Agent API | Coding agents: make a theme from a description | Tell the agent: "Use the color tool at https://anilume.maxschulmeister.dev". It reads `/llms.txt`. |
| CLI | Scripts: a config file in, code out | `bun run color theme.json --format css` |
| Library | TypeScript code | `definePalette(config)` from `@color/engine` |

The API needs no browser and no login:

```sh
curl -G --data-urlencode config@theme.json https://anilume.maxschulmeister.dev/api/theme              # steps, problems, a link
curl -G --data-urlencode config@theme.json --data-urlencode format=css https://anilume.maxschulmeister.dev/api/theme
```

## How the colors are made

- Each palette has three properties: hue, chroma and lightness of its solid step. A property is fixed, related to another palette, or spread away from the other palettes.
- The steps follow the Radix Colors scales. With the Radix inputs, the engine is within a mean CIEDE2000 of 1.47 of the official scales (`bun run bench`).
- Text steps must reach WCAG 4.5 against the page. The engine reports each failed limit, and each report has a fix.

## Run it

Needs Bun 1.4.4 or later and Node 22.18 or later.

```sh
bun install
bun run dev          # the app at http://localhost:5173, with the guide and the API
bun run build
bun run start        # the production server at http://localhost:3000
bun run test
bun run typecheck
bun run bench
```

## Repository

| Path | Contents |
|---|---|
| `packages/engine` | The engine: config in, palettes, diagnostics and exports out. See its [README](packages/engine/README.md). |
| `packages/base-radix` | The Radix reference scales |
| `packages/benchmark` | The fit against Radix Colors |
| `packages/cli` | The `color` command |
| `apps/web` | The web app, the agent guide and the API server. See its [README](apps/web/README.md), also for the deploy with Dokploy. |
| `examples` | Themes for two example projects |
