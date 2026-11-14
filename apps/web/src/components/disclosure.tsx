import { ChevronRightIcon } from "lucide-react";
import { CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

/** The trigger of a closed part: a chevron that turns when the part opens, and a label. */
export function DisclosureTrigger({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <CollapsibleTrigger className={cn("group -mx-1 flex items-center gap-1 rounded-md px-1 py-0.5 text-left text-sm font-medium", className)}>
      <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
      {children}
    </CollapsibleTrigger>
  );
}
