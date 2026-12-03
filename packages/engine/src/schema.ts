import { fixedTargetList, textColors } from "./shape.ts";

/** The text colors of a limit with their values: "light text" (#ffffff) or "dark text" (#202020). */
const textList = Object.entries(textColors)
  .map(([name, color]) => `"${name}" (${color})`)
  .join(" or ");

/** Palette names become CSS variable names, such as --brand-9. */
export const paletteName = "^[A-Za-z][A-Za-z0-9-]*$";
/** Override keys are step numbers in the shape, from 1. */
export const stepNumber = "^[1-9][0-9]*$";

/** JSON Schema (draft 2020-12) of the config. `parseConfig` walks it to check a config. */
export const configSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "Color config",
  description: "A config goes in, a full set of colors comes out. Colors are OKLCH: hue in degrees, chroma 0 to 0.5, lightness 0 to 1.",
  type: "object",
  required: ["palettes"],
  additionalProperties: false,
  properties: {
    $schema: { type: "string" },
    palettes: {
      description: "The palettes by name. A name starts with a letter and has only letters, digits and hyphens.",
      type: "object",
      minProperties: 1,
      propertyNames: { pattern: paletteName },
      additionalProperties: { $ref: "#/$defs/palette" },
    },
    contexts: {
      description: "The page background for each mode. Default: the backgrounds of the base.",
      type: "object",
      additionalProperties: false,
      properties: { light: { type: "string" }, dark: { type: "string" } },
    },
    shape: { $ref: "#/$defs/shape" },
    categories: {
      description: "Named ranges on the ladder. Default: the Radix categories.",
      type: "object",
      additionalProperties: { $ref: "#/$defs/category" },
    },
    strict: { description: "Turn failed contrast limits into errors.", type: "boolean" },
    distance: {
      description: "How the distance between palettes is measured, for spread rules and warnings.",
      type: "object",
      additionalProperties: false,
      properties: {
        deficiencies: { description: "Also measure with protan, deutan and tritan vision.", type: "boolean" },
        minimum: { description: "Pairs nearer than this CIEDE2000 distance get a warning. Default: 10.", type: "number", minimum: 0 },
      },
    },
  },
  $defs: {
    range: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 },
    exclusion: {
      oneOf: [
        { $ref: "#/$defs/range" },
        {
          description: "A palette to avoid within this many degrees on each side.",
          type: "object",
          required: ["palette", "within"],
          additionalProperties: false,
          properties: {
            palette: { type: "string" },
            within: { type: "number", minimum: 0 },
          },
        },
      ],
    },
    rule: {
      oneOf: [
        {
          description: "A given value: hue in degrees (0 to 360), chroma 0 to 0.5, lightness 0 to 1 (OKLCH).",
          type: "object",
          required: ["rule", "value"],
          additionalProperties: false,
          properties: { rule: { const: "fix" }, value: { type: "number" } },
        },
        {
          description: "Follows the same property of another palette: value * factor + offset. Hue takes only an offset.",
          type: "object",
          required: ["rule", "palette"],
          additionalProperties: false,
          properties: {
            rule: { const: "relate" },
            palette: { type: "string" },
            offset: { type: "number" },
            factor: { type: "number" },
          },
        },
        {
          description: "Free inside a range; placed as far as possible from the palettes that are used together with its palette (the palettes of one count; the single palettes).",
          type: "object",
          required: ["rule"],
          additionalProperties: false,
          properties: {
            rule: { const: "spread" },
            range: { $ref: "#/$defs/range" },
            exclude: {
              description: 'Hue only: ranges ([15, 45], can wrap past 360) or palettes ({ "palette": "brand", "within": 20 }) that the hue does not go into.',
              type: "array",
              items: { $ref: "#/$defs/exclusion" },
            },
          },
        },
      ],
    },
    palette: {
      type: "object",
      additionalProperties: false,
      properties: {
        color: { description: "Shorthand that fixes hue, chroma and lightness to this CSS color.", type: "string" },
        hue: { description: "OKLCH hue of the solid step, in degrees.", $ref: "#/$defs/rule" },
        chroma: { description: "OKLCH chroma of the solid step, 0 to 0.5. Default: the natural chroma of the base at the hue.", $ref: "#/$defs/rule" },
        lightness: { description: "OKLCH lightness of the solid step, 0 to 1. Default: the natural lightness of the base at the hue.", $ref: "#/$defs/rule" },
        count: { description: 'Makes this many palettes, named "name-1" to "name-n".', type: "integer", minimum: 1 },
        shape: { $ref: "#/$defs/shape" },
        adjust: { description: "Let the contrast corrections move the solid step.", type: "boolean" },
        overrides: {
          description: "Colors for single steps in each mode, by step number in the shape.",
          type: "object",
          additionalProperties: false,
          properties: { light: { $ref: "#/$defs/steps" }, dark: { $ref: "#/$defs/steps" } },
        },
      },
    },
    steps: {
      type: "object",
      propertyNames: { pattern: stepNumber },
      additionalProperties: { type: "string" },
    },
    shape: {
      description: "The number of steps for each category, by category name. 1 gives the main point; more spread across the range.",
      type: "object",
      additionalProperties: { type: "integer", minimum: 0 },
    },
    category: {
      description: "A named range of step positions on the ladder (1-based, can be fractional), with a main point and optional contrast limits.",
      type: "object",
      required: ["range", "main"],
      additionalProperties: false,
      properties: {
        range: { $ref: "#/$defs/range" },
        main: { type: "number" },
        limits: { type: "array", items: { $ref: "#/$defs/limit" } },
      },
    },
    limit: {
      type: "object",
      required: ["against", "min"],
      additionalProperties: false,
      properties: {
        against: {
          description: `"page" for the page background, ${textList} for text on the steps, or the name of another category. A category cannot have the name ${fixedTargetList("or")}.`,
          type: "string",
        },
        min: { description: "The smallest contrast: a WCAG 2 ratio (1 to 21), or an APCA Lc value (0 to about 108).", type: "number", minimum: 0 },
        model: { description: "Default: wcag.", enum: ["wcag", "apca"] },
      },
    },
  },
} as const;
