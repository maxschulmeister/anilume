import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export interface ChoiceOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly isDisabled?: boolean;
  /** Some words that tell what the option does. They show in a tooltip. */
  readonly hint?: string;
}

interface ChoiceProps<T extends string> {
  readonly label: string;
  /** The selected option. Undefined: no option is selected, because the config is not equal to an option. */
  readonly value: T | undefined;
  readonly options: readonly ChoiceOption<T>[];
  readonly onChange: (value: T) => void;
  readonly ref?: React.Ref<HTMLDivElement>;
}

/** One choice from some options, as a row of buttons. */
export function Choice<T extends string>({ label, value, options, onChange, ref }: ChoiceProps<T>) {
  return (
    <ToggleGroup
      ref={ref}
      type="single"
      variant="outline"
      size="sm"
      spacing={0}
      aria-label={label}
      value={value ?? ""}
      // A click on the selected option keeps it.
      onValueChange={(next) => next && onChange(next as T)}
    >
      {options.map((option) =>
        option.hint ? (
          <Tooltip key={option.value}>
            {/* The item is the outer part, so that its state ("on") is the state of the button, not the state of the tooltip. */}
            <ToggleGroupItem value={option.value} disabled={option.isDisabled} asChild>
              <TooltipTrigger>{option.label}</TooltipTrigger>
            </ToggleGroupItem>
            <TooltipContent>{option.hint}</TooltipContent>
          </Tooltip>
        ) : (
          <ToggleGroupItem key={option.value} value={option.value} disabled={option.isDisabled}>
            {option.label}
          </ToggleGroupItem>
        ),
      )}
    </ToggleGroup>
  );
}
