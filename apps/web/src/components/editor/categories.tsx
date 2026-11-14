import type { Category, ContrastModel } from "@color/engine";
import { PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { useApp } from "@/components/app-context";
import { Button } from "@/components/ui/button";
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
  setSteps,
  shapeOf,
  updateLimit,
} from "@/lib/edits";
import { NameField, NumberField, OptionField, Section } from "./fields";
import { Ladder } from "./ladder";

const modelOptions: readonly { value: ContrastModel; label: string }[] = [
  { value: "wcag", label: "WCAG 2" },
  { value: "apca", label: "APCA" },
];

function Limits({ name, category }: { name: string; category: Category }) {
  const { config, update } = useApp();
  const against = [
    { value: "page", label: "Page background" },
    ...Object.keys(categoriesOf(config))
      .filter((other) => other !== name)
      .map((other) => ({ value: other, label: other })),
  ];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-0.5">
        <h4 className="text-xs font-medium">Contrast limits</h4>
        <p className="text-xs leading-snug text-pretty text-muted-foreground">
          {category.limits?.length
            ? "The engine moves a step that is below a limit, and tells you."
            : "This category has no limits. Its steps stay on the ladder."}
        </p>
      </div>
      {category.limits?.map((limit, index) => (
        <div key={index} role="group" aria-label={`Limit ${index + 1} of ${name}`} className="grid grid-cols-[1fr_4.5rem_5.5rem_auto] items-end gap-2">
          <OptionField label="Against" value={limit.against} options={against} onChange={(value) => update((c) => updateLimit(c, name, index, { against: value }))} />
          <NumberField
            label="Minimum"
            value={limit.min}
            min={0}
            max={limit.model === "apca" ? 108 : 21}
            step={limit.model === "apca" ? 5 : 0.5}
            onChange={(min) => update((c) => updateLimit(c, name, index, { min }), `limit:${name}:${index}`)}
          />
          <OptionField label="Model" value={limit.model ?? "wcag"} options={modelOptions} onChange={(model) => update((c) => updateLimit(c, name, index, { model }))} />
          <Button variant="ghost" size="icon" aria-label={`Remove limit ${index + 1} of ${name}`} onClick={() => update((c) => removeLimit(c, name, index))}>
            <XIcon aria-hidden="true" />
          </Button>
        </div>
      ))}
      <Button variant="outline" size="sm" className="self-start" onClick={() => update((c) => addLimit(c, name))}>
        <PlusIcon aria-hidden="true" />
        Add limit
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
      <h3 className="sr-only">Category {name}</h3>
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
        <NumberField label="Main point" value={category.main} onChange={move("main")} {...position} />
        <NumberField label="End" value={category.range[1]} onChange={move("end")} {...position} />
        <NumberField label="Steps" value={shapeOf(config)[name] ?? 0} min={0} max={24} isInteger onChange={(count) => update((c) => setSteps(c, name, count), `steps:${name}`)} />
      </div>
      <p className="-mt-2 text-xs leading-snug text-pretty text-muted-foreground">
        One step is at the main point. More steps spread from the start to the end of the range.
      </p>
      <Limits name={name} category={category} />
      {Object.keys(categoriesOf(config)).length > 1 && (
        <Button variant="destructive" size="sm" className="self-start text-negative-11" onClick={() => update((c) => removeCategory(c, name))}>
          <Trash2Icon aria-hidden="true" />
          Remove category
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
        New category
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
          Add category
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

/** The categories on the ladder, and the details of the selected one. */
export function Categories() {
  const { config } = useApp();
  const categories = categoriesOf(config);
  const [selected, setSelected] = useState<string | null>("text");
  const current = selected !== null && categories[selected] ? selected : (Object.keys(categories)[0] ?? null);
  const total = Object.entries(shapeOf(config)).reduce((sum, [name, count]) => sum + (categories[name] ? count : 0), 0);

  return (
    <Section
      title="Steps and categories"
      description={`A category is a range on the ladder with a main point. Drag the ends of a range or its main point, or use the arrow keys. The palettes have ${total} steps.`}
    >
      <Ladder selected={current} onSelect={setSelected} />
      {current !== null && <CategoryDetails key={current} name={current} category={categories[current]!} onRenamed={setSelected} />}
      <AddCategory onAdded={setSelected} />
    </Section>
  );
}
