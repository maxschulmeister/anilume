import type { Config, ShadcnRoles } from "@color/engine";
import { useCallback, useEffect, useMemo } from "react";
import { AppContext, type AppState } from "@/components/app-context";
import { Editor } from "@/components/editor/editor";
import { Exports } from "@/components/exports";
import { Header } from "@/components/header";
import { Preview } from "@/components/preview/preview";
import { Scales } from "@/components/scales";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Warnings } from "@/components/warnings";
import { useConfig, type Link } from "@/hooks/use-config";
import { useEngine } from "@/hooks/use-engine";
import { useMedia } from "@/hooks/use-media";
import { defaultConfig } from "@/lib/defaults";

export const tabs = ["editor", "preview", "scales", "warnings", "export"] as const;
export type Tab = (typeof tabs)[number];

interface AppProps {
  /** The config and the roles in the link. */
  readonly link: Link;
  readonly tab: Tab;
  readonly onLinkChange: (link: Link) => void;
  readonly onTabChange: (tab: Tab) => void;
}

const isTextField = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

function Notice({ title, children, action }: { title: string; children: React.ReactNode; action: React.ReactNode }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-negative-6 bg-negative-3 px-3 py-2 text-sm">
      <div className="max-w-prose">
        <p className="font-medium text-negative-11">{title}</p>
        <p className="text-pretty">{children}</p>
      </div>
      {action}
    </div>
  );
}

export function App({ link, tab, onLinkChange, onTabChange }: AppProps) {
  const { config, roles, edit, undo, redo, canUndo, canRedo, shareLink, linkProblem, dismissLinkProblem } = useConfig(link, onLinkChange);
  const engine = useEngine(config);
  const update = useCallback((change: (config: Config) => Config, key?: string) => edit((work) => ({ ...work, config: change(work.config) }), key), [edit]);
  const setRoles = useCallback((next: ShadcnRoles) => edit((work) => ({ ...work, roles: next })), [edit]);
  const state = useMemo<AppState>(() => ({ ...engine, config, update, edit, roles, setRoles }), [engine, config, update, edit, roles, setRoles]);
  // One undo step gives back the config and the roles.
  const reset = () => edit(() => ({ config: defaultConfig, roles: {} }));

  // On a wide screen the editor is always there. On a narrow screen it is one of the tabs.
  const isWide = useMedia("(min-width: 64rem)");
  const shown = isWide && tab === "editor" ? "preview" : tab;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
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

  const count = engine.result?.diagnostics.length ?? 0;
  const editor = (
    <aside aria-label="Config editor">
      <Editor />
    </aside>
  );

  return (
    <TooltipProvider>
      <AppContext.Provider value={state}>
        <a
          href="#main"
          className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2 focus-visible:z-30 focus-visible:rounded-md focus-visible:bg-background focus-visible:px-3 focus-visible:py-2 focus-visible:text-sm"
        >
          Skip to the result
        </a>
        <Header isPending={engine.isPending} canUndo={canUndo} canRedo={canRedo} onUndo={undo} onRedo={redo} onReset={reset} shareLink={shareLink} />
        <div className="lg:grid lg:grid-cols-[26rem_minmax(0,1fr)]">
          {isWide && (
            <div className="sticky top-(--header-height) h-[calc(100dvh-var(--header-height))] overflow-y-auto overscroll-contain border-r">{editor}</div>
          )}
          <main id="main" tabIndex={-1} className="flex min-w-0 flex-col gap-4 p-4 outline-none lg:px-6">
            {linkProblem && (
              <Notice
                title="The config in the link is not valid."
                action={
                  <Button variant="outline" size="sm" onClick={dismissLinkProblem}>
                    Close message
                  </Button>
                }
              >
                {linkProblem} The app shows the last valid config.
              </Notice>
            )}
            {engine.error && (
              <Notice
                title="The engine cannot use this config."
                action={
                  canUndo && (
                    <Button variant="outline" size="sm" onClick={undo}>
                      Undo the last change
                    </Button>
                  )
                }
              >
                {engine.error}. {engine.result ? "The result below is from the last valid config." : ""}
              </Notice>
            )}
            <Tabs value={shown} onValueChange={(value) => onTabChange(value as Tab)} className="gap-4">
              <TabsList aria-label="Views" className="max-w-full justify-start overflow-x-auto">
                {!isWide && <TabsTrigger value="editor" className="flex-none">Editor</TabsTrigger>}
                <TabsTrigger value="preview" className="flex-none">Preview</TabsTrigger>
                <TabsTrigger value="scales" className="flex-none">Scales</TabsTrigger>
                <TabsTrigger value="warnings" className="flex-none">
                  Warnings
                  {count > 0 && (
                    <span className="rounded-full bg-warning-9 px-1.5 text-[0.6875rem] leading-4 font-semibold text-neutral-12 tabular-nums dark:text-neutral-1">
                      <span className="sr-only">: </span>
                      {count}
                    </span>
                  )}
                </TabsTrigger>
                <TabsTrigger value="export" className="flex-none">Export</TabsTrigger>
              </TabsList>
              {!isWide && (
                <TabsContent value="editor" className="-mx-4">
                  {editor}
                </TabsContent>
              )}
              {engine.result ? (
                <>
                  <TabsContent value="preview">
                    <Preview />
                  </TabsContent>
                  <TabsContent value="scales">
                    <Scales />
                  </TabsContent>
                  <TabsContent value="warnings">
                    <Warnings />
                  </TabsContent>
                  <TabsContent value="export">
                    <Exports />
                  </TabsContent>
                </>
              ) : (
                shown !== "editor" && engine.isPending && <p className="py-16 text-center text-sm text-muted-foreground">Calculating the colors…</p>
              )}
            </Tabs>
          </main>
        </div>
      </AppContext.Provider>
    </TooltipProvider>
  );
}
