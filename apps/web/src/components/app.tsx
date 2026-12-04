import type { Config, Mode, ShadcnRoles } from "@color/engine";
import { Tooltip } from "radix-ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppBar } from "@/components/app-bar";
import { AppContext, type AppState } from "@/components/app-context";
import { Export } from "@/components/panel/export";
import { Panel } from "@/components/panel/panel";
import { Preview } from "@/components/panel/preview";
import { Icon } from "@/components/parts";
import { ColorTable } from "@/components/table/table";
import { useAppearance } from "@/hooks/use-appearance";
import { useConfig, type Link } from "@/hooks/use-config";
import { useEmbed } from "@/hooks/use-embed";
import { useEngine } from "@/hooks/use-engine";
import { useGamut, useMedia } from "@/hooks/use-media";
import { nextPanel, SPLIT, type PanelView } from "@/lib/layout";

interface AppProps {
  /** The config and the roles in the link. */
  readonly link: Link;
  readonly onLinkChange: (link: Link) => void;
}

const isTextField = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

function Notice({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div role="alert" className="notice">
      <Icon name="alert" size={14} />
      <p>{children}</p>
      {action}
    </div>
  );
}

/** The main screen: every row is a color. The right panel shows the preview or the code. */
export function App({ link, onLinkChange }: AppProps) {
  const { config, roles, edit, undo, redo, canUndo, canRedo, shareLink, linkProblem, dismissLinkProblem } = useConfig(link, onLinkChange);
  const engine = useEngine(config);
  const [, setAppearance, dark] = useAppearance();
  const mode: Mode = dark ? "dark" : "light";
  const gamut = useGamut();
  const update = useCallback(
    (change: (config: Config) => Config, key?: string, isGesture?: boolean) => edit((work) => ({ ...work, config: change(work.config) }), key, isGesture),
    [edit],
  );
  const setRoles = useCallback((next: ShadcnRoles) => edit((work) => ({ ...work, roles: next })), [edit]);
  // In an iframe, the parent page gets the theme and can set the config (src/lib/embed.ts).
  const loadConfig = useCallback((next: Config) => update(() => next), [update]);
  useEmbed({ config, result: engine.result, resultConfig: engine.resultConfig, mode, shareLink, onConfig: loadConfig });
  const state = useMemo<AppState>(() => ({ ...engine, config, update, edit, roles, setRoles, mode, gamut }), [engine, config, update, edit, roles, setRoles, mode, gamut]);
  const [work, setWork] = useState<string | null>(null);
  // Below 1000 px the table or the panel fills the window. The table shows first.
  const isSplit = useMedia(`(min-width: ${SPLIT}px)`);
  const [panel, setPanel] = useState<PanelView>(() => (isSplit ? "preview" : null));
  // Also when the window gets narrow (or the page zooms in) with the panel open. (State that follows the window, without an effect.)
  const [wasSplit, setWasSplit] = useState(isSplit);
  if (wasSplit !== isSplit) {
    setWasSplit(isSplit);
    if (!isSplit) setPanel(null);
  }
  const onPanel = useCallback((pressed: NonNullable<PanelView>) => setPanel((current) => nextPanel(current, pressed, isSplit)), [isSplit]);
  const panelWidth = useRef(560);

  // The color in work goes away when an undo removes it.
  useEffect(() => {
    if (work !== null && !config.palettes[work]) setWork(null);
  }, [config, work]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Escape closes only the top layer: a popover, a menu or a tooltip handles it first and marks it as handled.
      // A field that resets its text also marks it.
      if (event.key === "Escape" && !event.defaultPrevented) setWork(null);
      // A text field has its own undo.
      if (!(event.metaKey || event.ctrlKey) || isTextField(event.target)) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      if (key === "y" || event.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  return (
    <Tooltip.Provider delayDuration={400}>
      <AppContext.Provider value={state}>
        <div className="screen">
          <AppBar
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={undo}
            onRedo={redo}
            shareLink={shareLink}
            onMode={setAppearance}
            panel={panel}
            onPanel={onPanel}
          />
          <div className="body" data-panel={panel ?? undefined}>
            <main
              className="editor"
              aria-label="Colors"
              data-pending={engine.isPending || undefined}
              onClick={(event) => {
                if (event.target === event.currentTarget) setWork(null);
              }}
            >
              {linkProblem && (
                <Notice
                  action={
                    <button type="button" className="btn xs" onClick={dismissLinkProblem}>
                      Close
                    </button>
                  }
                >
                  The config in the link is not valid. {linkProblem} The app shows the last valid config.
                </Notice>
              )}
              {engine.error && (
                <Notice
                  action={
                    canUndo && (
                      <button type="button" className="btn xs" onClick={undo}>
                        Undo
                      </button>
                    )
                  }
                >
                  The engine cannot use this config: {engine.error}. {engine.result ? "The colors are from the last valid config." : ""}
                </Notice>
              )}
              <ColorTable work={work} onWork={setWork} />
            </main>
            {panel && (
              <Panel label={panel === "preview" ? "Preview" : "Export"} widthRef={panelWidth}>
                {panel === "preview" ? <Preview /> : <Export />}
              </Panel>
            )}
          </div>
        </div>
      </AppContext.Provider>
    </Tooltip.Provider>
  );
}
