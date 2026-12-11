import { applyFix, fix, isPaletteExclusion, type Config } from "@color/engine";
import { DropdownMenu, Popover } from "radix-ui";
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useApp } from "@/components/app-context";
import { Icon, IconButton, MenuCheck, Select } from "@/components/parts";
import { CategoryHead } from "@/components/table/category-head";
import { ColorField, Span, ValueField } from "@/components/table/fields";
import { HueStrip } from "@/components/table/hue-strip";
import { formatRule, hueMiddle, parseRule, summaryOf } from "@/lib/constraints";
import { MAX_COLORS, MAX_STEPS } from "@/lib/defaults";
import { clamp, DEFAULT_WITHIN, hasWidth, MAX_WITHIN, MIN_WITHIN } from "@/lib/hue";
import {
  addCategory,
  addHueRange,
  addPaletteExclude,
  addPreset,
  colorsProblem,
  freeCategoryName,
  duplicatePalette,
  nameProblem,
  ownSteps,
  presets,
  removeExclude,
  removeKeepingFollowers,
  renamePalette,
  setColors,
  setConstraint,
  setExclude,
  setPaletteSteps,
  toColor,
  type Preset,
} from "@/lib/edits";
import { renameRoles } from "@/lib/roles";
import { solidOf } from "@/lib/oklch";
import { columnsOf, hexOf, linesOf, problemsOf, type Cell, type Column, type Line, type Problem } from "@/lib/table";

/** The focus target "+ Color". */
const ADD = "+";

/** The text of a step, for the tooltip and for a screen reader. */
const stepText = (cell: Cell) =>
  `Step ${cell.number}: ${cell.hex}${cell.label ? `, ${cell.label}${cell.label.startsWith("Lc") ? "" : ":1"} ${cell.on === "page" ? "on the page" : `with ${cell.on}`}` : ""}`;

/** The steps of one column: runs of steps are one rounded group; empty slots stay empty. */
function StepColumn({ slots, marked }: { slots: readonly (Cell | null)[]; marked: ReadonlySet<number> }) {
  const runs: { start: number; cells: Cell[] }[] = [];
  slots.forEach((cell, i) => {
    if (!cell) return;
    const last = runs.at(-1);
    if (last && last.start + last.cells.length === i) last.cells.push(cell);
    else runs.push({ start: i, cells: [cell] });
  });
  return (
    <div className="col" style={{ "--slots": Math.max(slots.length, 1) } as CSSProperties}>
      {runs.map((run) => (
        <div key={run.start} className="grp" style={{ gridColumn: `${run.start + 1} / span ${run.cells.length}` }}>
          {run.cells.map((cell) => (
            <i
              key={cell.number}
              className={`ink-${cell.ink}${marked.has(cell.number) ? " bad" : ""}`}
              style={{ background: cell.color, ...(cell.labelColor && { color: cell.labelColor }) }}
              role="img"
              aria-label={stepText(cell)}
              title={stepText(cell)}
            >
              {cell.label && <span aria-hidden="true">{cell.label}</span>}
            </i>
          ))}
        </div>
      ))}
    </div>
  );
}

interface LineProps {
  readonly line: Line;
  readonly problems: readonly Problem[];
  readonly inWork: boolean;
  readonly onSelect: () => void;
  readonly onRemove?: () => void;
  readonly onClose?: () => void;
  readonly onRename: (to: string) => string | undefined;
}

