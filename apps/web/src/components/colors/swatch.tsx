import type { Diagnostic, Palette, Step } from "@color/engine";
import { CheckIcon, CopyIcon } from "lucide-react";
import { HexColorPicker } from "react-colorful";
import { useApp } from "@/components/app-context";
import { FixButton } from "@/components/issues";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCopy } from "@/hooks/use-copy";
import { useGamut } from "@/hooks/use-media";
import { setOverride } from "@/lib/edits";
import { parseHex } from "@/lib/hex";
import { isProblem, issueMessage, issueTitle, stepIssues } from "@/lib/issues";
import { groupLabel } from "@/lib/labels";
import { mainStepIndex } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { HexField } from "./color-picker";

/** A value in a mono font with a button that copies it. */
function CopyValue({ label, value }: { label: string; value: string }) {
  const { isCopied, copy } = useCopy();
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="min-w-0 truncate font-mono text-xs">{value}</span>
      <Button variant="ghost" size="icon-sm" aria-label={isCopied ? `${label} copied` : `Copy ${label}`} onClick={() => void copy(value)}>
        {isCopied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
      </Button>
    </div>
  );
}

const oklch = ([l, c, h]: readonly [number, number, number]) => `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${Number.isNaN(h) ? 0 : h.toFixed(1)})`;

interface SwatchProps {
  /** The palette of the config that the step belongs to. */
  readonly source: string;
  readonly palette: Palette;
  /** The index of the step in the scale, from 0. */
  readonly index: number;
  /** A step of a palette with a count is the same step for each member, so it cannot be set by hand here. */
  readonly canEdit: boolean;
  readonly className?: string;
}

/** One step of a strip: a button that shows the step number and the hex value, and opens the details of the step. */
export function Swatch({ source, palette, index, canEdit, className }: SwatchProps) {
  const { result, config, mode, update } = useApp();
  const gamut = useGamut();
  const scales = palette.scales[mode];
  const step: Step | undefined = scales?.srgb[index];
  if (!scales || !step) return null;
  const number = index + 1;
  const shown = scales[gamut][index]!.color;
  const issues: Diagnostic[] = result ? stepIssues(result.diagnostics, palette.name, mode, number, mainStepIndex(scales.srgb) === index) : [];
  const hasProblem = issues.some(isProblem);
  const isSetByHand = step.source === "override";
  const handColor = config.palettes[source]?.overrides?.[mode]?.[String(number)];
  const handHex = handColor === undefined ? undefined : parseHex(handColor);
  // A mark in black or white, whichever shows on the swatch.
  const ink = step.oklch[0] > 0.65 ? "bg-black" : "bg-white";
  const name = `${palette.name} ${number}`;
  const state = [hasProblem && "has an issue", isSetByHand && "set by hand"].filter(Boolean).join(", ");
  const setStep = (color: string | undefined) => update((c) => setOverride(c, source, mode, number, color), `override:${source}:${mode}:${number}`);

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`${name}, ${step.color}${state ? `, ${state}` : ""}`}
              // The focus ring has a dark and a light part, so that it shows on each color.
              className={cn(
                "relative h-full min-w-0 flex-1",
                "focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-foreground focus-visible:shadow-[inset_0_0_0_2px_var(--background)]",
                className,
              )}
              style={{ background: shown }}
            >
              {hasProblem && <span aria-hidden="true" className={cn("absolute top-1 right-1 size-1.5 rounded-full ring-2 ring-warning-9", ink)} />}
              {isSetByHand && <span aria-hidden="true" className={cn("absolute bottom-1 left-1/2 h-0.5 w-2 -translate-x-1/2 rounded-full", ink)} />}
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>
          {number} · <span className="font-mono">{step.color}</span>
        </TooltipContent>
      </Tooltip>
      <PopoverContent className="w-64 gap-3 p-3">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="size-8 shrink-0 rounded-md outline -outline-offset-1 outline-black/10 dark:outline-white/10" style={{ background: shown }} />
          <h3 className="text-sm font-medium">
            {name} · {groupLabel(step.category)}
          </h3>
        </div>
        <div className="flex flex-col">
          <CopyValue label="hex value" value={step.color} />
          <CopyValue label="OKLCH value" value={oklch(step.oklch)} />
        </div>
        <dl className="flex items-baseline justify-between gap-2 text-xs">
          <dt className="text-muted-foreground">On background</dt>
          <dd className="tabular-nums">
            {step.contrast.wcag.toFixed(2)}:1 · Lc {Math.abs(step.contrast.apca).toFixed(0)}
          </dd>
        </dl>
        {issues.map((diagnostic, i) => (
          <div key={i} className="flex flex-col gap-1.5 rounded-md bg-muted p-2">
            <p className="text-xs text-pretty">
              <span className="font-medium">{issueTitle(diagnostic.code)}.</span> {issueMessage(diagnostic)}
            </p>
            <FixButton diagnostic={diagnostic} />
          </div>
        ))}
        {canEdit && (
          <div className="flex flex-col gap-2 border-t pt-3">
            <HexField label="Edit this step" value={handHex ?? step.color} onChange={setStep} />
            {handColor !== undefined && (
              <>
                <HexColorPicker color={handHex ?? step.color} onChange={setStep} className="color-picker" />
                <Button variant="outline" size="sm" className="self-start" onClick={() => setStep(undefined)}>
                  Reset step
                </Button>
              </>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
