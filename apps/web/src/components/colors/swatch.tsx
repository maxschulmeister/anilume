import type { Diagnostic, Gamut, Mode } from "@color/engine";
import { CheckIcon, CopyIcon } from "lucide-react";
import { memo, useId, useRef } from "react";
import { HexColorPicker } from "react-colorful";
import { useApp } from "@/components/app-context";
import { FixButton } from "@/components/issues";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCopy } from "@/hooks/use-copy";
import { setOverride } from "@/lib/edits";
import { parseHex } from "@/lib/hex";
import { isProblem, issueMessage, issueTitle } from "@/lib/issues";
import { groupLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { HexField } from "./color-picker";

/** A value in a mono font with a button that copies it. */
function CopyValue({ label, value }: { label: string; value: string }) {
  const { isCopied, hasFailed, copy } = useCopy();
  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate font-mono text-xs select-all">{value}</span>
        <Button variant="ghost" size="icon-sm" aria-label={isCopied ? `${label} copied` : `Copy ${label}`} onClick={() => void copy(value)}>
          {isCopied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
        </Button>
      </div>
      <p aria-live="polite" className="text-xs text-negative-11">
        {hasFailed && "Copy failed. Copy it by hand."}
      </p>
    </div>
  );
}

const oklch = ([l, c, h]: readonly [number, number, number]) => `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${Number.isNaN(h) ? 0 : h.toFixed(1)})`;

interface SwatchProps {
  /** The palette of the config that the step belongs to. */
  readonly source: string;
  /** The palette of the result: the source, or a member of a count. */
  readonly palette: string;
  /** The index of the step in the scale, from 0. */
  readonly index: number;
  /** The place of the swatch in its strip, from 0. */
  readonly cell: number;
  readonly mode: Mode;
  readonly gamut: Gamut;
  /** The sRGB hex value of the step. */
  readonly color: string;
  /** The color in the gamut of the screen. */
  readonly shown: string;
  /** True for a light step: its marks are black. */
  readonly isLight: boolean;
  readonly isSetByHand: boolean;
  /** The problems and notes of the step. */
  readonly issues: readonly Diagnostic[];
  /** A step of a palette with a count is the same step for each member, so it cannot be set by hand here. */
  readonly canEdit: boolean;
  /** The one swatch of the strip that the Tab key goes to. */
  readonly isTabStop: boolean;
  readonly className?: string;
}

type PanelProps = Pick<SwatchProps, "source" | "palette" | "index" | "mode" | "gamut" | "issues" | "canEdit"> & { readonly headingId: string };

/** The details of a step. It mounts only when the panel opens, so that a closed swatch does not read the app state. */
function SwatchPanel({ source, palette, index, mode, gamut, issues, canEdit, headingId }: PanelProps) {
  const { result, config, update } = useApp();
  const heading = useRef<HTMLHeadingElement>(null);
  const scales = result?.palettes.find((p) => p.name === palette)?.scales[mode];
  const step = scales?.srgb[index];
  if (!scales || !step) return null;
  const number = index + 1;
  const shown = scales[gamut][index]!.color;
  const handColor = config.palettes[source]?.overrides?.[mode]?.[String(number)];
  const handHex = handColor === undefined ? undefined : parseHex(handColor);
  const setStep = (color: string | undefined) => update((c) => setOverride(c, source, mode, number, color), `override:${source}:${mode}:${number}`);

  return (
    <>
      <div className="flex items-center gap-2.5">
        <span aria-hidden="true" className="size-8 shrink-0 rounded-md outline -outline-offset-1 outline-black/10 dark:outline-white/10" style={{ background: shown }} />
        <h3 id={headingId} ref={heading} tabIndex={-1} className="text-sm font-medium outline-none">
          {palette} {number} · {groupLabel(step.category)}
        </h3>
      </div>
      <div className="flex flex-col">
        <CopyValue label="hex value" value={step.color} />
        <CopyValue label="OKLCH value" value={oklch(step.oklch)} />
      </div>
      <dl className="flex items-baseline justify-between gap-2 text-xs">
        <dt className="text-muted-foreground">On background</dt>
        <dd className="tabular-nums">
          WCAG {step.contrast.wcag.toFixed(2)}:1 · APCA {Math.abs(step.contrast.apca).toFixed(0)}
        </dd>
      </dl>
      {issues.map((diagnostic, i) => (
        <div key={i} className="flex flex-col gap-1.5 rounded-md bg-muted p-2">
          <p className="text-xs text-pretty">
            <span className="font-medium">{issueTitle(diagnostic.code)}.</span> {issueMessage(diagnostic)}
          </p>
          {/* A note has no fix: it tells what the app changed. The button of a fix goes away with its issue, so the focus moves to the heading. */}
          {isProblem(diagnostic) && <FixButton fix={diagnostic.fix} onApplied={() => heading.current?.focus()} />}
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
    </>
  );
}

/**
 * One step of a strip: a button that shows the step number and the hex value, and opens the details of the step.
 * It gets each value as a prop and does not read the app state, so that an edit renders only the swatches that change.
 */
export const Swatch = memo(function Swatch({ source, palette, index, cell, mode, gamut, color, shown, isLight, isSetByHand, issues, canEdit, isTabStop, className }: SwatchProps) {
  const headingId = useId();
  const number = index + 1;
  const hasProblem = issues.some(isProblem);
  // A mark in black or white, whichever shows on the swatch.
  const ink = isLight ? "bg-black" : "bg-white";
  const state = [hasProblem && "has an issue", isSetByHand && "set by hand"].filter(Boolean).join(", ");

  return (
    <Popover>
      {/* Without hoverable content, the tooltip of the next swatch opens at once when the pointer moves to it. */}
      <Tooltip disableHoverableContent>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              data-swatch
              data-cell={cell}
              tabIndex={isTabStop ? 0 : -1}
              aria-label={`${palette} ${number}, ${color}${state ? `, ${state}` : ""}`}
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
          {number} · <span className="font-mono">{color}</span>
          {/* The tooltip says what the marks on the swatch mean. */}
          {state && ` · ${state}`}
        </TooltipContent>
      </Tooltip>
      <PopoverContent aria-labelledby={headingId} className="w-64 gap-3 p-3">
        <SwatchPanel source={source} palette={palette} index={index} mode={mode} gamut={gamut} issues={issues} canEdit={canEdit} headingId={headingId} />
      </PopoverContent>
    </Popover>
  );
});
