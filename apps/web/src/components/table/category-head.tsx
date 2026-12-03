import type { ContrastModel, Limit } from "@color/engine";
import { Popover } from "radix-ui";
import { useEffect, useState } from "react";
import { useApp } from "@/components/app-context";
import { Icon, Select, Tip } from "@/components/parts";
import { ContrastSlider } from "@/components/table/contrast-slider";
import { ValueField } from "@/components/table/fields";
import { convertTarget } from "@/lib/contrast-target";
import { LADDER_STEPS, MAX_STEPS } from "@/lib/defaults";
import { addLimit, categoriesOf, categoryNameProblem, moveCategory, removeCategory, removeLimit, renameCategory, setSteps, updateLimit } from "@/lib/edits";
import type { Column } from "@/lib/table";

/** A number from 1 to 12 on the ladder, in steps of 0.5. */
function ladderValue(text: string): number | string {
  const value = Number(text.trim());
  if (!Number.isFinite(value) || text.trim() === "") return "Type a number from 1 to 12.";
  if (value < 1 || value > LADDER_STEPS) return "Use a step from 1 to 12.";
  return Math.round(value * 2) / 2;
}

/** The contrast target of a category: the first limit. */
function TargetFields({ name, limit }: { name: string; limit: Limit | undefined }) {
  const { config, update } = useApp();
  const others = Object.keys(categoriesOf(config)).filter((c) => c !== name);
  if (!limit)
    return (
      <button type="button" className="btn bordered" style={{ alignSelf: "flex-start" }} onClick={() => update((c) => addLimit(c, name))}>
        <Icon name="plus" size={14} />
        Contrast target
      </button>
    );
  const model = limit.model ?? "wcag";
  /** An edit of the value from the slider. The changes of one drag are one undo step; the changes of the keys join when they are fast. */
  const setMin = (min: number, drag?: number) =>
    update((c) => updateLimit(c, name, 0, { min }), drag === undefined ? `target:${name}` : `target:${name}:${drag}`, drag !== undefined);
  return (
    <>
      <div className="pr">
        <Select
          aria-label="Contrast model"
          className="fill"
          value={model}
          // The value keeps its place between the levels.
          onChange={(event) => {
            const to = event.target.value as ContrastModel;
            update((c) => updateLimit(c, name, 0, { model: to, min: convertTarget(limit.min, model, to) }));
          }}
        >
          <option value="wcag">WCAG</option>
          <option value="apca">APCA</option>
        </Select>
        <ValueField
          label="Min"
          value={String(limit.min)}
          commit={(text) => {
            const value = Number(text.trim());
            if (!Number.isFinite(value) || value < 0 || text.trim() === "") return "Type a number of 0 or more.";
            update((c) => updateLimit(c, name, 0, { min: value }));
            return undefined;
          }}
        />
      </div>
      <ContrastSlider model={model} value={limit.min} onValue={setMin} />
      <div className="pr">
        <Select aria-label="Measured on" className="fill" value={limit.against} onChange={(event) => update((c) => updateLimit(c, name, 0, { against: event.target.value }))}>
          <option value="page">on page</option>
          <option value="light text">on light text</option>
          <option value="dark text">on dark text</option>
          {others.map((other) => (
            <option key={other} value={other}>
              on {other}
            </option>
          ))}
        </Select>
        <button type="button" className="ib" aria-label="Remove the contrast target" onClick={() => update((c) => removeLimit(c, name, 0))}>
          <Icon name="trash" size={13} />
        </button>
      </div>
    </>
  );
}

/** A category in the header: its shared number of steps (a hover shows − and +) and its name, which opens its settings. */
export function CategoryHead({ column, open, onOpenChange, onRenamed }: { column: Column; open: boolean; onOpenChange: (open: boolean) => void; onRenamed: (name: string) => void }) {
  const { config, update, edit } = useApp();
  const { name } = column;
  const category = categoriesOf(config)[name];
  const [message, setMessage] = useState<string>();
  useEffect(() => {
    setMessage(undefined);
  }, [open]);
  if (!category) return null;
  const move = (part: "start" | "main" | "end") => (text: string) => {
    const value = ladderValue(text);
    if (typeof value === "string") return value;
    update((c) => moveCategory(c, name, part, value));
    return undefined;
  };
  return (
    <div className="ch">
      {/* tabIndex -1: a tap on the count gives it the focus, so − and + show also without a hover. */}
      <div className="count" role="group" aria-label={`Steps in ${name}`} tabIndex={-1}>
        <span aria-live="polite">{column.count}</span>
        <button type="button" aria-label={`One step less in ${name}`} disabled={column.count <= 0} onClick={() => update((c) => setSteps(c, name, column.count - 1))}>
          <Icon name="minus" size={11} />
        </button>
        <button type="button" aria-label={`One step more in ${name}`} disabled={column.count >= MAX_STEPS} onClick={() => update((c) => setSteps(c, name, column.count + 1))}>
          <Icon name="plus" size={11} />
        </button>
      </div>
      <Popover.Root open={open} onOpenChange={onOpenChange}>
        <Tip label={`${name}: steps ${column.range[0]}–${column.range[1]}`}>
          <Popover.Trigger asChild>
            <button type="button" className="cname">
              {name}
            </button>
          </Popover.Trigger>
        </Tip>
        <Popover.Portal>
          <Popover.Content className="pop" collisionPadding={8} style={{ width: 288 }} sideOffset={8} align="start" aria-label={`Category ${name}`}>
            <ValueField
              label="Name"
              value={name}
              commit={(text) => {
                const to = text.trim();
                if (to === name) return undefined;
                const problem = categoryNameProblem(config, to);
                if (problem) return problem;
                edit((w) => ({ ...w, config: renameCategory(w.config, name, to) }));
                // The popover stays open on the new name.
                onRenamed(to);
                return undefined;
              }}
            />
            {message && <p className="msg">{message}</p>}
            <h3>Lightness range</h3>
            <div className="pr">
              <ValueField label="From" value={String(category.range[0])} commit={move("start")} />
              <ValueField label="To" value={String(category.range[1])} commit={move("end")} />
            </div>
            <ValueField label="Main step" value={String(category.main)} commit={move("main")} />
            <h3>Contrast target</h3>
            <TargetFields name={name} limit={category.limits?.[0]} />
            <button
              type="button"
              className="btn ghost"
              style={{ alignSelf: "flex-start", marginLeft: -10 }}
              onClick={() => {
                if (Object.keys(categoriesOf(config)).length <= 1) return setMessage("A theme needs one category or more.");
                onOpenChange(false);
                update((c) => removeCategory(c, name));
              }}
            >
              <Icon name="trash" size={14} />
              Remove category
            </button>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
