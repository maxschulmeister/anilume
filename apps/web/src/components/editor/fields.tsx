import { ChevronDownIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/** A group of controls with a heading. */
export function Section({ title, description, action, children }: { title: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          {description && <p className="text-[0.8125rem] leading-snug text-pretty text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const labelClass = "text-xs font-medium text-muted-foreground";

interface NumberFieldProps {
  readonly label: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly isInteger?: boolean;
  readonly className?: string | undefined;
}

/** A number with a label. A value outside the limits is not used: the field shows it as not valid until it is corrected. */
export function NumberField({ label, value, onChange, min = -Infinity, max = Infinity, step = 1, isInteger = false, className }: NumberFieldProps) {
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
      <Label htmlFor={id} className={labelClass}>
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
  /** What the name is used for. */
  readonly hint?: (name: string) => string;
  readonly onRename: (name: string) => void;
}

/** The name of a palette or a category. A new name applies when the field loses the focus, or with Enter. */
export function NameField({ name, problemOf, hint, onRename }: NameFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const problem = draft === null || draft === name ? undefined : problemOf(draft);
  const text = problem ?? hint?.(draft ?? name);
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
        aria-describedby={text ? `${id}-hint` : undefined}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      />
      {text && (
        <p id={`${id}-hint`} className={problem ? "text-xs text-negative-11" : "text-xs text-muted-foreground"}>
          {text}
        </p>
      )}
    </div>
  );
}

const isCssColor = (text: string) => text.trim() !== "" && CSS.supports("color", text.trim());
const isHex = (text: string) => /^#[0-9a-f]{6}$/i.test(text);

interface ColorFieldProps {
  readonly label: string;
  /** The color in the config. Undefined: the field is empty and shows the placeholder. */
  readonly value: string | undefined;
  /** The color as sRGB hex, for the color picker, when `value` is not hex. */
  readonly hex?: string | undefined;
  readonly onChange: (color: string) => void;
  readonly placeholder?: string;
  readonly className?: string | undefined;
}

/** A color with a label: a color picker, and a text field for any opaque CSS color. */
export function ColorField({ label, value, hex, onChange, placeholder = "#3d63dd", className }: ColorFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const isInvalid = draft !== null && draft.trim() !== "" && !isCssColor(draft);
  const picked = value !== undefined && isHex(value) ? value : hex !== undefined && isHex(hex) ? hex : isHex(placeholder) ? placeholder : "#000000";
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <Label htmlFor={id} className={labelClass}>
        {label}
      </Label>
      <div className="flex gap-2">
        <input
          type="color"
          aria-label={`${label}: color picker`}
          className="size-8 shrink-0 cursor-pointer rounded-lg border border-input bg-transparent p-0.5 [&::-moz-color-swatch]:rounded-md [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
          value={picked.toLowerCase()}
          onChange={(event) => onChange(event.target.value)}
        />
        <Input
          id={id}
          className="font-mono"
          spellCheck={false}
          autoComplete="off"
          placeholder={placeholder}
          value={draft ?? value ?? ""}
          aria-invalid={isInvalid || undefined}
          aria-describedby={isInvalid ? `${id}-hint` : undefined}
          onChange={(event) => {
            setDraft(event.target.value);
            if (isCssColor(event.target.value)) onChange(event.target.value.trim());
          }}
          onBlur={() => setDraft(null)}
        />
      </div>
      {isInvalid && (
        <p id={`${id}-hint`} className="text-xs text-negative-11">
          Enter a CSS color, for example #3d63dd or oklch(0.6 0.2 260).
        </p>
      )}
    </div>
  );
}

/** A switch with its label and a description. The full row is the target. */
export function SwitchField({ label, description, checked, onChange }: { label: string; description?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start justify-between gap-4">
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-medium">{label}</span>
        {description && <span className="text-[0.8125rem] leading-snug text-pretty text-muted-foreground">{description}</span>}
      </span>
      <Switch id={id} className="mt-0.5" checked={checked} onCheckedChange={onChange} />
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
