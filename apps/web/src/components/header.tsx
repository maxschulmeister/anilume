import { LinkIcon, LoaderCircleIcon, Redo2Icon, RotateCcwIcon, Undo2Icon } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface HeaderProps {
  readonly isPending: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onReset: () => void;
  readonly shareLink: () => string;
}

function IconButton({ label, shortcut, ...props }: { label: string; shortcut: string } & React.ComponentProps<typeof Button>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} {...props} />
      </TooltipTrigger>
      <TooltipContent>
        {label} <kbd className="ml-1 font-sans opacity-70">{shortcut}</kbd>
      </TooltipContent>
    </Tooltip>
  );
}

/** The bar at the top: the name, the state of the calculation, and the actions on the full config. */
export function Header({ isPending, canUndo, canRedo, onUndo, onRedo, onReset, shareLink }: HeaderProps) {
  const isMac = navigator.platform.startsWith("Mac");
  return (
    <header className="sticky top-0 z-20 flex h-(--header-height) items-center gap-2 border-b bg-background px-4">
      <h1 className="text-base font-semibold tracking-tight">Color</h1>
      {/* The region is always there, so that a screen reader tells each change. */}
      <p role="status" className="ml-2 flex items-center gap-1.5 text-sm text-muted-foreground">
        {isPending && (
          <>
            <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            {/* On a small screen only the icon shows; a screen reader still reads the text. */}
            <span className="max-sm:sr-only">Calculating…</span>
          </>
        )}
      </p>
      <div className="ml-auto flex items-center gap-1">
        {/* aria-disabled keeps the focus on the button when the last step is undone. */}
        <IconButton label="Undo" shortcut={isMac ? "⌘Z" : "Ctrl+Z"} aria-disabled={!canUndo} className="aria-disabled:opacity-40" onClick={onUndo}>
          <Undo2Icon aria-hidden="true" />
        </IconButton>
        <IconButton label="Redo" shortcut={isMac ? "⇧⌘Z" : "Ctrl+Shift+Z"} aria-disabled={!canRedo} className="aria-disabled:opacity-40" onClick={onRedo}>
          <Redo2Icon aria-hidden="true" />
        </IconButton>
        <Button variant="ghost" className="max-sm:hidden" onClick={onReset}>
          <RotateCcwIcon aria-hidden="true" />
          Reset
        </Button>
        <CopyButton variant="outline" className="ml-2" icon={LinkIcon} label="Copy link" text={shareLink} />
      </div>
    </header>
  );
}
