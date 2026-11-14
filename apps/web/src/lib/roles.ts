import type { Gamut, Mode, Palette, PaletteResult, Step } from "@color/engine";

// The preview needs to know which palette does which job, and which step of it to use.
// The mapping follows `toShadcn` of the engine, but it never fails: a missing category
// falls back to the step nearest to its Radix position, a missing palette to the next best one.

export const semanticRoles = ["negative", "warning", "positive", "info"] as const;
export type SemanticRole = (typeof semanticRoles)[number];

const semanticNames: Record<SemanticRole, readonly string[]> = {
  negative: ["negative", "destructive", "danger", "error"],
  warning: ["warning", "caution"],
  positive: ["positive", "success"],
  info: ["info", "information"],
};

export interface PreviewRoles {
  readonly neutral: Palette;
  readonly primary: Palette;
  readonly semantic: Partial<Record<SemanticRole, Palette>>;
  readonly charts: readonly Palette[];
  /** The page background of each mode. */
  readonly pages: Partial<Record<Mode, string>>;
}

const MAX_CHARTS = 10;

/** Which palette fills each role in the preview. Null when there is no palette. */
export function previewRoles(result: PaletteResult): PreviewRoles | null {
  const { palettes } = result;
  const first = palettes[0];
  if (!first) return null;
  const semantic = Object.fromEntries(
    semanticRoles.flatMap((role) => {
      const palette = palettes.find((p) => semanticNames[role].includes(p.name));
      return palette ? [[role, palette]] : [];
    }),
  ) as Partial<Record<SemanticRole, Palette>>;
  const taken = new Set(Object.values(semantic));
  const colors = palettes.filter((p) => p.kind === "color" && !taken.has(p));
  const single = colors.filter((p) => p.name === p.source);
  const sets = colors.filter((p) => p.name !== p.source);
  const primary = single[0] ?? colors[0] ?? first;
  const neutral = palettes.find((p) => p.kind === "gray") ?? primary;
  // Chart colors: the palettes of a count, else the other color palettes.
  const others = single.filter((p) => p !== primary);
  const charts = (sets.length > 0 ? sets : others.length > 0 ? others : [primary]).slice(0, MAX_CHARTS);
  return { neutral, primary, semantic, charts, pages: result.contexts };
}

type Which = "first" | "second" | "last";

/** Where each category is on the Radix ladder, for shapes that do not have it. */
const fallbackPosition: Record<string, Record<Which, number>> = {
  background: { first: 1, second: 2, last: 2 },
  component: { first: 3, second: 4, last: 5 },
  border: { first: 6, second: 7, last: 8 },
  solid: { first: 9, second: 10, last: 10 },
  text: { first: 11, second: 12, last: 12 },
};

/** A step of a category. Without that category: the step nearest to its Radix position. */
export function pickStep(steps: readonly Step[], category: keyof typeof fallbackPosition, which: Which): Step {
  const own = steps.filter((step) => step.category === category);
  const found = which === "first" ? own[0] : which === "second" ? (own[1] ?? own[0]) : own.at(-1);
  if (found) return found;
  const target = fallbackPosition[category]![which];
  return steps.reduce((best, step) => (Math.abs(step.position - target) < Math.abs(best.position - target) ? step : best));
}

/** WCAG 2 relative luminance of an sRGB hex color. */
function luminance(hex: string): number {
  const channel = (index: number) => {
    const value = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

/** WCAG 2 contrast ratio of two sRGB hex colors. */
export function wcagContrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

export type Tokens = Record<`--${string}`, string>;

/**
 * The CSS variables of one preview: the shadcn/ui variables, and for each semantic role
 * a background, a border, a solid and a text color.
 */
export function themeTokens(roles: PreviewRoles, mode: Mode, gamut: Gamut): Tokens {
  const steps = (palette: Palette, of: Gamut = gamut) => palette.scales[mode]?.[of] ?? [];
  const color = (palette: Palette, category: string, which: Which) => pickStep(steps(palette), category, which).color;
  const n = (category: string, which: Which) => color(roles.neutral, category, which);

  // Text on a solid step: white, or the darkest neutral text of light mode, whichever has more contrast in sRGB.
  const white = { srgb: "#ffffff", p3: "color(display-p3 1 1 1)" } as const;
  const ink = (of: Gamut) => pickStep(roles.neutral.scales.light?.[of] ?? steps(roles.neutral, of), "text", "last").color;
  const onSolid = (palette: Palette) => {
    const solid = pickStep(steps(palette, "srgb"), "solid", "first").color;
    return wcagContrast(white.srgb, solid) >= wcagContrast(ink("srgb"), solid) ? white[gamut] : ink(gamut);
  };

  const text = n("text", "last");
  const solid = color(roles.primary, "solid", "first");
  // As in toShadcn: the page background, and the solid step as the ring.
  const page = roles.pages[mode] ?? n("background", "first");
  const ring = solid;
  const destructive = roles.semantic.negative ?? roles.primary;
  const tokens: Tokens = {
    "--background": page,
    "--foreground": text,
    "--card": page,
    "--card-foreground": text,
    "--popover": page,
    "--popover-foreground": text,
    "--primary": solid,
    "--primary-foreground": onSolid(roles.primary),
    "--secondary": n("component", "first"),
    "--secondary-foreground": text,
    "--muted": n("component", "first"),
    "--muted-foreground": n("text", "first"),
    "--accent": n("component", "second"),
    "--accent-foreground": text,
    "--destructive": color(destructive, "solid", "first"),
    "--border": n("border", "first"),
    "--input": n("border", "second"),
    "--ring": ring,
    "--sidebar": n("background", "last"),
    "--sidebar-foreground": text,
    "--sidebar-accent": n("component", "second"),
    "--sidebar-accent-foreground": text,
    "--sidebar-border": n("border", "first"),
    "--pv-primary-subtle": color(roles.primary, "component", "first"),
    "--pv-primary-text": color(roles.primary, "text", "first"),
  };
  for (const [role, palette] of Object.entries(roles.semantic)) {
    tokens[`--pv-${role}-subtle`] = color(palette, "component", "first");
    tokens[`--pv-${role}-border`] = color(palette, "border", "first");
    tokens[`--pv-${role}-solid`] = color(palette, "solid", "first");
    tokens[`--pv-${role}-on-solid`] = onSolid(palette);
    tokens[`--pv-${role}-text`] = color(palette, "text", "first");
  }
  roles.charts.forEach((palette, i) => {
    tokens[`--pv-chart-${i + 1}`] = color(palette, "solid", "first");
  });
  return tokens;
}
