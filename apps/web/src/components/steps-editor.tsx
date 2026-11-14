import type { Category, ContrastModel } from "@color/engine";
import { PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { useApp } from "@/components/app-context";
import { NameField, NumberField, OptionField, SwitchField } from "@/components/editor/fields";
import { Ladder } from "@/components/editor/ladder";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LADDER_STEPS } from "@/lib/defaults";
import {
  addCategory,
  addLimit,
  categoriesOf,
  categoryNameProblem,
  moveCategory,
  removeCategory,
  removeLimit,
  renameCategory,
  setDistance,
  setSteps,
  setStrict,
  shapeOf,
  updateLimit,
} from "@/lib/edits";

const modelOptions: readonly { value: ContrastModel; label: string }[] = [
  { value: "wcag", label: "WCAG 2" },
  { value: "apca", label: "APCA" },
];

function Limits({ name, category }: { name: string; category: Category }) {
  const { config, update } = useApp();
  const against = [
    { value: "page", label: "Background" },
    ...Object.keys(categoriesOf(config))
      .filter((other) => other !== name)
      .map((other) => ({ value: other, label: other })),
  ];
  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-xs font-medium">Contrast targets</h4>
      {category.limits?.map((limit, index) => (
        <div key={index} role="group" aria-label={`Contrast target ${index + 1} of ${name}`} className="flex flex-wrap items-end gap-2">
          <OptionField label="Against" className="min-w-40 flex-1" value={limit.against} options={against} onChange={(value) => update((c) => updateLimit(c, name, index, { against: value }))} />
          <NumberField
            label="Target"
            className="w-20"
            value={limit.min}
            min={0}
            max={limit.model === "apca" ? 108 : 21}
            step={limit.model === "apca" ? 5 : 0.5}
            onChange={(min) => update((c) => updateLimit(c, name, index, { min }), `limit:${name}:${index}`)}
          />
          <OptionField label="Model" className="w-28" value={limit.model ?? "wcag"} options={modelOptions} onChange={(model) => update((c) => updateLimit(c, name, index, { model }))} />
          <Button variant="ghost" size="icon" aria-label={`Remove contrast target ${index + 1} of ${name}`} onClick={() => update((c) => removeLimit(c, name, index))}>
            <XIcon aria-hidden="true" />
          </Button>
        </div>
      ))}
      <Button variant="outline" size="sm" className="self-start" onClick={() => update((c) => addLimit(c, name))}>
        <PlusIcon aria-hidden="true" />
        Add target
      </Button>
    </div>
  );
}

function CategoryDetails({ name, category, onRenamed }: { name: string; category: Category; onRenamed: (name: string) => void }) {
  const { config, update } = useApp();
  // While a field has the focus, each typed value pushes from the category as it was when the field got the focus.
  const before = useRef<Category | null>(null);
  const move = (part: "start" | "main" | "end") => (position: number) =>
    update((c) => moveCategory(c, name, part, position, before.current ?? undefined), `ladder:${name}:${part}`);
  const position = { min: 1, max: LADDER_STEPS, step: 0.5 };
  return (
    <div className="flex flex-col gap-4 rounded-xl bg-muted/60 p-3">
      <h3 className="sr-only">Group {name}</h3>
      <NameField
        name={name}
        problemOf={(draft) => categoryNameProblem(config, draft)}
        onRename={(to) => {
          update((c) => renameCategory(c, name, to));
          onRenamed(to);
        }}
      />
      <div className="grid grid-cols-4 gap-2" onFocus={() => (before.current = category)} onBlur={() => (before.current = null)}>
        <NumberField label="Start" value={category.range[0]} onChange={move("start")} {...position} />
        <NumberField label="Main step" value={category.main} onChange={move("main")} {...position} />
        <NumberField label="End" value={category.range[1]} onChange={move("end")} {...position} />
        <NumberField label="Steps" value={shapeOf(config)[name] ?? 0} min={0} max={24} isInteger onChange={(count) => update((c) => setSteps(c, name, count), `steps:${name}`)} />
      </div>
      <Limits name={name} category={category} />
      {Object.keys(categoriesOf(config)).length > 1 && (
        <Button variant="destructive" size="sm" className="self-start text-negative-11" onClick={() => update((c) => removeCategory(c, name))}>
          <Trash2Icon aria-hidden="true" />
          Remove group
        </Button>
      )}
    </div>
  );
}

function AddCategory({ onAdded }: { onAdded: (name: string) => void }) {
  const { config, update } = useApp();
  const id = useId();
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string>();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = categoryNameProblem(config, name);
    setProblem(found);
    if (found) return;
    update((c) => addCategory(c, name));
    onAdded(name);
    setName("");
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-1" noValidate>
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        New group
      </Label>
      <div className="flex gap-2">
        <Input
          id={id}
          value={name}
          spellCheck={false}
          autoComplete="off"
          placeholder="hover"
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-problem` : undefined}
          onChange={(event) => {
            setName(event.target.value);
            setProblem(undefined);
          }}
        />
        <Button type="submit" variant="outline">
          <PlusIcon aria-hidden="true" />
          Add group
        </Button>
      </div>
      {problem && (
        <p id={`${id}-problem`} className="text-xs text-negative-11">
          {problem}
        </p>
      )}
    </form>
  );
}

/** Minimum difference and fail on low contrast. */
function Checks() {
  const { config, update } = useApp();
  return (
    <div className="flex flex-col gap-4 border-t pt-4">
      <NumberField
        label="Minimum difference"
        className="w-40"
        value={config.distance?.minimum ?? 10}
        min={0}
        max={100}
        onChange={(minimum) => update((c) => setDistance(c, { minimum: minimum === 10 ? undefined : minimum }), "distance")}
      />
      <SwitchField label="Fail on low contrast" checked={config.strict ?? false} onChange={(strict) => update((c) => setStrict(c, strict))} />
    </div>
  );
}

interface StepsEditorProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** The control that gets the focus when the dialog closes. */
  readonly returnFocus: RefObject<HTMLElement | null>;
}

/** The shared steps of all colors: each group of steps on the scale, its details, and the checks. */
export function StepsEditor({ open, onOpenChange, returnFocus }: StepsEditorProps) {
  const { config } = useApp();
  const categories = categoriesOf(config);
  const [selected, setSelected] = useState<string | null>("text");
  const current = selected !== null && categories[selected] ? selected : (Object.keys(categories)[0] ?? null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto sm:max-w-2xl"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocus.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Steps</DialogTitle>
          <DialogDescription>Each group is a range of positions on the scale. Drag its ends or its main step.</DialogDescription>
        </DialogHeader>
        <Ladder selected={current} onSelect={setSelected} />
        {current !== null && <CategoryDetails name={current} category={categories[current]!} onRenamed={setSelected} />}
        <AddCategory onAdded={setSelected} />
        <Checks />
      </DialogContent>
    </Dialog>
  );
}
