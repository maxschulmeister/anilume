/** JSON Schema (draft 2020-12) of the config. `parseConfig` checks the same structure. */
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
      propertyNames: { pattern: "^[A-Za-z][A-Za-z0-9-]*$" },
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
    rule: {
      oneOf: [
        {
          description: "A given value.",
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
          description: "Free inside a range; placed as far as possible from the other palettes.",
          type: "object",
          required: ["rule"],
          additionalProperties: false,
          properties: { rule: { const: "spread" }, range: { $ref: "#/$defs/range" } },
        },
      ],
    },
    palette: {
      type: "object",
      additionalProperties: false,
      properties: {
        color: { description: "Shorthand that fixes hue, chroma and lightness to this CSS color.", type: "string" },
        hue: { $ref: "#/$defs/rule" },
        chroma: { $ref: "#/$defs/rule" },
        lightness: { $ref: "#/$defs/rule" },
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
      propertyNames: { pattern: "^[1-9][0-9]*$" },
      additionalProperties: { type: "string" },
    },
    shape: {
      description: "The number of steps for each category.",
      type: "object",
      additionalProperties: { type: "integer", minimum: 0 },
    },
    category: {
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
        against: { description: '"page" for the page background, or the name of another category.', type: "string" },
        min: { type: "number", minimum: 0 },
        model: { enum: ["wcag", "apca"] },
      },
    },
  },
} as const;
