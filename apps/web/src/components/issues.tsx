import { applyFix, type Diagnostic, type Fix } from "@color/engine";
import { CircleCheckIcon, TriangleAlertIcon } from "lucide-react";
import { useId, useRef } from "react";
import { useApp } from "@/components/app-context";
import { DisclosureTrigger } from "@/components/disclosure";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fixLabel, issueItems, issueMessage, issueTitle, splitIssues, type IssueItem } from "@/lib/issues";

/** Where an issue is: the colors, the step and the mode. */
function issuePlace(diagnostic: Diagnostic): string {
  return [diagnostic.palettes.join(" and "), diagnostic.step === undefined ? undefined : `step ${diagnostic.step}`, diagnostic.mode]
    .filter(Boolean)
    .join(" · ");
}

/** The button that applies a fix. While the engine works on a newer config, the fix waits. */
export function FixButton({ fix, onApplied }: { fix: Fix; onApplied?: () => void }) {
  const { update, isStale } = useApp();
  return (
    <Button
      variant="outline"
      size="sm"
      className="h-auto min-h-7 self-start py-1 text-left whitespace-normal"
      disabled={isStale}
      onClick={() => {
        update((config) => applyFix(config, fix));
        onApplied?.();
      }}
    >
      {fixLabel(fix)}
    </Button>
  );
}

/** A problem with its fixes. Colors too similar list each pair. */
function Problem({ item, onApplied }: { item: IssueItem; onApplied: () => void }) {
  const [first] = item.diagnostics;
  if (!first) return null;
  return (
    <li className="flex flex-col gap-1.5 py-3">
      <div className="flex flex-col">
        <span className="text-sm font-medium">{issueTitle(item.code)}</span>
        {item.code !== "distance" && <span className="text-xs text-muted-foreground">{issuePlace(first)}</span>}
      </div>
      {item.code === "distance" ? (
        <ul className="flex list-disc flex-col gap-0.5 pl-4 text-sm text-pretty">
          {item.diagnostics.map((diagnostic, i) => (
            <li key={i}>{issueMessage(diagnostic)}</li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-pretty">{issueMessage(first)}</p>
      )}
      <div className="flex flex-col gap-1.5">
        {item.fixes.map((fix, i) => (
          <FixButton key={i} fix={fix} onApplied={onApplied} />
        ))}
      </div>
    </li>
  );
}

/** A note tells what the app changed and why. It has no fix. */
function Note({ diagnostic }: { diagnostic: Diagnostic }) {
  return (
    <li className="flex flex-col gap-0.5 py-2.5">
      <span className="text-xs text-muted-foreground">{issuePlace(diagnostic)}</span>
      <p className="text-sm text-pretty">{issueMessage(diagnostic)}</p>
    </li>
  );
}

const count = (n: number) => (n === 1 ? "1 issue" : `${n} issues`);

/** The state of the colors in the header, and the list of issues with their fixes. */
export function Issues() {
  const { result } = useApp();
  const heading = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  if (!result) return null;
  const { problems, notes } = splitIssues(result.diagnostics);
  const items = issueItems(problems);
  // The button of a fix goes away with its issue, so the focus moves to the heading.
  const onApplied = () => heading.current?.focus();
  const label = items.length === 0 ? "No issues" : count(items.length);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className={items.length > 0 ? "text-warning-11" : "text-muted-foreground"}>
          {items.length === 0 ? <CircleCheckIcon aria-hidden="true" className="text-positive-11" /> : <TriangleAlertIcon aria-hidden="true" />}
          {/* On a very narrow screen only the icon and the number show. */}
          <span className="max-[22.5rem]:sr-only">{label}</span>
          {items.length > 0 && (
            <span aria-hidden="true" className="tabular-nums min-[22.5rem]:hidden">
              {items.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-labelledby={headingId}
        className="max-h-[min(36rem,calc(100dvh-5rem))] w-96 max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto p-0"
      >
        <h2 id={headingId} ref={heading} tabIndex={-1} className="px-4 pt-3 text-sm font-semibold outline-none">
          {label}
        </h2>
        {items.length > 0 && (
          <ul className="divide-y px-4">
            {items.map((item, i) => (
              <Problem key={i} item={item} onApplied={onApplied} />
            ))}
          </ul>
        )}
        {notes.length > 0 && (
          <Collapsible className="border-t px-4 py-2">
            <DisclosureTrigger className="mx-0 w-full gap-1.5 px-0 py-1">
              {issueTitle("adjusted")}
              <span className="text-muted-foreground tabular-nums">{notes.length}</span>
            </DisclosureTrigger>
            <CollapsibleContent>
              <ul className="divide-y">
                {notes.map((diagnostic, i) => (
                  <Note key={i} diagnostic={diagnostic} />
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        )}
        {items.length === 0 && notes.length === 0 && <div className="pb-3" />}
      </PopoverContent>
    </Popover>
  );
}
