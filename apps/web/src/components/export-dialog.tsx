import { toCss, toJson, toShadcn, toTailwind } from "@color/engine";
import { ChevronRightIcon, DownloadIcon } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useApp } from "@/components/app-context";
import { CopyButton } from "@/components/copy-button";
import { OptionField } from "@/components/editor/fields";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CHART_COUNT, chooseChart, chooseRole, exportRoles, rolePalettes, selectRoles, singleRoles, type Role } from "@/lib/roles";

const Code = ({ children }: { children: ReactNode }) => <code className="font-mono text-[0.8125rem] whitespace-nowrap text-foreground">{children}</code>;

/** Each format, with one line that says where the code goes. */
const formats = [
  { id: "css", label: "CSS", file: "colors.css", type: "text/css", about: <>Add it to your stylesheet. Use the colors as <Code>var(--brand-9)</Code>.</> },
  { id: "tailwind", label: "Tailwind", file: "tailwind-colors.css", type: "text/css", about: <>Add it after <Code>@import "tailwindcss"</Code>. Use classes such as <Code>bg-brand-9</Code>.</> },
  { id: "shadcn", label: "shadcn/ui", file: "shadcn-theme.css", type: "text/css", about: <>Replace the color variables in the <Code>globals.css</Code> of your project.</> },
  { id: "json", label: "JSON", file: "color.json", type: "application/json", about: <>Your settings, for the library and the command-line tool.</> },
] as const;

type FormatId = (typeof formats)[number]["id"];

function download(text: string, file: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = file;
  link.click();
  // Some browsers cancel the download when the URL goes away at once.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const roleLabels: Record<Role, string> = { primary: "Primary", neutral: "Neutral", destructive: "Destructive" };

/** The color of each shadcn/ui role. The preview uses the same roles. */
function Roles() {
  const { result, isStale, roles, setRoles } = useApp();
  if (!result) return null;
  const selection = selectRoles(result, roles);
  const palettes = rolePalettes(result).map((p) => ({ value: p.name, label: p.name }));
  // A role without a color shows an empty option, which the user cannot select.
  const options = (name: string | undefined) => (name === undefined ? [{ value: "", label: "No color", isDisabled: true }, ...palettes] : palettes);
  const row = "grid grid-cols-2 gap-2 sm:grid-cols-5";
  return (
    <Collapsible>
      <CollapsibleTrigger className="group -mx-1 flex items-center gap-1 rounded-md px-1 py-0.5 text-sm font-medium">
        <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
        Roles
      </CollapsibleTrigger>
      <CollapsibleContent>
        {/* A choice starts from the roles of the result. While the engine works on a newer config, the choice waits. */}
        <fieldset disabled={isStale} className="flex flex-col gap-2 pt-2">
          <legend className="sr-only">Roles</legend>
          <div className={row}>
            {singleRoles.map((role) => {
              const name = selection[role]?.name;
              return <OptionField key={role} label={roleLabels[role]} value={name ?? ""} options={options(name)} onChange={(value) => setRoles(chooseRole(result, roles, role, value))} />;
            })}
          </div>
          <div className={row}>
            {Array.from({ length: CHART_COUNT }, (_, index) => {
              const name = selection.charts[index]?.name;
              return (
                <OptionField
                  key={index}
                  label={`Chart ${index + 1}`}
                  value={name ?? ""}
                  options={options(name)}
                  // The chart colors fill from the first place.
                  isDisabled={index > selection.charts.length}
                  onChange={(value) => setRoles(chooseChart(result, roles, index, value))}
                />
              );
            })}
          </div>
        </fieldset>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** The code of the colors in each format, to copy or to download. */
function Output() {
  const { result, resultConfig, isStale, roles } = useApp();
  const [id, setId] = useState<FormatId>("css");
  const format = formats.find((f) => f.id === id)!;

  const output = useMemo((): { text: string } | { problem: string } | null => {
    if (!result || !resultConfig) return null;
    try {
      if (id === "css") return { text: toCss(result) };
      if (id === "tailwind") return { text: toTailwind(result) };
      if (id === "shadcn") return { text: toShadcn(result, exportRoles(selectRoles(result, roles))) };
      return { text: toJson(resultConfig) };
    } catch (error) {
      return { problem: error instanceof Error ? error.message : String(error) };
    }
  }, [id, result, resultConfig, roles]);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ToggleGroup type="single" variant="outline" size="sm" spacing={0} aria-label="Format" value={id} onValueChange={(value) => value && setId(value as FormatId)}>
        {formats.map((f) => (
          <ToggleGroupItem key={f.id} value={f.id}>
            {f.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p className="text-sm text-pretty text-muted-foreground">{format.about}</p>
      {id === "shadcn" && <Roles />}
      {output === null ? null : "problem" in output ? (
        <div role="alert" className="rounded-xl border border-warning-6 bg-warning-3 px-3 py-2 text-sm">
          <p className="font-medium text-warning-11">These colors cannot make a {format.label} theme.</p>
          <p>{output.problem}.</p>
        </div>
      ) : (
        <>
          <pre
            tabIndex={0}
            role="region"
            aria-label={`${format.label} code`}
            className="max-h-[45dvh] overflow-auto rounded-xl bg-muted p-4 font-mono text-xs leading-relaxed"
          >
            {output.text}
          </pre>
          {/* The code belongs to the result. While the engine works on a newer config, copy and download wait. */}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={isStale} onClick={() => download(output.text, format.file, format.type)}>
              <DownloadIcon aria-hidden="true" />
              Download
            </Button>
            <CopyButton text={() => output.text} label="Copy" disabled={isStale} />
          </div>
        </>
      )}
    </div>
  );
}

/** The one primary button of the screen, and the dialog with the code. */
export function ExportDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button className="ml-1">Export</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Export</DialogTitle>
          <DialogDescription className="sr-only">The code of your colors, to copy or to download.</DialogDescription>
        </DialogHeader>
        <Output />
      </DialogContent>
    </Dialog>
  );
}
