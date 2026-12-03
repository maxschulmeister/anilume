import {
  contrast,
  radixCategories,
  solidText,
  textColors,
  toCss,
  toJson,
  toShadcn,
  toTailwind,
  type Config,
  type Gamut,
  type Mode,
  type Palette,
  type PaletteResult,
  type ShadcnRoles,
  type Step,
  type TextTarget,
} from "@color/engine";
import Color from "colorjs.io";

// The preview and the shadcn/ui export need to know which palette does which job.
// The mapping follows `toShadcn` of the engine, and the user can choose a palette for each role.
// The preview never fails: a missing category falls back to the step nearest to its Radix position,
// a missing palette to the next best one.

export const semanticRoles = ["negative", "warning", "positive", "info"] as const;
export type SemanticRole = (typeof semanticRoles)[number];

const semanticNames: Record<SemanticRole, readonly string[]> = {
  negative: ["negative", "destructive", "danger", "error"],
  warning: ["warning", "caution"],
  positive: ["positive", "success"],
  info: ["info", "information"],
};

/** The palette of each shadcn/ui role. A role is empty when `toShadcn` has no palette for it. */
export interface RoleSelection {
  readonly primary: Palette | undefined;
  readonly neutral: Palette | undefined;
  readonly destructive: Palette | undefined;
  /** The palettes of --chart-1 to --chart-5, in order. Less than 5 when there are not enough palettes. */
  readonly charts: readonly Palette[];
  /** The default chart palettes after the fifth, for the preview. Empty when the charts are chosen. */
  readonly moreCharts: readonly Palette[];
}

/** The shadcn/ui roles with one palette each. */
export const singleRoles = ["primary", "neutral", "destructive"] as const;
export type Role = (typeof singleRoles)[number];
/** shadcn/ui has --chart-1 to --chart-5. */
export const CHART_COUNT = 5;

const MAX_CHARTS = 10;
const modes = ["light", "dark"] as const;

/** The palettes that can fill a role. A palette whose shape has no steps has nothing to show. */
export const rolePalettes = (result: PaletteResult) => result.palettes.filter((p) => modes.some((mode) => (p.scales[mode]?.srgb.length ?? 0) > 0));

/**
 * Which palette fills each shadcn/ui role: the chosen palette, else the default of `toShadcn`.
 * A choice that names a palette that is not there uses the default. The preview and the export use this selection.
 */
export function selectRoles(result: PaletteResult, choice: ShadcnRoles = {}): RoleSelection {
  const palettes = rolePalettes(result);
  const named = (name: string | undefined) => palettes.find((p) => p.name === name);
  const colors = palettes.filter((p) => p.kind === "color");
  const destructive = named(choice.destructive) ?? colors.find((p) => semanticNames.negative.includes(p.source));
  const primary = named(choice.primary) ?? colors.find((p) => p.name === p.source && p !== destructive);
  const neutral = named(choice.neutral) ?? palettes.find((p) => p.kind === "gray");
  const chosen = (choice.charts ?? []).flatMap((name) => named(name) ?? []);
  if (chosen.length > 0 && chosen.length === choice.charts?.length) return { primary, neutral, destructive, charts: chosen, moreCharts: [] };
  // The default chart colors: the palettes of a count first, then the other color palettes.
  const free = colors.filter((p) => p !== primary && p !== destructive);
  const counted = free.filter((p) => p.name !== p.source);
  const ordered = [...counted, ...free.filter((p) => p.name === p.source)];
  return { primary, neutral, destructive, charts: ordered.slice(0, CHART_COUNT), moreCharts: ordered.slice(CHART_COUNT, Math.min(MAX_CHARTS, counted.length)) };
}

/** The roles for `toShadcn`. For an empty role, `toShadcn` gives its message. */
export function exportRoles(selection: RoleSelection): ShadcnRoles {
  return {
    ...(selection.primary && { primary: selection.primary.name }),
    ...(selection.neutral && { neutral: selection.neutral.name }),
    ...(selection.destructive && { destructive: selection.destructive.name }),
    charts: selection.charts.map((p) => p.name),
  };
}

/** The formats of Export and of the API. */
export const exportFormats = [
  { id: "css", label: "CSS", file: "colors.css", type: "text/css" },
  { id: "tailwind", label: "Tailwind", file: "tailwind-colors.css", type: "text/css" },
  { id: "shadcn", label: "shadcn/ui", file: "shadcn-theme.css", type: "text/css" },
  { id: "json", label: "JSON", file: "color.json", type: "application/json" },
] as const;

export type ExportFormat = (typeof exportFormats)[number]["id"];

/** The code of a theme in a format. `config` is the config of `result`. Throws the error of `toShadcn` when a role has no palette. */
export function exportCode(format: ExportFormat, config: Config, result: PaletteResult, roles: ShadcnRoles): string {
  if (format === "css") return toCss(result);
  if (format === "tailwind") return toTailwind(result);
  if (format === "shadcn") return toShadcn(result, exportRoles(selectRoles(result, roles)));
  return toJson(config);
}

