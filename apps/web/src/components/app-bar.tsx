import type { Mode } from "@color/engine";
import { Popover } from "radix-ui";
import { useEffect, useState } from "react";
import { useApp } from "@/components/app-context";
import { Icon, IconButton, Tip } from "@/components/parts";
import { useCopy } from "@/hooks/use-copy";
import { defaultBackgrounds } from "@/lib/defaults";
import { isColorBlindSafe, setBackground, setColorBlindSafe } from "@/lib/edits";
import { parseHex } from "@/lib/hex";

export type PanelView = "preview" | "export" | null;

interface AppBarProps {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly shareLink: () => string;
  readonly onMode: (mode: Mode) => void;
  readonly panel: PanelView;
  readonly onPanel: (panel: PanelView) => void;
}

/** A page background: a color field that opens the steps of the palettes and a hex field. */
function BackgroundField({ mode }: { mode: Mode }) {
  const { config, result, update } = useApp();
  const value = config.contexts?.[mode] ?? defaultBackgrounds[mode];
  const [text, setText] = useState(value);
  useEffect(() => {
    setText(value);
  }, [value]);
  const set = (color: string | undefined) => update((c) => setBackground(c, mode, color === defaultBackgrounds[mode] ? undefined : color));
  const commit = (input: string, isFinal: boolean) => {
    const hex = parseHex(input, isFinal);
    if (hex) set(hex);
  };
  const label = mode === "light" ? "Page in light mode" : "Page in dark mode";
  return (
    <Popover.Root onOpenChange={(open) => !open && setText(value)}>
      <Tip label={label}>
        <Popover.Trigger asChild>
          <button type="button" className="cf soft" aria-label={`${label}: ${value}`}>
            <Icon name={mode === "light" ? "sun" : "moon"} size={13} className="md" />
            <span className="sw" style={{ background: value }} />
            <code>{value}</code>
          </button>
        </Popover.Trigger>
      </Tip>
      <Popover.Portal>
        <Popover.Content className="pop picker" sideOffset={6} align="start" aria-label={label}>
          <h3>{label}</h3>
          <div className="in">
            <label htmlFor={`page-${mode}`}>Hex</label>
            <input
              id={`page-${mode}`}
              value={text}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => {
                setText(event.target.value);
                commit(event.target.value, false);
              }}
              onBlur={() => commit(text, true)}
              onKeyDown={(event) => event.key === "Enter" && commit(text, true)}
            />
          </div>
          {result && (
            <div className="steps">
              {result.palettes.map((palette) => {
                const steps = palette.scales[mode]?.srgb ?? [];
                if (steps.length === 0) return null;
                return (
                  <div key={palette.name} className="prow">
                    <span>{palette.name}</span>
                    <div className="chips">
                      {steps.map((step, i) => (
                        <button
                          key={i}
                          type="button"
                          aria-label={`${palette.name} step ${i + 1}: ${step.color}`}
                          aria-pressed={step.color === value}
                          title={`${palette.name} ${i + 1}: ${step.color}`}
                          style={{ background: step.color }}
                          onClick={() => set(step.color)}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const isMac = typeof navigator !== "undefined" && navigator.platform.startsWith("Mac");

/** The bar at the top: the page backgrounds, the mode, color-blind safe, undo and redo, the link, the preview and the export. */
export function AppBar({ canUndo, canRedo, onUndo, onRedo, shareLink, onMode, panel, onPanel }: AppBarProps) {
  const { config, update, mode, isPending } = useApp();
  const { isCopied, hasFailed, copy } = useCopy();
  const safe = isColorBlindSafe(config);
  return (
    <header className="top">
      <div className="l">
        <span className="mark" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <h1 className="logo">Anilume</h1>
        <span className="vr" aria-hidden="true" />
        <span className="lbl">Background</span>
        <BackgroundField mode="light" />
        <BackgroundField mode="dark" />
        {/* The region is always there, so that a screen reader tells each change. */}
        <span role="status" className="sr-only">
          {isPending ? "Calculating the colors" : ""}
        </span>
      </div>
      <div className="r">
        <div className="seg" role="radiogroup" aria-label="Mode">
          {(["light", "dark"] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => onMode(m)}>
              {m === "light" ? "Light" : "Dark"}
            </button>
          ))}
        </div>
        <span className="vr" aria-hidden="true" />
        <Tip label="Status colors without red and green. The check of similar colors includes color blindness.">
          <label className="switch-l">
            <button type="button" role="switch" className="switch" aria-checked={safe} onClick={() => update((c) => setColorBlindSafe(c, !safe))} />
            Color-blind safe
          </label>
        </Tip>
        <span className="vr" aria-hidden="true" />
        {/* aria-disabled keeps the focus on the button when the last step is undone. */}
        <IconButton icon="undo" label="Undo" keys={isMac ? "⌘Z" : "Ctrl+Z"} aria-disabled={!canUndo} onClick={onUndo} />
        <IconButton icon="redo" label="Redo" keys={isMac ? "⇧⌘Z" : "Ctrl+Shift+Z"} aria-disabled={!canRedo} onClick={onRedo} />
        <span className="vr" aria-hidden="true" />
        <button type="button" className="btn ghost" onClick={() => void copy(shareLink())}>
          <Icon name={isCopied ? "check" : "link"} size={14} />
          <span aria-live="polite">{isCopied ? "Copied" : hasFailed ? "Copy failed" : "Copy link"}</span>
        </button>
        <button type="button" className={`btn ghost${panel === "preview" ? " pressed" : ""}`} aria-pressed={panel === "preview"} onClick={() => onPanel(panel === "preview" ? null : "preview")}>
          <Icon name="panel" size={14} />
          Preview
        </button>
        <button type="button" className={`btn primary${panel === "export" ? " pressed" : ""}`} aria-pressed={panel === "export"} onClick={() => onPanel(panel === "export" ? "preview" : "export")}>
          Export
        </button>
      </div>
    </header>
  );
}
