import type { Mode } from "@color/engine";
import { Popover } from "radix-ui";
import { useEffect, useState } from "react";
import { useApp } from "@/components/app-context";
import { Icon, IconButton, Select, Tip } from "@/components/parts";
import { useCopy } from "@/hooks/use-copy";
import { useMedia } from "@/hooks/use-media";
import { defaultBackgrounds } from "@/lib/defaults";
import { isColorBlindSafe, setBackground, setColorBlindSafe } from "@/lib/edits";
import { parseHex } from "@/lib/hex";
import { BAR_FULL, type PanelView } from "@/lib/layout";
import { simulations, type Simulation } from "@/lib/simulation";

interface AppBarProps {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly shareLink: () => string;
  readonly onMode: (mode: Mode) => void;
  readonly panel: PanelView;
  readonly onPanel: (pressed: NonNullable<PanelView>) => void;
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
        <Popover.Content className="pop picker" collisionPadding={8} sideOffset={6} align="start" aria-label={label}>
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

/**
 * Shows the whole page as with a color vision deficiency or less contrast: a filter on the body, so that it includes popovers.
 * Not on the html element: Firefox ignores a filter there. Each simulation has its own filter id: WebKit keeps the color space of a changed filter.
 * It is a view only: not in the config and not in the undo steps.
 */
function SimulateField() {
  const [simulation, setSimulation] = useState<Simulation>("none");
  const current = simulations.find((s) => s.id === simulation)!;
  useEffect(() => {
    if (!current.filter) return;
    document.body.style.filter = `url(#simulate-${current.id})`;
    return () => {
      document.body.style.filter = "";
    };
  }, [current]);
  return (
    <>
      <span className="lbl" aria-hidden="true">
        Simulate
      </span>
      <Select aria-label="Simulate" value={simulation} onChange={(event) => setSimulation(event.target.value as Simulation)}>
        {simulations.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </Select>
      {current.filter && (
        <svg aria-hidden="true" width="0" height="0" style={{ position: "absolute" }}>
          <filter key={current.id} id={`simulate-${current.id}`} colorInterpolationFilters={current.filter.space}>
            <feColorMatrix type="matrix" values={current.filter.matrix.join(" ")} />
          </filter>
        </svg>
      )}
    </>
  );
}

const isMac = typeof navigator !== "undefined" && navigator.platform.startsWith("Mac");

/** The bar at the top: the page backgrounds, the mode, color-blind safe, the simulation, undo and redo, the link, the preview and the export. */
export function AppBar({ canUndo, canRedo, onUndo, onRedo, shareLink, onMode, panel, onPanel }: AppBarProps) {
  const { config, update, mode, isPending } = useApp();
  const { isCopied, hasFailed, copy } = useCopy();
  const safe = isColorBlindSafe(config);
  // In a narrow window, Copy link and Preview show only their icon (styles/screen.css), so they get a tooltip.
  const isCompact = useMedia(`(max-width: ${BAR_FULL - 0.02}px)`);
  const tip = (label: string, button: React.ReactElement) => (isCompact ? <Tip label={label}>{button}</Tip> : button);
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
        <div className="tg">
          <BackgroundField mode="light" />
          <BackgroundField mode="dark" />
        </div>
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
        <div className="tg">
          <SimulateField />
        </div>
        <span className="vr" aria-hidden="true" />
        {/* aria-disabled keeps the focus on the button when the last step is undone. */}
        <div className="tg">
          <IconButton icon="undo" label="Undo" keys={isMac ? "⌘Z" : "Ctrl+Z"} aria-disabled={!canUndo} onClick={onUndo} />
          <IconButton icon="redo" label="Redo" keys={isMac ? "⇧⌘Z" : "Ctrl+Shift+Z"} aria-disabled={!canRedo} onClick={onRedo} />
        </div>
        <span className="vr" aria-hidden="true" />
        <div className="tg">
          {tip(
            "Copy link",
            <button type="button" className="btn ghost" onClick={() => void copy(shareLink())}>
              <Icon name={isCopied ? "check" : "link"} size={14} />
              <span className="bt" aria-live="polite">
                {isCopied ? "Copied" : hasFailed ? "Copy failed" : "Copy link"}
              </span>
            </button>,
          )}
          {tip(
            "Preview",
            <button type="button" className={`btn ghost${panel === "preview" ? " pressed" : ""}`} data-panel="Preview" aria-pressed={panel === "preview"} onClick={() => onPanel("preview")}>
              <Icon name="panel" size={14} />
              <span className="bt">Preview</span>
            </button>,
          )}
          <button type="button" className={`btn primary${panel === "export" ? " pressed" : ""}`} data-panel="Export" aria-pressed={panel === "export"} onClick={() => onPanel("export")}>
            Export
          </button>
        </div>
      </div>
    </header>
  );
}