/** Sets the palette of a role. A choice that is the default is not kept, so the link stays short. */
export function chooseRole(result: PaletteResult, choice: ShadcnRoles, role: Role, name: string): ShadcnRoles {
  const { [role]: _removed, ...rest } = choice;
  return selectRoles(result, rest)[role]?.name === name ? rest : { ...rest, [role]: name };
}

/** Sets the palette of one chart color, from 0. The index can be the first empty place. */
export function chooseChart(result: PaletteResult, choice: ShadcnRoles, index: number, name: string): ShadcnRoles {
  const { charts: _removed, ...rest } = choice;
  const names = (selection: RoleSelection) => selection.charts.map((p) => p.name);
  const charts = names(selectRoles(result, choice));
  if (index > charts.length) return choice;
  charts[index] = name;
  return charts.join() === names(selectRoles(result, rest)).join() ? rest : { ...rest, charts };
}

/** Follows the new name of a palette. `isCounted`: the palette has a count, so its palettes have its name and a number. */
export function renameRoles(choice: ShadcnRoles, from: string, to: string, isCounted: boolean): ShadcnRoles {
  const numbered = new RegExp(isCounted ? `^${from}(-[0-9]+)?$` : `^${from}()$`);
  const rename = (name: string) => name.replace(numbered, `${to}$1`);
  return Object.fromEntries(Object.entries(choice).map(([role, value]) => [role, typeof value === "string" ? rename(value) : value.map(rename)]));
}

export interface PreviewRoles {
  readonly neutral: Palette;
  readonly primary: Palette;
  readonly semantic: Partial<Record<SemanticRole, Palette>>;
  readonly charts: readonly Palette[];
  /** The page background of each mode. */
  readonly pages: Partial<Record<Mode, string>>;
  /** The text color of a solid target on light or dark text: the text on the primary solid. */
  readonly solidText?: TextTarget;
}

/**
 * Which palette fills each role in the preview: the selection of `selectRoles`, and a palette for each empty role.
 * The negative status color is the destructive role. Null when there is no palette.
 */
export function previewRoles(result: PaletteResult, choice: ShadcnRoles = {}): PreviewRoles | null {
  const palettes = rolePalettes(result);
  const first = palettes[0];
  if (!first) return null;
  const selection = selectRoles(result, choice);
  const colors = palettes.filter((p) => p.kind === "color");
  const semantic = Object.fromEntries(
    semanticRoles.flatMap((role) => {
      const palette = role === "negative" ? selection.destructive : colors.find((p) => semanticNames[role].includes(p.source));
      return palette ? [[role, palette]] : [];
    }),
  ) as Partial<Record<SemanticRole, Palette>>;
  const primary = selection.primary ?? colors[0] ?? first;
  const charts = selection.charts.length > 0 ? [...selection.charts, ...selection.moreCharts] : [primary];
  const text = solidText(result);
  return { neutral: selection.neutral ?? primary, primary, semantic, charts, pages: result.contexts, ...(text && { solidText: text }) };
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

/** The rule for text on a color: white text when white has more WCAG contrast than the dark text. */
export const hasLightText = (background: string, darkText: string) => wcag("#ffffff", background) >= wcag(darkText, background);

export type Tokens = Record<`--${string}`, string>;

/**
 * The CSS variables of one preview: the shadcn/ui variables, and for each semantic role
 * a background, a border, a solid and a text color.
 */
export function themeTokens(roles: PreviewRoles, mode: Mode, gamut: Gamut): Tokens {
  const steps = (palette: Palette, of: Gamut = gamut) => palette.scales[mode]?.[of] ?? [];
  const color = (palette: Palette, category: string, which: Which) => pickStep(steps(palette), category, which).color;
  const n = (category: string, which: Which) => color(roles.neutral, category, which);

  // Text on a solid step, as in toShadcn: the text color of a solid target on light or dark text. Without one: white,
  // or the darkest neutral text of light mode, whichever has more contrast in sRGB.
  const white = { srgb: "#ffffff", p3: "color(display-p3 1 1 1)" } as const;
  const ink = (of: Gamut) => pickStep(roles.neutral.scales.light?.[of] ?? steps(roles.neutral, of), "text", "last").color;
  const onSolid = (palette: Palette) => {
    const target = roles.solidText;
    if (target) return gamut === "srgb" ? textColors[target] : new Color(textColors[target]).to("p3").toString({ precision: 4 });
    const solid = pickStep(steps(palette, "srgb"), "solid", "first").color;
    return hasLightText(solid, ink("srgb")) ? white[gamut] : ink(gamut);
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
  };
  for (const [role, palette] of Object.entries(roles.semantic)) {
    tokens[`--pv-${role}-subtle`] = color(palette, "component", "first");
    tokens[`--pv-${role}-border`] = color(palette, "border", "first");
    tokens[`--pv-${role}-solid`] = color(palette, "solid", "first");
    tokens[`--pv-${role}-text`] = color(palette, "text", "first");
  }
  roles.charts.forEach((palette, i) => {
    tokens[`--pv-chart-${i + 1}`] = color(palette, "solid", "first");
  });
  return tokens;
}
