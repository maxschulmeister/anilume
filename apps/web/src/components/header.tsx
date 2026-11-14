import { EllipsisIcon, LinkIcon, LoaderCircleIcon, MoonIcon, Redo2Icon, Settings2Icon, SunIcon, Undo2Icon } from "lucide-react";
import { useRef, useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { ExportDialog } from "@/components/export-dialog";
import { Issues } from "@/components/issues";
import { Settings } from "@/components/settings";
import { StepsEditor } from "@/components/steps-editor";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useApp } from "@/components/app-context";
import { useCopy } from "@/hooks/use-copy";
import { useMedia } from "@/hooks/use-media";

/** The link is also in the address bar. */
const copyFailed = "Copy failed. Use the address bar.";

interface HeaderProps {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onStartOver: () => void;
  readonly shareLink: () => string;
  readonly dark: boolean;
  readonly onDarkChange: (dark: boolean) => void;
}

function IconButton({ label, shortcut, ...props }: { label: string; shortcut?: string } & React.ComponentProps<typeof Button>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} {...props} />
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {shortcut && <kbd className="ml-1 font-sans opacity-70">{shortcut}</kbd>}
      </TooltipContent>
    </Tooltip>
  );
}

/** The bar at the top: the name, the issues, and the actions on all colors. */
export function Header({ canUndo, canRedo, onUndo, onRedo, onStartOver, shareLink, dark, onDarkChange }: HeaderProps) {
  const { isPending } = useApp();
  const isMac = navigator.platform.startsWith("Mac");
  // Undo, redo, the settings and the link go into one menu when the bar is narrow.
  const hasRoom = useMedia("(min-width: 48rem)");
  const hasSettingsRoom = useMedia("(min-width: 22.5rem)");
  const hasSettingsLabel = useMedia("(min-width: 64rem)");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  // The button that opened the settings gets the focus back when the steps editor closes.
  const settingsButton = useRef<HTMLButtonElement>(null);
  const openSettingsAfterMenu = useRef(false);
  const { isCopied, hasFailed, copy } = useCopy();

  const settings = (
    <PopoverContent
      align="end"
      aria-label="Settings"
      className="w-80 max-w-[calc(100vw-2rem)] gap-0 p-0"
      onCloseAutoFocus={(event) => {
        // Without the settings button, the settings open from the menu. Then the focus goes back to the menu button.
        if (hasSettingsRoom) return;
        event.preventDefault();
        settingsButton.current?.focus();
      }}
    >
      <Settings
        onStartOver={() => {
          onStartOver();
          setSettingsOpen(false);
        }}
        onCustomizeSteps={() => {
          setSettingsOpen(false);
          setStepsOpen(true);
        }}
      />
    </PopoverContent>
  );

  const moreButton = (
    <DropdownMenuTrigger asChild>
      <Button ref={hasSettingsRoom ? undefined : settingsButton} variant="ghost" size="icon" aria-label="More actions">
        <EllipsisIcon aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
  );

  return (
    <header className="sticky top-0 z-20 flex h-(--header-height) items-center gap-1 border-b bg-background px-4">
      <h1 className="mr-2 text-base font-semibold tracking-tight">Color</h1>
      <Issues />
      {/* The region is always there, so that a screen reader tells each change. */}
      <p role="status" className="flex items-center text-muted-foreground">
        {isPending && (
          <>
            <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            <span className="sr-only">Calculating</span>
          </>
        )}
      </p>
      <div className="ml-auto flex items-center gap-1">
        {hasRoom && (
          <>
            {/* aria-disabled keeps the focus on the button when the last step is undone. */}
            <IconButton label="Undo" shortcut={isMac ? "⌘Z" : "Ctrl+Z"} aria-disabled={!canUndo} className="aria-disabled:opacity-40" onClick={onUndo}>
              <Undo2Icon aria-hidden="true" />
            </IconButton>
            <IconButton label="Redo" shortcut={isMac ? "⇧⌘Z" : "Ctrl+Shift+Z"} aria-disabled={!canRedo} className="aria-disabled:opacity-40" onClick={onRedo}>
              <Redo2Icon aria-hidden="true" />
            </IconButton>
          </>
        )}
        <IconButton label="Dark mode" aria-pressed={dark} onClick={() => onDarkChange(!dark)}>
          {dark ? <MoonIcon aria-hidden="true" /> : <SunIcon aria-hidden="true" />}
        </IconButton>
        <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
          {hasSettingsRoom && (
            <PopoverTrigger asChild>
              <Button ref={settingsButton} variant="ghost" size={hasSettingsLabel ? "default" : "icon"} aria-label={hasSettingsLabel ? undefined : "Settings"}>
                <Settings2Icon aria-hidden="true" />
                {hasSettingsLabel && "Settings"}
              </Button>
            </PopoverTrigger>
          )}
          {!hasRoom && (
            <DropdownMenu>
              {/* Without room for the settings button, the settings open from the menu, next to it. */}
              {hasSettingsRoom ? moreButton : <PopoverAnchor asChild>{moreButton}</PopoverAnchor>}
              <DropdownMenuContent
                align="end"
                className="w-auto"
                onCloseAutoFocus={(event) => {
                  // The settings open after the menu closes, and take the focus.
                  if (!openSettingsAfterMenu.current) return;
                  openSettingsAfterMenu.current = false;
                  event.preventDefault();
                  setSettingsOpen(true);
                }}
              >
                <DropdownMenuItem disabled={!canUndo} onSelect={onUndo}>
                  <Undo2Icon aria-hidden="true" />
                  Undo
                </DropdownMenuItem>
                <DropdownMenuItem disabled={!canRedo} onSelect={onRedo}>
                  <Redo2Icon aria-hidden="true" />
                  Redo
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {!hasSettingsRoom && (
                  <DropdownMenuItem onSelect={() => (openSettingsAfterMenu.current = true)}>
                    <Settings2Icon aria-hidden="true" />
                    Settings
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  onSelect={(event) => {
                    // The menu stays open, so that it can show that the link is copied.
                    event.preventDefault();
                    void copy(shareLink());
                  }}
                >
                  <LinkIcon aria-hidden="true" />
                  <span aria-live="polite">{isCopied ? "Link copied" : hasFailed ? copyFailed : "Copy link"}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {settings}
        </Popover>
        {hasRoom && <CopyButton variant="ghost" icon={LinkIcon} label="Copy link" failed={copyFailed} text={shareLink} />}
        <ExportDialog />
        <StepsEditor open={stepsOpen} onOpenChange={setStepsOpen} returnFocus={settingsButton} />
      </div>
    </header>
  );
}
