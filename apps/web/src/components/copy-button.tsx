import { CheckIcon, CopyIcon, type LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { useCopy } from "@/hooks/use-copy";
import { cn } from "@/lib/utils";

const iconClass = "transition-[opacity,scale,filter] duration-200 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none";
const hidden = "scale-25 opacity-0 blur-xs";

interface CopyButtonProps extends Omit<ComponentProps<typeof Button>, "onClick" | "children"> {
  readonly text: () => string;
  readonly label: string;
  readonly icon?: LucideIcon;
}

/** Copies a text. The label and the icon show that the copy is done. */
export function CopyButton({ text, label, icon: Icon = CopyIcon, ...props }: CopyButtonProps) {
  const { isCopied, hasFailed, copy } = useCopy();
  return (
    <Button onClick={() => void copy(text())} {...props}>
      <span aria-hidden="true" className="relative size-4">
        <Icon className={cn("absolute inset-0 size-4", iconClass, isCopied && hidden)} />
        <CheckIcon className={cn("absolute inset-0 size-4", iconClass, !isCopied && hidden)} />
      </span>
      <span aria-live="polite">{isCopied ? "Copied" : hasFailed ? "Copy failed. Copy it by hand." : label}</span>
    </Button>
  );
}
