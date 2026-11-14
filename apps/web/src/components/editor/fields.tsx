import { ChevronDownIcon } from "lucide-react";
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

const labelClass = "text-xs font-medium text-muted-foreground";

interface NumberFieldProps {
  readonly label: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly isInteger?: boolean;
  /** The label is only for screen readers, when a control next to the field shows what it is. */
  readonly isLabelHidden?: boolean;
  readonly className?: string | undefined;
}

/** A number with a label. A value outside the limits is not used: the field shows it as not valid until it is corrected. */
export function NumberField({ label, value, onChange, min = -Infinity, max = Infinity, step = 1, isInteger = false, isLabelHidden = false, className }: NumberFieldProps) {
  const id = useId();
  // The text while the field has the focus. Null: the field shows the value.
  const [draft, setDraft] = useState<string | null>(null);
  const isValid = (text: string) => {
    const number = Number(text);
    return text.trim() !== "" && Number.isFinite(number) && number >= min && number <= max && (!isInteger || Number.isInteger(number));
  };
  const isInvalid = draft !== null && !isValid(draft);
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <Label htmlFor={id} className={cn(labelClass, isLabelHidden && "sr-only")}>
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        className="tabular-nums"
        value={draft ?? String(value)}
        min={Number.isFinite(min) ? min : undefined}
        max={Number.isFinite(max) ? max : undefined}
        step={step}
        aria-invalid={isInvalid || undefined}
        aria-describedby={isInvalid ? `${id}-hint` : undefined}
        onChange={(event) => {
          setDraft(event.target.value);
          if (isValid(event.target.value)) onChange(Number(event.target.value));
        }}
        onBlur={() => setDraft(null)}
      />
      {isInvalid && (
        <p id={`${id}-hint`} className="text-xs text-negative-11">
          {isInteger ? "Enter a whole number" : "Enter a number"}
          {Number.isFinite(min) && Number.isFinite(max) ? ` from ${min} to ${max}.` : Number.isFinite(min) ? ` of ${min} or more.` : "."}
        </p>
      )}
    </div>
  );
}

interface NameFieldProps {
  readonly name: string;
  /** Why a new name is not possible, as an instruction. Undefined when the name is good. */
  readonly problemOf: (name: string) => string | undefined;
  readonly onRename: (name: string) => void;
}

/** The name of a palette or a category. A new name applies when the field loses the focus, or with Enter. */
export function NameField({ name, problemOf, onRename }: NameFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const problem = draft === null || draft === name ? undefined : problemOf(draft);
  const commit = () => {
    if (draft !== null && draft !== name && !problem) onRename(draft);
    setDraft(null);
  };
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className={labelClass}>
        Name
      </Label>
      <Input
        id={id}
        spellCheck={false}
        autoComplete="off"
        value={draft ?? name}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      />
      {problem && (
        <p id={`${id}-problem`} className="text-xs text-negative-11">
          {problem}
        </p>
      )}
    </div>
  );
}

interface SwitchFieldProps {
  readonly label: string;
  /** One line of help below the label. */
  readonly help?: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}

/** A switch with its label. The full row is the target. */
export function SwitchField({ label, help, checked, onChange }: SwitchFieldProps) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex min-h-8 cursor-pointer items-center justify-between gap-4">
      <span className="flex flex-col">
        <span className="text-sm">{label}</span>
        {help && (
          <span id={`${id}-help`} className="text-xs text-pretty text-muted-foreground">
            {help}
          </span>
        )}
      </span>
      <Switch id={id} checked={checked} onCheckedChange={onChange} aria-describedby={help ? `${id}-help` : undefined} />
    </label>
  );
}

interface OptionFieldProps<T extends string> {
  readonly label: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string; readonly isDisabled?: boolean }[];
  readonly onChange: (value: T) => void;
  readonly isDisabled?: boolean;
  readonly className?: string | undefined;
}

/** A choice from a short list, with a label. */
export function OptionField<T extends string>({ label, value, options, onChange, isDisabled = false, className }: OptionFieldProps<T>) {
  const id = useId();
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <Label htmlFor={id} className={labelClass}>
        {label}
      </Label>
      <div className="relative">
        <select
          id={id}
          value={value}
          disabled={isDisabled}
          onChange={(event) => onChange(event.target.value as T)}
          className={cn(
            "h-8 w-full min-w-0 appearance-none rounded-lg border border-input bg-transparent py-1 pr-7 pl-2.5",
            "text-base md:text-sm",
            "transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
          )}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.isDisabled}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-muted-foreground" />
      </div>
    </div>
  );
}
