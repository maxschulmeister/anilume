import type { Config, ShadcnRoles } from "@color/engine";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppContext, type AppState } from "@/components/app-context";
import { Colors } from "@/components/colors/colors";
import { Header } from "@/components/header";
import { Preview } from "@/components/preview/preview";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useDarkMode } from "@/hooks/use-appearance";
import { useConfig, type Link } from "@/hooks/use-config";
import { useEngine } from "@/hooks/use-engine";
import { useMedia } from "@/hooks/use-media";
import { defaultConfig } from "@/lib/defaults";

interface AppProps {
  /** The config and the roles in the link. */
  readonly link: Link;
  readonly onLinkChange: (link: Link) => void;
}

const isTextField = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

function Notice({ title, children, action }: { title: string; children: React.ReactNode; action: React.ReactNode }) {
  return (
    <div role="alert" className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-negative-6 bg-negative-3 px-3 py-2 text-sm">
      <div className="max-w-prose">
        <p className="font-medium text-negative-11">{title}</p>
        <p className="text-pretty">{children}</p>
      </div>
      {action}
    </div>
  );
}

const column = "min-w-0 lg:h-[calc(100dvh-var(--header-height))] lg:overflow-y-auto lg:overscroll-contain";

export function App({ link, onLinkChange }: AppProps) {
  const { config, roles, edit, undo, redo, canUndo, canRedo, shareLink, linkProblem, dismissLinkProblem } = useConfig(link, onLinkChange);
  const engine = useEngine(config);
  const [dark, setDark] = useDarkMode();
  const update = useCallback((change: (config: Config) => Config, key?: string) => edit((work) => ({ ...work, config: change(work.config) }), key), [edit]);
  const setRoles = useCallback((next: ShadcnRoles) => edit((work) => ({ ...work, roles: next })), [edit]);
  const mode = dark ? "dark" : "light";
  const isStale = engine.resultConfig !== config;
  const state = useMemo<AppState>(
    () => ({ ...engine, config, update, edit, roles, setRoles, mode, isStale }),
    [engine, config, update, edit, roles, setRoles, mode, isStale],
  );
  // One undo step gives back the config and the roles.
  const startOver = useCallback(() => edit(() => ({ config: defaultConfig, roles: {} })), [edit]);

  // A wide screen shows the colors and the preview side by side. A narrow screen shows one of them.
  const isWide = useMedia("(min-width: 64rem)");
  const [view, setView] = useState("colors");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // A text field has its own undo. A dialog covers the colors, so an undo there would change what the user does not see.
      if (!(event.metaKey || event.ctrlKey) || isTextField(event.target) || document.querySelector('[data-slot="dialog-content"]')) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      if (key === "y" || event.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  const colors = <Colors />;
  const preview = <Preview />;

  return (
    <TooltipProvider>
      <AppContext.Provider value={state}>
        <a
          href="#main"
          className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2 focus-visible:z-30 focus-visible:rounded-md focus-visible:bg-background focus-visible:px-3 focus-visible:py-2 focus-visible:text-sm"
        >
          Skip to your colors
        </a>
        <Header
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={undo}
          onRedo={redo}
          onStartOver={startOver}
          shareLink={shareLink}
          dark={dark}
          onDarkChange={setDark}
        />
        {linkProblem && (
          <Notice
            title="The link does not open."
            action={
              <Button variant="outline" size="sm" onClick={dismissLinkProblem}>
                Close message
              </Button>
            }
          >
            {linkProblem} The app shows your last colors.
          </Notice>
        )}
        {engine.error && (
          <Notice
            title="These settings do not make colors."
            action={
              canUndo && (
                <Button variant="outline" size="sm" onClick={undo}>
                  Undo the last change
                </Button>
              )
            }
          >
            {engine.error}.
          </Notice>
        )}
        <main id="main" tabIndex={-1} className="outline-none">
          {isWide ? (
            <div className="grid grid-cols-[30rem_minmax(0,1fr)]">
              {/* The space of the scroll bar is kept, so that the strips do not move when the list gets longer. */}
              <section aria-label="Your colors" className={`${column} border-r [scrollbar-gutter:stable]`}>
                {colors}
              </section>
              <section aria-label="Preview" className={`${column} p-6`}>
                {preview}
              </section>
            </div>
          ) : (
            <Tabs value={view} onValueChange={setView} className="gap-0">
              <div className="px-4 pt-3">
                <TabsList aria-label="View" className="w-full">
                  <TabsTrigger value="colors">Colors</TabsTrigger>
                  <TabsTrigger value="preview">Preview</TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="colors">{colors}</TabsContent>
              <TabsContent value="preview" className="p-4">
                {preview}
              </TabsContent>
            </Tabs>
          )}
        </main>
      </AppContext.Provider>
    </TooltipProvider>
  );
}
