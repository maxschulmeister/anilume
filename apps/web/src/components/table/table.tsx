import { applyFix, type Solid } from "@color/engine";
import { DropdownMenu, Popover } from "radix-ui";
import { Fragment, useEffect, useMemo, useState, type CSSProperties } from "react";
import { useApp } from "@/components/app-context";
import { Icon, IconButton } from "@/components/parts";
import { CategoryHead } from "@/components/table/category-head";
import { ColorField, Span, ValueField } from "@/components/table/fields";
import { HueStrip } from "@/components/table/hue-strip";
import { formatRule, parseRule, summaryOf } from "@/lib/constraints";
import {
  addCategory,
  addHueRange,
  addPreset,
  canHaveColors,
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
  setPaletteSteps,
  toColor,
  type Preset,
} from "@/lib/edits";
import { renameRoles } from "@/lib/roles";
import { columnsOf, hexOf, linesOf, problemsOf, type Cell, type Column, type Line, type Problem } from "@/lib/table";

const MAX_STEPS = 6;
const MAX_COLORS = 12;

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
              style={{ background: cell.color }}
              title={`Step ${cell.number}: ${cell.hex}${cell.label ? `, ${cell.label}${cell.label.startsWith("Lc") ? "" : ":1"} on the page` : ""}`}
            >
              {cell.label && <span>{cell.label}</span>}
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
  readonly onRemove: () => void;
  readonly onRename: (to: string) => string | undefined;
}

