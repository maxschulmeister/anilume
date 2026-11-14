import { applyFix, type Diagnostic } from "@color/engine";
import { CircleCheckIcon, OctagonAlertIcon, TriangleAlertIcon } from "lucide-react";
import { useRef, useState } from "react";
import { useApp } from "@/components/app-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const codeLabels: Record<Diagnostic["code"], string> = {
  contrast: "Contrast limit fails",
  adjusted: "Step moved",
  order: "Step order",
  distance: "Palettes too near",
};

/** The diagnostics by the palettes that they are about, in the order of the engine. */
function groups(diagnostics: readonly Diagnostic[]): [title: string, items: Diagnostic[]][] {
  const map = new Map<string, Diagnostic[]>();
  for (const diagnostic of diagnostics) {
    const title = diagnostic.palettes.join(" and ");
    map.set(title, [...(map.get(title) ?? []), diagnostic]);
  }
  return [...map];
}

function Item({ diagnostic, onFix, isStale }: { diagnostic: Diagnostic; onFix: () => void; isStale: boolean }) {
  const isError = diagnostic.severity === "error";
  const Icon = isError ? OctagonAlertIcon : TriangleAlertIcon;
  return (
    <li className="flex flex-col gap-2 rounded-xl bg-card p-3 ring-1 ring-foreground/10">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`flex items-center gap-1.5 text-sm font-medium ${isError ? "text-negative-11" : "text-warning-11"}`}>
          <Icon aria-hidden="true" className="size-4" />
          {isError ? "Error" : "Warning"}: {codeLabels[diagnostic.code]}
        </span>
        {diagnostic.mode && <Badge variant="secondary">{diagnostic.mode === "light" ? "Light" : "Dark"}</Badge>}
        {diagnostic.step !== undefined && <Badge variant="secondary">Step {diagnostic.step}</Badge>}
      </div>
      <p className="max-w-prose text-sm text-pretty">{diagnostic.message}</p>
      <Button variant="outline" size="sm" className="h-auto min-h-7 self-start py-1 text-left whitespace-normal" disabled={isStale} onClick={onFix}>
        {diagnostic.fix.label}
      </Button>
    </li>
  );
}

/** The diagnostics of the result. Each has a button that applies its fix to the config. */
export function Warnings() {
  const { result, resultConfig, config, update } = useApp();
  const heading = useRef<HTMLHeadingElement>(null);
  const [applied, setApplied] = useState("");
  if (!result) return null;
  const { diagnostics } = result;
  // A fix belongs to the config of the result. While the engine works on a newer config, the fixes wait.
  const isStale = resultConfig !== config;

  const apply = (diagnostic: Diagnostic) => {
    update((config) => applyFix(config, diagnostic.fix));
    setApplied(`Fix applied: ${diagnostic.fix.label}.`);
    // The button goes away with its warning, so the focus moves to the heading.
    heading.current?.focus();
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 ref={heading} tabIndex={-1} className="text-sm font-semibold outline-none">
          {diagnostics.length === 0 ? "No warnings" : diagnostics.length === 1 ? "1 warning" : `${diagnostics.length} warnings`}
        </h2>
        <p className="max-w-prose text-sm text-pretty text-muted-foreground">
          {diagnostics.length === 0
            ? "Each contrast limit passes, each step is on the ladder, and the palettes are easy to tell apart."
            : "Each warning has one fix. A fix changes the config, and you can undo it."}
        </p>
        <p role="status" className="text-sm text-positive-11 empty:hidden">
          {applied}
        </p>
      </div>
      {diagnostics.length === 0 && <CircleCheckIcon aria-hidden="true" className="size-8 text-positive-9" />}
      {groups(diagnostics).map(([title, items]) => (
        <section key={title} className="flex max-w-3xl flex-col gap-2">
          <h3 className="text-sm font-medium">{title}</h3>
          <ul className="flex flex-col gap-2">
            {items.map((diagnostic, i) => (
              <Item key={i} diagnostic={diagnostic} isStale={isStale} onFix={() => apply(diagnostic)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
