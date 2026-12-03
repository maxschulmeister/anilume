import { categorical, neutral, radix12, radixCategories, semantics, textColors } from "@color/engine";
import { hueNames, hueRange } from "./constraints.ts";
import { defaultBackgrounds, defaultConfig, LADDER_STEPS, MAX_COLORS, MAX_LIMITS, MAX_PALETTES, MAX_STEPS } from "./defaults.ts";
import { TIME_LIMIT_MS } from "./engine-thread.ts";
import { CHART_COUNT } from "./roles.ts";
import { MAX_JSON_LENGTH } from "./url.ts";

// The guide for agents at /llms.txt. The values that come from the code (the default config, the presets,
// the categories, the hue names, the limits) are put in when the request comes, so the guide does not drift.
// A test runs each example config through the API.

const json = (value: unknown) => JSON.stringify(value);
const ranges = (set: Record<string, { hue?: unknown }>) =>
  Object.entries(set)
    .map(([name, palette]) => `${name} ${json((palette.hue as { range: unknown }).range)}`)
    .join(", ");

const pure = neutral.pure();
const tinted = neutral.tinted("brand");
const charts = categorical(5);
/** How much wider than the range of a hue name an excluded range is, on each side. */
const WIDER = 10;
const green = hueRange("green")!;

/** Complete example configs. Each one gives no problems. */
export const examples: readonly { readonly words: string; readonly config: unknown }[] = [
  {
    words: "Orange brand #ea580c, a pure gray, status colors, 6 chart colors without red.",
    config: {
      palettes: {
        brand: { color: "#ea580c" },
        neutral: pure,
        ...semantics.classic(),
        chart: { ...categorical(6), hue: { rule: "spread", exclude: [[355, 50]] } },
      },
    },
  },
  {
    words: "Green brand #16a34a, a gray with a brand tint, color-blind safe status colors, dark page #0d1117.",
    config: {
      palettes: { brand: { color: "#16a34a" }, neutral: tinted, ...semantics.withoutRedGreen() },
      distance: { deficiencies: true },
      contexts: { dark: "#0d1117" },
    },
  },
  {
    words: "Purple brand #7c3aed, a gray, text with AAA contrast (7:1), 4 border steps.",
    config: {
      palettes: { brand: { color: "#7c3aed" }, gray: tinted },
      shape: { ...radix12, border: 4 },
      categories: { ...radixCategories, text: { ...radixCategories.text!, limits: [{ against: "page", min: 7 }] } },
    },
  },
];

