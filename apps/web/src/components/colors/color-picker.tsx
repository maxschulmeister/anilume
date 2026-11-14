import { useId, useState } from "react";
import { HexColorPicker } from "react-colorful";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { parseHex, typedHex } from "@/lib/hex";
import { cn } from "@/lib/utils";

interface ColorPickerProps {
  /** The color as "#rrggbb". */
  readonly value: string;
  readonly onChange: (hex: string) => void;
  readonly className?: string;
}

/** A text field for a hex value. A value with 6 digits applies at once; a value with 3 digits applies when the user leaves the field. */
export function HexField({ label, value, onChange, className }: { label: string } & ColorPickerProps) {
  const id = useId();
  // The text while the field has the focus. Null: the field shows the value.
  const [draft, setDraft] = useState<string | null>(null);
  const isInvalid = draft !== null && draft.trim() !== "" && parseHex(draft) === undefined;
  const commit = () => {
    const hex = draft === null ? undefined : parseHex(draft);
    if (hex && hex !== value) onChange(hex);
    setDraft(null);
  };
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="flex items-center gap-2">
        <Label htmlFor={id} className="shrink-0 text-xs text-muted-foreground">
          {label}
        </Label>
        <Input
          id={id}
          className="font-mono"
          spellCheck={false}
          autoComplete="off"
          value={draft ?? value}
          aria-invalid={isInvalid || undefined}
          aria-describedby={isInvalid ? `${id}-hint` : undefined}
          onChange={(event) => {
            setDraft(event.target.value);
            const hex = typedHex(event.target.value);
            if (hex) onChange(hex);
          }}
          onBlur={commit}
          // Enter applies the value. The focus stays in the field, so that it does not go to the page.
          onKeyDown={(event) => event.key === "Enter" && commit()}
        />
      </div>
      {isInvalid && (
        <p id={`${id}-hint`} className="text-xs text-negative-11">
          Enter a hex value, for example #3d63dd.
        </p>
      )}
    </div>
  );
}

/** A color area, a hue slider and a hex field. */
export function ColorPicker({ value, onChange, className }: ColorPickerProps) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <HexColorPicker color={value} onChange={onChange} className="color-picker" />
      <HexField label="Hex" value={value} onChange={onChange} />
    </div>
  );
}

interface ColorControlProps {
  /** The name of the control, for example "brand color". */
  readonly label: string;
  /** What the button shows: a hex value, "Auto" or "Follows brand". */
  readonly text: string;
  /** Some words that tell how the app selects the color. They show in a tooltip. */
  readonly hint?: string | undefined;
  /** The color of the small swatch. Undefined: an empty swatch. */
  readonly swatch: string | undefined;
  /** The color for the picker, as "#rrggbb". */
  readonly value: string;
  readonly onChange: (hex: string) => void;
  readonly onOpenChange?: (open: boolean) => void;
  readonly align?: "start" | "end";
  readonly className?: string;
}

/** A small swatch with a value. A click opens the color picker. */
export function ColorControl({ label, text, hint, swatch, value, onChange, onOpenChange, align = "end", className }: ColorControlProps) {
  const trigger = (
    <PopoverTrigger asChild>
      <Button data-color-control variant="outline" size="sm" aria-label={`${label}: ${text}`} className={cn("gap-2 pl-1.5", className)}>
        <span
          aria-hidden="true"
          className="size-4 shrink-0 rounded-sm outline -outline-offset-1 outline-black/15 dark:outline-white/15"
          style={{ background: swatch ?? "transparent" }}
        />
        <span className={cn("tabular-nums", text.startsWith("#") && "font-mono text-xs")}>{text}</span>
      </Button>
    </PopoverTrigger>
  );
  return (
    <Popover {...(onOpenChange && { onOpenChange })}>
      {hint ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent>{hint}</TooltipContent>
        </Tooltip>
      ) : (
        trigger
      )}
      <PopoverContent
        aria-label={label}
        align={align}
        className="w-60 p-3"
        // The hex field gets the focus with its text selected, so that a user can type or paste a value at once.
        onOpenAutoFocus={(event) => {
          const field = (event.currentTarget as HTMLElement).querySelector("input");
          if (!field) return;
          event.preventDefault();
          field.focus();
          field.select();
        }}
      >
        <ColorPicker value={value} onChange={onChange} />
      </PopoverContent>
    </Popover>
  );
}
