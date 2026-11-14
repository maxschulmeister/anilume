import { applyFix, type Diagnostic } from "@color/engine";
import { ChevronRightIcon, CircleCheckIcon, TriangleAlertIcon } from "lucide-react";
import { useRef } from "react";
import { useApp } from "@/components/app-context";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fixLabel, issueMessage, issueTitle, splitIssues } from "@/lib/issues";

/** Where an issue is: the colors, the step and the mode. */
function issuePlace(diagnostic: Diagnostic): string {
  return [
    diagnostic.palettes.join(" and "),
    diagnostic.step === undefined ? undefined : `step ${diagnostic.step}`,
    diagnostic.mode === undefined ? undefined : diagnostic.mode === "light" ? "light" : "dark",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The button that applies the fix of an issue. While the engine works on a newer config, the fix waits. */
export function FixButton({ diagnostic, onApplied }: { diagnostic: Diagnostic; onApplied?: () => void }) {
  const { update, isStale } = useApp();
  return (
    <Button
      variant="outline"
      size="sm"
      className="h-auto min-h-7 self-start py-1 text-left whitespace-normal"
      disabled={isStale}
      onClick={() => {
        update((config) => applyFix(config, diagnostic.fix));
        onApplied?.();
      }}
    >
      {fixLabel(diagnostic.fix)}
    </Button>
  );
}

function Item({ diagnostic, onApplied, short = false }: { diagnostic: Diagnostic; onApplied: () => void; short?: boolean }) {
  return (
    <li className="flex flex-col gap-1.5 py-3">
      <div className="flex flex-col">
        {!short && <span className="text-sm font-medium">{issueTitle(diagnostic.code)}</span>}
        <span className="text-xs text-muted-foreground">{issuePlace(diagnostic)}</span>
      </div>
      <p className="text-sm text-pretty">{issueMessage(diagnostic)}</p>
      <FixButton diagnostic={diagnostic} onApplied={onApplied} />
    </li>
  );
}

const count = (n: number) => (n === 1 ? "1 issue" : `${n} issues`);

/** The state of the colors in the header, and the list of issues with their fixes. */
export function Issues() {
  const { result } = useApp();
  const heading = useRef<HTMLHeadingElement>(null);
  if (!result) return null;
  const { problems, notes } = splitIssues(result.diagnostics);
  // The button of a fix goes away with its issue, so the focus moves to the heading.
  const onApplied = () => heading.current?.focus();
  const label = problems.length === 0 ? "No issues" : count(problems.length);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className={problems.length > 0 ? "text-warning-11" : "text-muted-foreground"}>
          {problems.length === 0 ? <CircleCheckIcon aria-hidden="true" className="text-positive-11" /> : <TriangleAlertIcon aria-hidden="true" />}
          {/* On a very narrow screen only the icon and the number show. */}
          <span className="max-[22.5rem]:sr-only">{label}</span>
          {problems.length > 0 && (
            <span aria-hidden="true" className="tabular-nums min-[22.5rem]:hidden">
              {problems.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-[min(36rem,calc(100dvh-5rem))] w-96 max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto p-0">
        <h2 ref={heading} tabIndex={-1} className="px-4 pt-3 text-sm font-semibold outline-none">
          {label}
        </h2>
        {problems.length > 0 && (
          <ul className="divide-y px-4">
            {problems.map((diagnostic, i) => (
              <Item key={i} diagnostic={diagnostic} onApplied={onApplied} />
            ))}
          </ul>
        )}
        {notes.length > 0 && (
          <Collapsible className="border-t px-4 py-2">
            <CollapsibleTrigger className="group flex w-full items-center gap-1.5 rounded-md py-1 text-left text-sm font-medium">
              <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
              {issueTitle("adjusted")}
              <span className="text-muted-foreground tabular-nums">{notes.length}</span>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ul className="divide-y">
                {notes.map((diagnostic, i) => (
                  <Item key={i} diagnostic={diagnostic} onApplied={onApplied} short />
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        )}
        {problems.length === 0 && notes.length === 0 && <div className="pb-3" />}
      </PopoverContent>
    </Popover>
  );
}
