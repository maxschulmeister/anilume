# Anilume

Anilume makes color palettes for interfaces. Each palette is a scale of steps for backgrounds, borders, fills and text, in light and dark mode. You get it as CSS, Tailwind or shadcn/ui variables.

[anilume.maxschulmeister.dev](https://anilume.maxschulmeister.dev)

```json
{
  "palettes": {
    "brand": { "color": "#3d63dd" },
    "neutral": { "hue": { "rule": "relate", "palette": "brand" }, "chroma": { "rule": "fix", "value": 0.012 } },
    "negative": { "hue": { "rule": "spread", "range": [15, 35] } }
  }
}
```

## Use it

| | |
|---|---|
| Browser | Open [anilume.maxschulmeister.dev](https://anilume.maxschulmeister.dev), or run your own with `bun run build && bun run start`. |
| Agent | Tell your agent: "Use the color tool at https://anilume.maxschulmeister.dev". |
| CLI | `bun run color theme.json --format css` |
| Library | `definePalette(config)` from `@color/engine`. It is part of this repo, not on npm. |

You can also call the API yourself:

```sh
curl -G --data-urlencode config@theme.json https://anilume.maxschulmeister.dev/api/theme
curl -G --data-urlencode config@theme.json --data-urlencode format=css https://anilume.maxschulmeister.dev/api/theme
```

## How it works

- A palette has a hue, a chroma and a lightness. You can set each one, tie it to another palette, or let Anilume spread it away from the other palettes. If you leave one out, Anilume picks a value that suits the hue.
- A palette has 12 steps by default. You can define your own steps.
- By default, text has a WCAG contrast of at least 4.5 against the page. You can set your own limits. Anilume moves the steps to meet them, but it keeps your input color unless you let it change. If a limit cannot be met, Anilume tells you and suggests a fix.

## Run it locally

You need Bun 1.4.4 or later and Node 22.18 or later.

```sh
bun install
bun run dev          # development server at http://localhost:5173
bun run build
bun run start        # production server at http://localhost:3000
bun run test
bun run typecheck
```

## Repository

| Path | |
|---|---|
| `packages/engine` | The engine. See its [README](packages/engine/README.md). |
| `packages/cli` | The `color` command |
| `apps/web` | The app and its server. See its [README](apps/web/README.md), also for deploying with Dokploy. |
