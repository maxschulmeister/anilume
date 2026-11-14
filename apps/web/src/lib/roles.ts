import { contrast, radixCategories, type Gamut, type Mode, type Palette, type PaletteResult, type Step } from "@color/engine";
import Color from "colorjs.io";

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
const modes = ["light", "dark"] as const;

/** Which palette fills each role in the preview, by the rules of `toShadcn`. Null when there is no palette. */
export function previewRoles(result: PaletteResult): PreviewRoles | null {
  // A palette whose shape has no steps has nothing to show.
  const palettes = result.palettes.filter((p) => modes.some((mode) => (p.scales[mode]?.srgb.length ?? 0) > 0));
  const first = palettes[0];
  if (!first) return null;
  const colors = palettes.filter((p) => p.kind === "color");
  const semantic = Object.fromEntries(
    semanticRoles.flatMap((role) => {
      const palette = colors.find((p) => semanticNames[role].includes(p.source));
      return palette ? [[role, palette]] : [];
    }),
  ) as Partial<Record<SemanticRole, Palette>>;
  const destructive = semantic.negative;
  const primary = colors.find((p) => p.name === p.source && p !== destructive) ?? colors[0] ?? first;
  const neutral = palettes.find((p) => p.kind === "gray") ?? primary;
  // Chart colors: the palettes of a count first, then the other color palettes. The first 5 are the shadcn charts.
  const free = colors.filter((p) => p !== primary && p !== destructive);
  const counted = free.filter((p) => p.name !== p.source);
  const ordered = [...counted, ...free.filter((p) => p.name === p.source)];
  const charts = ordered.length > 0 ? ordered.slice(0, Math.min(MAX_CHARTS, Math.max(5, counted.length))) : [primary];
  return { neutral, primary, semantic, charts, pages: result.contexts };
}

type Which = "first" | "second" | "last";

/** Where a category is on the Radix ladder, for shapes that do not have it. */
function fallbackPosition(category: string, which: Which): number {
  const [low, high] = radixCategories[category]!.range;
  return which === "first" ? low : which === "second" ? Math.min(low + 1, high) : high;
}

/** A step of a category. Without that category: the step nearest to its Radix position. */
export function pickStep(steps: readonly Step[], category: string, which: Which): Step {
  const own = steps.filter((step) => step.category === category);
  const found = which === "first" ? own[0] : which === "second" ? (own[1] ?? own[0]) : own.at(-1);
  if (found) return found;
  const target = fallbackPosition(category, which);
  return steps.reduce((best, step) => (Math.abs(step.position - target) < Math.abs(best.position - target) ? step : best));
}

/** WCAG 2 contrast ratio of two sRGB hex colors. */
const wcag = (a: string, b: string) => contrast(new Color(a), new Color(b), "wcag");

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
    return wcag(white.srgb, solid) >= wcag(ink("srgb"), solid) ? white[gamut] : ink(gamut);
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