/** The guide as Markdown text. `base` is the address of the app, for example `http://localhost:5173`. */
export function guide(base: string): string {
  const hues = hueNames.map(([name]) => `${name} ${json(hueRange(name))}`).join(", ");
  return `# Anilume

> Anilume makes a color theme from a short JSON config. Each palette gets steps from the page color to the text color, in light and dark mode, with contrast checks. This server has an API for agents. Use it to make a theme from the words of the user. The API gives the colors and the code: you do not need a browser, and the user does not need to open a page.

## Steps

1. Write a config from the words of the user. See "From words to a config" and "Examples".
2. Check the config with the API: \`GET ${base}/api/theme?config=<URL-encoded JSON>\`.
3. Read \`problems\`. Change the config, or apply a fix (see "Problems"). Check again. Stop when \`problems\` is empty, or when the user accepts the problems that stay.
4. Get the code: add \`&format=css\`, \`tailwind\`, \`shadcn\` or \`json\` to the same request (see "Code"). Use it in the task of the user, for example write it into a file of the project. The colors as hex are in \`palettes\` of the answer.
5. Tell the user the main colors: the first step of the \`solid\` category of each palette.
6. Also give the user the \`link\` of the answer. The user does not have to open it: it is for the user who wants to see the theme or change it in the app.

## API

- \`GET ${base}/api/theme?config=<URL-encoded JSON>\`. Encode the JSON with \`encodeURIComponent\`, or use \`curl -G --data-urlencode config@theme.json ${base}/api/theme\`. A \`#\` that is not encoded cuts the config.
- \`POST ${base}/api/theme\` with the config as the body. Use it for a long config: a GET link must be shorter than about 16000 characters.
- Optional query parameters for both:
  - \`format\`: \`css\`, \`tailwind\`, \`shadcn\` or \`json\`. The answer is the code as text.
  - \`roles\`: the palettes of the shadcn/ui roles, for example \`primary.brand_neutral.gray_destructive.negative_charts.a.b.c.d.e\`. Give only the roles to change.
  - \`mode\`: \`light\` (default) or \`dark\`. The checks always cover both modes. \`mode\` only sets which mode the texts name: a problem of the other mode names its mode. The link is the same for each mode.
- \`GET ${base}/api/schema\`: the JSON Schema of the config, with each field.
- A script in a browser on another site can also call the API: each answer has \`Access-Control-Allow-Origin: *\`. The API has no login and no cookies.
- A config has ${MAX_JSON_LENGTH} characters or fewer, ${MAX_PALETTES} palettes or fewer (a count of n makes n palettes), ${MAX_STEPS} steps or fewer in a category, ${LADDER_STEPS} categories or fewer, and ${MAX_LIMITS} contrast limits or fewer in a category. A config that takes more than ${TIME_LIMIT_MS / 1000} s to calculate gives 400. The server calculates one config at a time: when too many configs wait, the answer is 503. Then send the request again after some seconds.

The answer (200):

\`\`\`
{ "ok": true,
  "link": "${base}/?c=v1....",
  "palettes": [{ "name": "brand", "source": "brand", "solid": { "l": 0.543, "c": 0.191, "h": 266.8 },
    "categories": { "background": [1, 2], ..., "solid": [9, 10], "text": [11, 12] },
    "light": ["<hex of step 1>", ...], "dark": [...],
    "contrast": { "light": { "11": "6.0", "12": "13.2" }, "dark": { "11": "9.1", "12": "14.5" } } }, ...],
  "problems": [{ "palette": "brand", "message": "Step 11: 3.2:1, needs 4.5:1", "step": 11, "fixes": [{ "label": "Adjust step", "config": { ... } }] }],
  "roles": { "primary": "brand", "neutral": "neutral", "destructive": "negative", "charts": [...] } }
\`\`\`

- \`palettes\`: \`source\` is the palette in the config. A palette with \`count\` gives \`name-1\` to \`name-n\`. \`categories\` gives the step numbers of each category. \`light\` and \`dark\` are the sRGB hex colors of the steps in each mode: step n is item n − 1. With the default shape, step 9 is the solid color and steps 11–12 are text. With another shape the numbers change: use \`categories\`.
- \`solid\`: the OKLCH values of the solid step in light mode (\`l\` 0–1, \`c\` chroma, \`h\` hue in degrees).
- \`contrast\`: the contrast of each step whose category has a limit against the page, light text or dark text, as the app shows it. A step has the value of the first such limit. \`4.6\` is WCAG 4.6:1, \`Lc 76\` is APCA. Do not calculate it again. The default checks measure only the steps against the page: text on a solid step is not checked. To check it, add a limit against light text or dark text to \`solid\` (see Categories). Then the shadcn/ui code puts that text color on \`primary\`. Without such a limit, it chooses the foreground of \`primary\` with the most contrast.
- \`roles\`: the palettes that the shadcn/ui code uses. The ${CHART_COUNT} chart roles take the palettes of a count first. With fewer than ${CHART_COUNT} of them, other color palettes (for example \`warning\`) fill the other chart roles. To choose other palettes, give \`roles\`.
- An error gives 400: \`{ "ok": false, "message": "..." }\`. The message tells the problem. Change the config.

## Config

\`palettes\` is necessary. \`contexts\`, \`shape\`, \`categories\` and \`distance\` are optional. Colors are OKLCH: hue in degrees (0–360), chroma 0 to 0.5 (gray below 0.04, vivid about 0.15–0.25), lightness 0 to 1.

The default config of the app:

\`\`\`json
${json(defaultConfig)}
\`\`\`

### A palette

A name starts with a letter and has only letters, digits and hyphens. It becomes a CSS name: \`--brand-9\`.

- \`"color": "#0f766e"\`: the solid step is this color (hue, chroma and lightness). Use it for each color that the user gives. A palette has \`color\` or rules, not both. To change one value of a given color ("a little more blue"), replace \`color\` with three fix rules from \`solid\` of the answer, and change the one value.
- \`"hue"\`, \`"chroma"\`, \`"lightness"\`: a rule for each one. Without a rule, the engine uses the natural chroma and lightness of the hue.
  - \`{ "rule": "fix", "value": 145 }\`: this value.
  - \`{ "rule": "relate", "palette": "brand", "offset": 30, "factor": 1 }\`: the value of another palette × \`factor\` + \`offset\`. A hue takes only \`offset\`.
  - \`{ "rule": "spread", "range": [130, 170], "exclude": [[5, 40], { "palette": "brand", "within": 25 }] }\`: a free value in \`range\` (default: all), as far as possible from the other palettes. Only a hue can have \`exclude\`: ranges \`[from, to]\` or \`{ "palette": "<name>", "within": <degrees> }\` (±\`within\` degrees around another palette) that it does not use. A range can go past 360, for example \`[350, 40]\`.
- \`"count": 5\`: makes \`name-1\` to \`name-5\`, far from each other. It needs a spread rule, and it cannot have \`color\`. The largest count is ${MAX_COLORS}.
- \`"shape"\`: the steps of each category for this palette only, for example \`{ "solid": 1, "text": 1 }\`. It replaces the shared shape: a category that is not in it gets no steps.
- \`"adjust": true\`: the contrast checks can also move the solid step of a given \`color\`.
- \`"overrides": { "light": { "11": "#1a1a1a" } }\`: a color for one step, by step number.

### Categories, shape and page

- The default categories, on a ladder of ${LADDER_STEPS} steps: \`${json(radixCategories)}\`. A \`limit\` is \`{ "against": "page" or a category, "min": 4.5, "model": "wcag" or "apca" }\` (\`model\` default: wcag). The engine moves a step until it passes its limits.
- \`"against": "light text"\` (${textColors["light text"]}) or \`"dark text"\` (${textColors["dark text"]}): the steps are the background of text in that color, in both modes. The solid step of a palette stays: give \`"adjust": true\` to the palettes whose solid step can move. A category cannot have the name \`page\`, \`light text\` or \`dark text\`.
- \`"categories"\` replaces all the default categories. Write all five, and change only what the user asks.
- \`"shape"\`: the number of steps of each category for all palettes. Default: \`${json(radix12)}\`. The steps of a category spread over its range. The app shows 0 to ${MAX_STEPS} steps in each category.
- \`"contexts": ${json(defaultBackgrounds)}\`: the page color of each mode (these are the defaults). Give one or both.
- \`"distance": { "deficiencies": true, "minimum": 10 }\`: \`deficiencies\` also compares colors with color vision deficiencies. Two palettes that are nearer than \`minimum\` (default 10) give a problem. The check compares the palettes of one count with each other, and the palettes without a count with each other. It does not compare a chart color with the brand or another palette without a count.

## From words to a config

- "Brand #0f766e": \`"brand": { "color": "#0f766e" }\`. Each other color that the user gives: a palette with \`color\`.
- "A brand around hue 300": \`"brand": { "hue": { "rule": "fix", "value": 300 } }\`. Add a chroma or lightness rule only when the user gives one.
- "A gray", "neutral": \`"neutral": ${json(tinted)}\` (the brand hue, a small tint). "Pure gray": \`${json(pure)}\`.
- "A warm gray": a small chroma and a warm hue, \`{ "hue": { "rule": "fix", "value": 70 }, "chroma": { "rule": "fix", "value": 0.01 } }\`. "A cool gray": hue 250. "A gray like the brand, but warmer": \`"hue": { "rule": "relate", "palette": "brand", "offset": <degrees toward 70> }\` and a small chroma.
- "Status colors": ${ranges(semantics.classic())}. Each one: \`{ "hue": { "rule": "spread", "range": [...] } }\`.
- "Color-blind safe": status colors without red and green: ${ranges(semantics.withoutRedGreen())}, and \`"distance": { "deficiencies": true }\`. Then the error color (negative) is orange and the success color is blue: tell the user.
- "5 chart colors": \`"chart": ${json(charts)}\`. More than 8: also \`"lightness": ${json(categorical(9).lightness)}\`.
- "Without red", "no green": add the range of the name to \`exclude\` of the hue, about ${WIDER}° wider on each side (the ends of an excluded range can be used). For example "no green": \`"exclude": ${json([[green[0] - WIDER, green[1] + WIDER]])}\`. The hue names (the app uses the same): ${hues}. To avoid another palette (for example "chart colors away from brand and error"), put \`{ "palette": "brand", "within": 25 }\` in \`exclude\`.
- "Dark page #0b0b0f": \`"contexts": { "dark": "#0b0b0f" }\`. "Dark-first": check with \`&mode=dark\`, and tell the user to select Dark in the app. The link does not keep the mode.
- "White text on buttons", "lighter button text": the five categories, with \`"limits": [{ "against": "light text", "min": 4.5 }]\` on \`solid\` (3 for large or bold text), and \`"adjust": true\` on the palettes whose solid step can move. "Dark text on buttons": \`"dark text"\`.
- "Text with APCA 75 on the page": the five categories, with \`"limits": [{ "against": "page", "min": 75, "model": "apca" }]\` on \`text\`. "AAA": \`"min": 7\`.
- "3 steps of background": \`"shape"\` with \`"background": 3\` and the other default numbers.
- "No other colors": only the palettes that the user names. When the user does not say "only", an app theme usually needs a brand, a gray and status colors: add them.

## Problems

Each problem has \`palette\`, \`message\`, \`step\` (when it is about one step) and \`fixes\`. A fix has a \`label\` and a \`config\`: the full config after the fix, the same as the app makes it. To apply a fix, use its \`config\` as the new config and check again. Do not change the config by hand to do a fix. A fix can need one more step.

- "Adjust color" or "Adjust step" changes colors. Use it. On a palette with a \`color\` that the user gave, "Adjust color" moves that color: ask the user first, or tell the user the new color.
- "Accept ..." lowers a contrast target or the minimum distance. Ask the user first, or tell the user which problems stay.
- "Looks like brand.": two palettes are too similar. Change a hue or a range, or use the fix. "Adjust color" can change a \`color\` that the user gave: ask the user first, or change the other palette.

## Link

- Give the user the \`link\` of the answer: \`${base}/?c=v1.<compressed config>\`. Add nothing to it. It has the address that you used for the API. If the user opens the app at another address, use that address in the link.
- Without the API: \`${base}/?config=<URL-encoded JSON>\`. The app checks the config, shows an error notice for a bad one, and then changes the link to the \`?c=\` format.
- \`&r=<roles>\` keeps the shadcn/ui roles, in the format of the \`roles\` parameter.

## Code

- \`format=css\`: CSS variables, \`--brand-1\` to \`--brand-12\` and alpha colors \`--brand-a1\`. Light on \`:root\`, dark on \`.dark\`.
- \`format=tailwind\`: the CSS and Tailwind v4 colors (\`bg-brand-9\`). Put it after \`@import "tailwindcss";\`.
- \`format=shadcn\`: the shadcn/ui color variables. They replace the colors in \`globals.css\`. They need a gray, a negative (destructive) and 5 other color palettes for the charts, for example \`"chart": { "count": 5, "hue": { "rule": "spread" } }\`, or the \`roles\` parameter. Without them, give \`css\` or \`tailwind\`.
- \`format=json\`: the config.

## Examples

${examples.map(({ words, config }) => `"${words}"\n\n\`\`\`json\n${json(config)}\n\`\`\``).join("\n\n")}
`;
}