/** One color: the name, the color field, the steps, and remove (a closed row) or close (the band). */
function LineRow({ line, problems, inWork, onSelect, onRemove, onClose, onRename }: LineProps) {
  const { config, update } = useApp();
  const palette = config.palettes[line.source];
  const marked = new Set(problems.flatMap((p) => (p.step === undefined ? [] : [p.step])));
  const summary = palette ? summaryOf(palette) : "";
  return (
    <div
      className="row line"
      data-source={line.source}
      onClick={(event) => {
        if (!inWork && !(event.target as HTMLElement).closest("input, button:not(.nm), [role=dialog]")) onSelect();
      }}
    >
      <div>
        {line.isFirst &&
          (inWork ? (
            <div className="nm">
              <ValueField
                label="Name"
                value={line.source}
                isName
                commit={(text) => {
                  const to = text.trim();
                  return to === line.source ? undefined : onRename(to);
                }}
              />
              <small>{summary}</small>
            </div>
          ) : (
            <button type="button" className="nm" aria-expanded={false} aria-label={`${line.source}: ${summary}. Show the constraints`} onClick={onSelect}>
              <b>{line.source}</b>
              <small>{summary}</small>
            </button>
          ))}
      </div>
      <div>
        <ColorField
          hex={line.hex}
          exact={line.isExact}
          readOnly={palette?.count !== undefined}
          label={`Color of ${line.name}`}
          onColor={(hex) => update((c) => toColor(c, line.source, hex), `color:${line.source}`)}
        />
      </div>
      <div className="cats">
        {line.slots.map((slots, i) => (
          <StepColumn key={i} slots={slots} marked={marked} />
        ))}
      </div>
      <div>
        {line.isFirst &&
          (inWork ? (
            <IconButton icon="x" small label="Close" onClick={onClose} />
          ) : (
            <IconButton icon="trash" small label={`Remove ${line.source}`} className="rm" onClick={onRemove} />
          ))}
      </div>
    </div>
  );
}

function ProblemRow({ problem }: { problem: Problem }) {
  const { update, config, resultConfig } = useApp();
  // A fix comes from the last result. While the engine calculates a newer config, it can be for a different config.
  const isStale = resultConfig !== config;
  return (
    <div className="row prob">
      <div />
      <div />
      <div className="pl">
        <Icon name="alert" size={13} />
        <span>{problem.message}</span>
        {problem.fixes.map((fix, i) => (
          <button key={fix.label} type="button" className={`btn xs${i === 0 ? " first" : ""}`} disabled={isStale} onClick={() => update((c) => applyFix(c, fix.fix))}>
            {fix.label}
          </button>
        ))}
      </div>
      <div />
    </div>
  );
}