/** One color: the name, the color field, the steps and the remove button. */
function LineRow({ line, problems, inWork, onSelect, onRemove, onRename }: LineProps) {
  const { config, update } = useApp();
  const palette = config.palettes[line.source];
  const marked = new Set(problems.flatMap((p) => (p.step === undefined ? [] : [p.step])));
  const summary = palette ? summaryOf(palette) : "";
  return (
    <div
      className="row line"
      onClick={(event) => {
        if (!inWork && !(event.target as HTMLElement).closest("input, button:not(.nm), [role=dialog]")) onSelect();
      }}
    >
      <div>
        {line.isFirst &&
          (inWork ? (
            <div className="nm">
              <ValueFieldName value={line.source} onRename={onRename} />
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
      <div>{line.isFirst && <IconButton icon="x" small label={`Remove ${line.source}`} className="rm" onClick={onRemove} />}</div>
    </div>
  );
}

/** The name of the color in work, as a field. */
function ValueFieldName({ value, onRename }: { value: string; onRename: (to: string) => string | undefined }) {
  const [text, setText] = useState(value);
  const [message, setMessage] = useState<string>();
  useEffect(() => setText(value), [value]);
  const apply = () => setMessage(text === value ? undefined : onRename(text.trim()));
  return (
    <span style={{ position: "relative", width: "100%" }}>
      <input
        className="nm-in"
        aria-label="Name"
        value={text}
        spellCheck={false}
        autoComplete="off"
        aria-invalid={message !== undefined}
        onChange={(event) => setText(event.target.value)}
        onBlur={apply}
        onKeyDown={(event) => {
          if (event.key === "Enter") apply();
          if (event.key === "Escape") {
            setText(value);
            setMessage(undefined);
          }
        }}
      />
      {message && (
        <span role="alert" className="err" style={{ top: 20 }}>
          {message}
        </span>
      )}
    </span>
  );
}

function ProblemRow({ problem }: { problem: Problem }) {
  const { update } = useApp();
  return (
    <div className="row prob">
      <div />
      <div />
      <div className="pl">
        <Icon name="alert" size={13} />
        <span>{problem.message}</span>
        {problem.fixes.map((fix, i) => (
          <button key={fix.label} type="button" className={`btn xs${i === 0 ? " first" : ""}`} onClick={() => update((c) => applyFix(c, fix.fix))}>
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
        <DropdownMenu.Content className="menu" sideOffset={4} align="start">
          <DropdownMenu.RadioGroup value={isOwn ? String(value) : "shared"} onValueChange={(next) => set(next === "shared" ? undefined : Number(next))}>
            <DropdownMenu.RadioItem value="shared">
              Shared<small>{column.count}</small>
            </DropdownMenu.RadioItem>
            <div className="sep" />
            {Array.from({ length: MAX_STEPS + 1 }, (_, n) => (
              <DropdownMenu.RadioItem key={n} value={String(n)}>
                {n === 0 ? "0 · no steps" : n === 1 ? "1 step" : `${n} steps`}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Adds a hue range to include or to exclude. */
function AddRange({ onAdd }: { onAdd: (kind: "include" | "exclude", range: [number, number]) => void }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"include" | "exclude">("exclude");
  const [from, setFrom] = useState("15");
  const [to, setTo] = useState("45");
  const a = Number(from);
  const b = Number(to);
  const valid = from.trim() !== "" && to.trim() !== "" && [a, b].every((v) => Number.isFinite(v) && v >= 0 && v <= 360) && a !== b;
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <IconButton icon="plus" outline label="Add a hue range" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="pop"
          style={{ width: 240 }}
          sideOffset={6}
          align="end"
          aria-label="Add a hue range"
          onKeyDown={(event) => {
            if (event.key === "Enter" && valid) {
              onAdd(kind, [a, b]);
              setOpen(false);
            }
          }}
        >
          <div className="seg" role="radiogroup" aria-label="Kind of range">
            {(["include", "exclude"] as const).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} style={{ flex: 1 }} onClick={() => setKind(k)}>
                {k === "include" ? "Only these hues" : "Not these hues"}
              </button>
            ))}
          </div>
          <div className="pr">
            <div className="in">
              <label htmlFor="range-from">From</label>
              <input id="range-from" inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="in">
              <label htmlFor="range-to">To</label>
              <input id="range-to" inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>
          <p className="hint">Degrees from 0 to 360. A range can go past 360, for example from 330 to 30.</p>
          <button
            type="button"
            className="btn primary"
            style={{ justifyContent: "center" }}
            disabled={!valid}
            onClick={() => {
              onAdd(kind, [a, b]);
              setOpen(false);
            }}
          >
            Add range
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The color in work: its rows and its constraints. Each control fills whole columns, so that it aligns with the steps. */
function Band({ source, lines, columns, problems, onClose, onSelect, onRename }: {
  source: string;
  lines: readonly Line[];
  columns: readonly Column[];
  problems: Record<string, Problem[]>;
  onClose: () => void;
  onSelect: (name: string) => void;
  onRename: (from: string, to: string) => string | undefined;
}) {
  const { config, update, result } = useApp();
  const palette = config.palettes[source];
  const members = result?.palettes.filter((p) => p.source === source) ?? [];
  const solid: Solid | undefined = palette?.color !== undefined ? members[0]?.solid : undefined;
  if (!palette) return null;
  const n = columns.length;
  const hue = palette.hue;
  const marker = palette.color !== undefined || hue?.rule === "fix" || hue?.rule === "relate" ? members[0]?.solid.h : undefined;
  const dots = marker === undefined ? lines.flatMap((line, i) => (members[i] && line.hex ? [{ hue: members[i].solid.h, color: line.hex }] : [])) : [];
  const count = palette.count ?? 1;

  const field = (property: "hue" | "chroma" | "lightness", label: string) => {
    const rule = palette[property];
    const value = formatRule(property, rule, solid);
    return (
      <ValueField
        label={label}
        value={value}
        quiet={value === "Auto"}
        placeholder="Auto"
        commit={(text) => {
          const parsed = parseRule(property, text === "Auto" ? "" : text, config, source, rule);
          if (!parsed.ok) return parsed.message;
          update((c) => setConstraint(c, source, property, parsed.rule, solid));
          return undefined;
        }}
      />
    );
  };

  // Where the controls go: the hue strip over the light columns, its value over the last two;
  // saturation, lightness and the number of colors in order.
  const strip = n >= 3 ? [1, n - 2] : [1, 1];
  const hueValue = n >= 3 ? [n - 1, n] : [Math.min(2, n), n];
  const sat = n >= 4 ? [1, 2] : [1, 1];
  const light = n >= 3 ? [sat[1]! + 1, n - 1] : [Math.min(2, n), Math.min(2, n)];
  const colors = n >= 3 ? [n, n] : [1, n];

  return (
    <div className="work" aria-label={`Constraints of ${source}`} role="group">
      {lines.map((line) => (
        <Fragment key={line.name}>
          <LineRow line={line} problems={problems[line.name] ?? []} inWork onSelect={() => onSelect(source)} onRemove={onClose} onRename={(to) => onRename(source, to)} />
          {(problems[line.name] ?? []).map((problem) => (
            <ProblemRow key={problem.key} problem={problem} />
          ))}
        </Fragment>
      ))}
      <div className="row det">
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
        <div />
        <span className="dl">Hue</span>
        <div className="cats">
          <Span from={strip[0]!} to={strip[1]!}>
            <HueStrip rule={hue} value={marker} dots={dots} onRemoveExclude={(index) => update((c) => removeExclude(c, source, index))} />
          </Span>
          <Span from={hueValue[0]!} to={hueValue[1]!}>
            <div className="hue-val">
              {field("hue", "Hue")}
              <AddRange onAdd={(kind, range) => update((c) => addHueRange(c, source, kind, range, solid))} />
            </div>
          </Span>
        </div>
        <div />
      </div>
      <div className="row det vals">
        <div>
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              const next = duplicatePalette(config, source);
              update(() => next.config);
              onSelect(next.name);
            }}
          >
            <Icon name="copy" size={14} />
            Duplicate
          </button>
        </div>
        <span className="dl">Color</span>
        <div className="cats">
          <Span from={sat[0]!} to={sat[1]!}>
            {field("chroma", "Saturation")}
          </Span>
          <Span from={light[0]!} to={light[1]!}>
            {field("lightness", "Lightness")}
          </Span>
          <Span from={colors[0]!} to={colors[1]!}>
            <div className="stepper" role="group" aria-label="Number of colors">
              <button type="button" aria-label="One color less" disabled={count <= 1} onClick={() => update((c) => setColors(c, source, count - 1, solid))}>
                <Icon name="minus" size={11} />
              </button>
              <span aria-live="polite">{count === 1 ? "1 color" : `${count} colors`}</span>
              <button
                type="button"
                aria-label="One color more"
                title={canHaveColors(config, source) ? undefined : "Other colors follow this color. A color that others follow has one color."}
                disabled={count >= MAX_COLORS || !canHaveColors(config, source)}
                onClick={() => update((c) => setColors(c, source, count + 1, solid))}
              >
                <Icon name="plus" size={11} />
              </button>
            </div>
          </Span>
        </div>
        <div />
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
  const { config, result, update } = useApp();
  // The note and the swatch of each starting value come from the color it makes:
  // the color of a row with the same constraints, else a color of its hue range.
  const solidOf = (source: string) => result?.palettes.filter((p) => p.source === source).map(hexOf) ?? [];
  const items = presets.map((preset) => {
    const added = addPreset(config, preset);
    const palette = added.config.palettes[added.name]!;
    const hue = palette.hue;
    const same = Object.keys(config.palettes).find((name) => JSON.stringify(config.palettes[name]) === JSON.stringify(palette));
    const counted = preset === "distinct" ? (same ?? Object.keys(config.palettes).find((name) => config.palettes[name]!.count !== undefined)) : same;
    const colors = counted ? solidOf(counted) : [];
    const middle = hue?.rule === "spread" && hue.range ? (hue.range[0] + ((hue.range[1] - hue.range[0] + 360) % 360) / 2) % 360 : undefined;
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
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" className="btn bordered">
          <Icon name="plus" size={14} />
          Color
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" style={{ width: 240 }} sideOffset={6} align="start">
          {items.map(({ preset, note, swatch }) => (
            <DropdownMenu.Item
              key={preset}
              onSelect={() => {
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

  const remove = (source: string) => {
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
    <div style={style}>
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
          <Band key={source} source={source} lines={group} columns={columns} problems={problems} onClose={() => remove(source)} onSelect={onWork} onRename={rename} />
        ) : (
          group.map((line) => (
            <Fragment key={line.name}>
              <LineRow line={line} problems={problems[line.name] ?? []} inWork={false} onSelect={() => onWork(source)} onRemove={() => remove(source)} onRename={(to) => rename(source, to)} />
              {(problems[line.name] ?? []).map((problem) => (
                <ProblemRow key={problem.key} problem={problem} />
              ))}
            </Fragment>
          ))
        ),
      )}
      <div className="row" style={{ minHeight: 56, paddingTop: 12 }}>
        <div style={{ gridColumn: "1 / 3" }}>
          <AddColor onAdded={onWork} />
        </div>
      </div>
    </div>
  );
}