/** The number of steps of the color in one category: quiet when it follows the shared number, dark when it has its own. */
function StepsSelect({ source, column }: { source: string; column: Column }) {
  const { config, update } = useApp();
  const own = ownSteps(config, source, column.name);
  const isOwn = own !== undefined;
  const value = own ?? column.count;
  const set = (count: number | undefined) => update((c) => setPaletteSteps(c, source, column.name, count));
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" className={`sel ${isOwn ? "own" : "follow"}`} aria-label={`Steps in ${column.name}: ${value}${isOwn ? "" : ", the shared number"}`}>
          {value}
          <Icon name="updown" size={11} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" collisionPadding={8} sideOffset={4} align="start">
          <DropdownMenu.RadioGroup value={isOwn ? String(value) : "shared"} onValueChange={(next) => set(next === "shared" ? undefined : Number(next))}>
            <DropdownMenu.RadioItem value="shared">
              <MenuCheck />
              Shared<small>{column.count}</small>
            </DropdownMenu.RadioItem>
            <div className="sep" />
            {Array.from({ length: MAX_STEPS + 1 }, (_, n) => (
              <DropdownMenu.RadioItem key={n} value={String(n)}>
                <MenuCheck />
                {n === 0 ? "0 · no steps" : n === 1 ? "1 step" : `${n} steps`}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** True when `from`'s hue depends on `target` (via relate or palette exclusions), so excluding `from` from `target` would form a cycle. */
function dependsOn(config: Config, from: string, target: string): boolean {
  const seen = new Set<string>();
  const stack = [from];
  while (stack.length > 0) {
    const name = stack.pop()!;
    if (name === target) return true;
    if (seen.has(name)) continue;
    seen.add(name);
    const hue = config.palettes[name]?.hue;
    if (hue?.rule === "relate") stack.push(hue.palette);
    if (hue?.rule === "spread") {
      for (const entry of hue.exclude ?? []) if (isPaletteExclusion(entry)) stack.push(entry.palette);
    }
  }
  return false;
}

/** Adds a hue range to include or to exclude, or a palette to avoid. */
function AddRange({
  palettes,
  onAdd,
  onAddPalette,
}: {
  palettes: readonly string[];
  onAdd: (kind: "include" | "exclude", range: [number, number]) => void;
  onAddPalette: (target: string, within: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"include" | "exclude" | "palette">("exclude");
  const [from, setFrom] = useState("15");
  const [to, setTo] = useState("45");
  const [target, setTarget] = useState(palettes[0] ?? "");
  const [within, setWithin] = useState(String(DEFAULT_WITHIN));
  const activeKind = kind === "palette" && palettes.length === 0 ? "exclude" : kind;
  const selectedTarget = palettes.includes(target) ? target : (palettes[0] ?? "");
  const a = Number(from);
  const b = Number(to);
  const w = Number(within);
  // As on the strip, a range keeps a width of 5° or more and leaves as much free.
  const valid =
    activeKind === "palette"
      ? selectedTarget !== "" && within.trim() !== "" && Number.isFinite(w) && w >= MIN_WITHIN && w <= MAX_WITHIN
      : from.trim() !== "" && to.trim() !== "" && [a, b].every((v) => Number.isFinite(v) && v >= 0 && v <= 360) && hasWidth([a, b]);
  const add = () => {
    if (!valid) return;
    if (activeKind === "palette") onAddPalette(selectedTarget, w);
    else onAdd(activeKind, [a, b]);
    setOpen(false);
  };
  // Enter adds the range only in a field: on a kind button, Enter selects the kind.
  const onEnter = (event: React.KeyboardEvent) => {
    if (event.key === "Enter") add();
  };
  const kinds: readonly ("include" | "exclude" | "palette")[] = palettes.length > 0 ? ["include", "exclude", "palette"] : ["include", "exclude"];
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <IconButton icon="plus" outline label="Add a hue range" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="pop"
          collisionPadding={8}
          sideOffset={6}
          align="end"
          aria-label="Add a hue range"
        >
          <div className="seg" role="radiogroup" aria-label="Kind of range">
            {kinds.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={activeKind === k} style={{ flex: 1 }} onClick={() => setKind(k)}>
                {k === "include" ? "Only hues" : k === "exclude" ? "Not hues" : "Not a color"}
              </button>
            ))}
          </div>
          {activeKind === "palette" ? (
            <div className="pr">
              <Select className="fill" aria-label="Color to avoid" value={selectedTarget} onChange={(e) => setTarget(e.target.value)}>
                {palettes.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </Select>
              <div className="in" style={{ width: 92, flex: "none" }}>
                <label htmlFor="range-within">±°</label>
                <input id="range-within" inputMode="numeric" size={3} value={within} onChange={(e) => setWithin(e.target.value)} onKeyDown={onEnter} />
              </div>
            </div>
          ) : (
            <div className="pr">
              <div className="in">
                <label htmlFor="range-from">From</label>
                <input id="range-from" inputMode="numeric" size={4} value={from} onChange={(e) => setFrom(e.target.value)} onKeyDown={onEnter} />
              </div>
              <div className="in">
                <label htmlFor="range-to">To</label>
                <input id="range-to" inputMode="numeric" size={4} value={to} onChange={(e) => setTo(e.target.value)} onKeyDown={onEnter} />
              </div>
            </div>
          )}
          <button
            type="button"
            className="btn primary"
            style={{ justifyContent: "center" }}
            disabled={!valid}
            onClick={add}
          >
            {activeKind === "palette" ? "Avoid color" : "Add range"}
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The color in work: its rows and its constraints. Each control fills whole columns, so that it aligns with the steps. */
function Band({ source, lines, columns, problems, reveal, onRemove, onClose, onSelect, onAdded, onRename }: {
  source: string;
  /** A new color: scroll to show all of its band. */
  reveal: boolean;
  lines: readonly Line[];
  columns: readonly Column[];
  problems: Record<string, Problem[]>;
  onRemove: () => void;
  onClose: () => void;
  onSelect: (name: string) => void;
  onAdded: (name: string) => void;
  onRename: (from: string, to: string) => string | undefined;
}) {
  const { config, update, result, mode } = useApp();
  const palette = config.palettes[source];
  const members = result?.palettes.filter((p) => p.source === source) ?? [];
  const paletteHues = useMemo(() => {
    const map: Record<string, { hue: number; color: string }[]> = {};
    for (const p of result?.palettes ?? []) {
      const hex = hexOf(p, mode);
      if (!hex) continue;
      (map[p.source] ??= []).push({ hue: p.solid.h, color: hex });
    }
    return map;
  }, [result, mode]);
  const ref = useRef<HTMLDivElement>(null);
  // An open band puts the focus on its name. The page does not move.
  useEffect(() => {
    ref.current?.querySelector<HTMLInputElement>(".nm-in")?.focus({ preventScroll: true });
  }, []);
  // A new color goes into work at the end of the list: show all of its band, also when its rows come with the result.
  // A block body: scrollIntoView returns a Promise in new browsers, and an effect must return nothing or a cleanup function.
  useEffect(() => {
    if (reveal) ref.current?.scrollIntoView({ block: "nearest" });
  }, [reveal, lines.length]);
  // When the window changes the table to the other layout, the focus goes with the button to its other place.
  // In the next frame: the resize can also change the pane, and the table shows only after that.
  useEffect(() => {
    const onResize = () => {
      // The button with the focus, before the browser takes the focus from a button that is not shown.
      const from = document.activeElement;
      if (!(from instanceof HTMLElement) || !from.dataset.act || !ref.current?.contains(from)) return;
      requestAnimationFrame(() => {
        if (from.offsetParent || (document.activeElement !== from && document.activeElement !== document.body)) return;
        ref.current?.querySelectorAll<HTMLElement>(`[data-act="${from.dataset.act}"]`).forEach((to) => to.offsetParent && to.focus());
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  if (!palette) return null;
  const solid = palette.color !== undefined ? solidOf(palette.color) : undefined;
  const n = columns.length;
  const hue = palette.hue;
  // The strip shows the hue of the config at once; only a followed hue comes from the result.
  const value = solid ? solid.h : hue?.rule === "fix" ? hue.value : undefined;
  const follows = hue?.rule === "relate" ? members[0]?.solid.h : undefined;
  const dots = value === undefined && hue?.rule !== "relate" ? lines.flatMap((line, i) => (members[i] && line.hex ? [{ hue: members[i].solid.h, color: line.hex }] : [])) : [];
  /** An edit of the hue from the strip. The changes of one drag are one undo step; the changes of the keys join when they are fast. */
  const hueEdit = (change: (c: typeof config) => typeof config, drag?: number) =>
    drag === undefined ? update(change, `hue:${source}`) : update(change, `hue:${source}:${drag}`, true);
  const count = palette.count ?? 1;
  const moreProblem = colorsProblem(config, source, count + 1);
  // Other palettes that can be avoided without creating a dependency cycle.
  const excludablePalettes = Object.keys(config.palettes).filter((name) => name !== source && !dependsOn(config, name, source));
  const activePaletteExcludes =
    hue?.rule === "spread" ? (hue.exclude ?? []).flatMap((entry, index) => (isPaletteExclusion(entry) ? [{ index, entry }] : [])) : [];
  const activeExcludeSet = new Set(activePaletteExcludes.map((x) => x.entry.palette));
  const quickPalettes =
    hue?.rule === "spread"
      ? excludablePalettes.filter((name) => {
          if (activeExcludeSet.has(name)) return false;
          const p = config.palettes[name];
          if (!p || p.count !== undefined) return false;
          const resolved = result?.palettes.find((r) => r.source === name);
          if (resolved) return resolved.kind === "color";
          return !(p.chroma?.rule === "fix" && p.chroma.value < 0.04);
        })
      : [];
  const showAvoidRow = hue?.rule === "spread" && (activePaletteExcludes.length > 0 || quickPalettes.length > 0);

  const field = (property: "hue" | "chroma" | "lightness", label: string) => {
    const rule = palette[property];
    const value = formatRule(property, rule, solid);
    return (
      <ValueField
        label={label}
        value={value}
        quiet={value === "Auto"}
        placeholder="Auto"
        // Two rules can have the same text (“not red” after a small move of the range): the color is the source.
        source={palette}
        commit={(text) => {
          const parsed = parseRule(property, text === "Auto" ? "" : text, config, source, rule);
          if (!parsed.ok) return parsed.message;
          update((c) => setConstraint(c, source, property, parsed.rule));
          return undefined;
        }}
      />
    );
  };

  // Where the controls go: the hue strip over the light columns, its value over the last two;
  // saturation, lightness and the number of colors in order. With fewer than 3 columns, each control is a row of its own.
  const isStacked = n < 3;
  const all = [1, n];
  const strip = isStacked ? all : [1, n - 2];
  const hueValue = isStacked ? all : [n - 1, n];
  const sat = isStacked ? all : n >= 4 ? [1, 2] : [1, 1];
  const light = isStacked ? all : [sat[1]! + 1, n - 1];
  const colors = isStacked ? all : [n, n];
  const cats = isStacked ? "cats stack" : "cats";
  // Below 640 px of table width, Duplicate and Remove go after the other controls (the row "acts"), so that the Tab order follows the screen.
  // Only one place shows at a time (styles/screen.css).
  const duplicate = (
    <button
      type="button"
      className="btn ghost"
      data-act="duplicate"
      onClick={() => {
        const next = duplicatePalette(config, source);
        update(() => next.config);
        onAdded(next.name);
      }}
    >
      <Icon name="copy" size={14} />
      Duplicate
    </button>
  );
  const remove = (
    <button type="button" className="btn ghost" data-act="remove" onClick={onRemove}>
      <Icon name="trash" size={14} />
      Remove
    </button>
  );

  return (
    <div ref={ref} className="work" aria-label={`Constraints of ${source}`} role="group">
      {/* By place: a new color with a count gets the names of its rows with the result, and its name field keeps the focus. */}
      {lines.map((line, i) => (
        <Fragment key={i}>
          <LineRow line={line} problems={problems[line.name] ?? []} inWork onSelect={() => onSelect(source)} onClose={onClose} onRename={(to) => onRename(source, to)} />
          {(problems[line.name] ?? []).map((problem) => (
            <ProblemRow key={problem.key} problem={problem} />
          ))}
        </Fragment>
      ))}
      <div className="row det steps">
        <div />
        <span className="dl">Steps</span>
        <div className="cats">
          {columns.map((column) => (
            <div key={column.name} style={{ minWidth: 0, display: "flex" }}>
              <StepsSelect source={source} column={column} />
            </div>
          ))}
        </div>
        <div />
      </div>
      <div className="row det hue">
        <div>{duplicate}</div>
        <div />
        <div className={cats}>
          <Span from={strip[0]!} to={strip[1]!}>
            <HueStrip
              rule={hue}
              value={value}
              follows={follows}
              dots={dots}
              paletteHues={paletteHues}
              onValue={(deg, drag) => hueEdit((c) => setConstraint(c, source, "hue", fix(deg)), drag)}
              onRange={(range, drag) => hueEdit((c) => addHueRange(c, source, "include", range), drag)}
              onExclude={(index, entry, drag) => hueEdit((c) => setExclude(c, source, index, entry), drag)}
              onRemoveExclude={(index) => update((c) => removeExclude(c, source, index))}
            />
          </Span>
          <Span from={hueValue[0]!} to={hueValue[1]!}>
            <div className="hue-val">
              {field("hue", "Hue")}
              <AddRange
                palettes={excludablePalettes}
                onAdd={(kind, range) => update((c) => addHueRange(c, source, kind, range))}
                onAddPalette={(target, within) => update((c) => addPaletteExclude(c, source, target, within))}
              />
            </div>
          </Span>
        </div>
        <div />
      </div>
      {showAvoidRow && (
        <div className="row det blocks">
          <div />
          <span className="dl">Avoid</span>
          <div className="cats">
            <div className="hue-blocks" role="group" aria-label="Avoid colors">
              {activePaletteExcludes.map(({ index, entry }) => {
                const color = paletteHues[entry.palette]?.[0]?.color;
                const rounded = Math.round(entry.within);
                return (
                  <span key={`${entry.palette}-${index}`} className="hb active">
                    <button
                      type="button"
                      className="hb-rm"
                      aria-label={`Stop avoiding ${entry.palette}`}
                      onClick={() => update((c) => removeExclude(c, source, index))}
                    >
                      <Icon name="x" size={10} />
                    </button>
                    {color && <i className="sw-dot" style={{ background: color }} />}
                    <span className="hb-name">{entry.palette}</span>
                    <button
                      type="button"
                      className="hb-step"
                      aria-label={`Decrease distance from ${entry.palette}`}
                      disabled={rounded <= MIN_WITHIN}
                      onClick={() => update((c) => setExclude(c, source, index, { palette: entry.palette, within: clamp(rounded - 5, MIN_WITHIN, MAX_WITHIN) }))}
                    >
                      <Icon name="minus" size={9} />
                    </button>
                    <span className="hb-deg">±{rounded}°</span>
                    <button
                      type="button"
                      className="hb-step"
                      aria-label={`Increase distance from ${entry.palette}`}
                      disabled={rounded >= MAX_WITHIN}
                      onClick={() => update((c) => setExclude(c, source, index, { palette: entry.palette, within: clamp(rounded + 5, MIN_WITHIN, MAX_WITHIN) }))}
                    >
                      <Icon name="plus" size={9} />
                    </button>
                  </span>
                );
              })}
              {quickPalettes.map((name) => {
                const color = paletteHues[name]?.[0]?.color;
                return (
                  <button
                    key={name}
                    type="button"
                    className="hb add"
                    aria-label={`Avoid ${name}`}
                    onClick={() => update((c) => addPaletteExclude(c, source, name))}
                  >
                    <Icon name="plus" size={10} />
                    {color && <i className="sw-dot" style={{ background: color }} />}
                    <span>{name}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div />
        </div>
      )}
      <div className="row det vals">
        <div>{remove}</div>
        <div />
        <div className={cats}>
          <Span from={sat[0]!} to={sat[1]!}>
            {field("chroma", "Saturation")}
          </Span>
          <Span from={light[0]!} to={light[1]!}>
            {field("lightness", "Lightness")}
          </Span>
          <Span from={colors[0]!} to={colors[1]!}>
            <div className="stepper" role="group" aria-label="Number of colors">
              <button type="button" aria-label="One color less" disabled={count <= 1} onClick={() => update((c) => setColors(c, source, count - 1))}>
                <Icon name="minus" size={11} />
              </button>
              <span aria-live="polite">{count === 1 ? "1 color" : `${count} colors`}</span>
              <button
                type="button"
                aria-label="One color more"
                title={moreProblem}
                disabled={count >= MAX_COLORS || moreProblem !== undefined}
                onClick={() => update((c) => setColors(c, source, count + 1))}
              >
                <Icon name="plus" size={11} />
              </button>
            </div>
          </Span>
        </div>
        <div />
      </div>
      <div className="row det acts">
        {duplicate}
        {remove}
      </div>
    </div>
  );
}

const presetLabels: Record<Preset, { label: string; note: string }> = {
  blank: { label: "Blank", note: "" },
  neutral: { label: "Neutral", note: "follows brand" },
  negative: { label: "Negative", note: "" },
  warning: { label: "Warning", note: "" },
  positive: { label: "Positive", note: "" },
  info: { label: "Info", note: "" },
  distinct: { label: "Distinct", note: "5 colors" },
};

/** "+ Color": the starting values of a new color. */
function AddColor({ onAdded }: { onAdded: (name: string) => void }) {
  const { config, result, update, mode } = useApp();
  // The note and the swatch of each starting value come from the color it makes:
  // the color of a row with the same constraints, else a color of its hue range.
  const hexesOf = (source: string) => result?.palettes.filter((p) => p.source === source).flatMap((p) => hexOf(p, mode) ?? []) ?? [];
  const items = presets.map((preset) => {
    const added = addPreset(config, preset);
    const palette = added.config.palettes[added.name]!;
    const hue = palette.hue;
    const same = Object.keys(config.palettes).find((name) => JSON.stringify(config.palettes[name]) === JSON.stringify(palette));
    const counted = preset === "distinct" ? (same ?? Object.keys(config.palettes).find((name) => config.palettes[name]!.count !== undefined)) : same;
    const colors = counted ? hexesOf(counted) : [];
    const middle = hue?.rule === "spread" && hue.range ? hueMiddle(hue.range) : undefined;
    const note = preset === "neutral" ? (hue?.rule === "relate" ? `follows ${hue.palette}` : "gray") : preset === "blank" || preset === "distinct" ? presetLabels[preset].note : summaryOf(palette).toLowerCase();
    const swatch =
      colors.length > 1
        ? `linear-gradient(90deg, ${colors.slice(0, 3).map((c, i, all) => `${c} ${(i / all.length) * 100}% ${((i + 1) / all.length) * 100}%`).join(", ")})`
        : colors.length === 1
          ? colors[0]
          : preset === "neutral"
            ? "oklch(62% 0.012 260)"
            : middle !== undefined
              ? `oklch(68% 0.16 ${middle})`
              : undefined;
    return { preset, note, swatch };
  });
  const picked = useRef(false);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" className="btn bordered add">
          <Icon name="plus" size={14} />
          Color
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className="menu"
          collisionPadding={8}
          style={{ width: 240 }}
          sideOffset={6}
          align="start"
          // A new color opens its band: the focus goes to its name, not back to "+ Color".
          // The menu holds the focus until it closes, so the band cannot take it before.
          onCloseAutoFocus={(event) => {
            if (picked.current) {
              event.preventDefault();
              document.querySelector<HTMLElement>(".work .nm-in")?.focus({ preventScroll: true });
            }
            picked.current = false;
          }}
        >
          {items.map(({ preset, note, swatch }) => (
            <DropdownMenu.Item
              key={preset}
              onSelect={() => {
                picked.current = true;
                const added = addPreset(config, preset);
                update(() => added.config);
                onAdded(added.name);
              }}
            >
              {swatch ? <span className="sw" style={{ background: swatch }} /> : <Icon name="plus" size={12} />}
              {presetLabels[preset].label}
              {note && <small>{note}</small>}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** The list of colors: a header with the categories, a row for each color, and "+ Color". */
export function ColorTable({ work, onWork }: { work: string | null; onWork: (name: string | null) => void }) {
  const { config, result, resultConfig, update, edit, mode, gamut } = useApp();
  const columns = useMemo(() => columnsOf(config), [config]);
  const lines = useMemo(() => linesOf(config, result, mode, gamut), [config, result, mode, gamut]);
  const problems = useMemo(() => (result && resultConfig ? problemsOf(resultConfig, result, mode) : {}), [result, resultConfig, mode]);
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const groups = useMemo(() => {
    const out = new Map<string, Line[]>();
    for (const line of lines) out.set(line.source, [...(out.get(line.source) ?? []), line]);
    return [...out];
  }, [lines]);

  // The focus after a close or a remove: the name of a row, or "+ Color".
  const container = useRef<HTMLDivElement>(null);
  const focusAfter = useRef<string | null>(null);
  const lastWork = useRef(work);
  const [reveal, setReveal] = useState<string | null>(null);
  useEffect(() => {
    const closed = lastWork.current !== null && work === null ? lastWork.current : null;
    lastWork.current = work;
    const target = focusAfter.current ?? closed;
    focusAfter.current = null;
    const root = container.current;
    // A closed band gives the focus to its row only when the focus was in the table.
    if (target === null || !root || (document.activeElement !== document.body && !root.contains(document.activeElement))) return;
    const next = target === ADD ? root.querySelector<HTMLElement>(".add") : root.querySelector<HTMLElement>(`.line[data-source="${CSS.escape(target)}"] button.nm`);
    next?.focus({ preventScroll: true });
  });
  const open = (name: string) => {
    setReveal(null);
    onWork(name);
  };
  const added = (name: string) => {
    setReveal(name);
    onWork(name);
  };

  const remove = (source: string) => {
    const index = groups.findIndex(([name]) => name === source);
    focusAfter.current = groups[index + 1]?.[0] ?? groups[index - 1]?.[0] ?? ADD;
    update((c) => removeKeepingFollowers(c, source, result).config);
    if (work === source) onWork(null);
  };
  const rename = (from: string, to: string) => {
    const problem = nameProblem(config, to, from);
    if (problem) return problem;
    edit((w) => ({ config: renamePalette(w.config, from, to), roles: renameRoles(w.roles, from, to, w.config.palettes[from]?.count !== undefined) }));
    if (work === from) onWork(to);
    return undefined;
  };

  const style = { "--cols": columns.map((c) => `minmax(0, ${c.cells}fr)`).join(" ") } as CSSProperties;
  return (
    <div ref={container} style={style}>
      <div className="row head">
        <span className="th">Color</span>
        <div />
        <div className="cats">
          {columns.map((column) => (
            <CategoryHead key={column.name} column={column} open={openCategory === column.name} onOpenChange={(open) => setOpenCategory(open ? column.name : null)} onRenamed={setOpenCategory} />
          ))}
        </div>
        <IconButton
          icon="plus"
          small
          label="Add a category"
          onClick={() => {
            const name = freeCategoryName(config);
            update((c) => addCategory(c, name));
            setOpenCategory(name);
          }}
        />
      </div>
      {groups.map(([source, group]) =>
        source === work ? (
          <Band
            key={source}
            source={source}
            lines={group}
            columns={columns}
            problems={problems}
            reveal={reveal === source}
            onRemove={() => remove(source)}
            onClose={() => onWork(null)}
            onSelect={open}
            onAdded={added}
            onRename={rename}
          />
        ) : (
          group.map((line) => (
            <Fragment key={line.name}>
              <LineRow line={line} problems={problems[line.name] ?? []} inWork={false} onSelect={() => open(source)} onRemove={() => remove(source)} onRename={(to) => rename(source, to)} />
              {(problems[line.name] ?? []).map((problem) => (
                <ProblemRow key={problem.key} problem={problem} />
              ))}
            </Fragment>
          ))
        ),
      )}
      <div className="row" style={{ minHeight: 56, paddingTop: 12 }}>
        <div style={{ gridColumn: "1 / 3" }}>
          <AddColor onAdded={added} />
        </div>
      </div>
    </div>
  );
}
