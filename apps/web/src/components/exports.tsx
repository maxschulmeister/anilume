import { toCss, toJson, toShadcn, toTailwind } from "@color/engine";
import { DownloadIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useApp } from "@/components/app-context";
import { OptionField } from "@/components/editor/fields";
import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { chooseChart, chooseRole, exportRoles, rolePalettes, selectRoles, type Role } from "@/lib/roles";

const formats = [
  { id: "css", label: "CSS variables", file: "colors.css", type: "text/css", about: "The steps of each palette as CSS variables, such as --brand-9 and --brand-a9. Light mode on :root, dark mode on .dark." },
  { id: "tailwind", label: "Tailwind v4", file: "tailwind-colors.css", type: "text/css", about: "The CSS variables and a Tailwind CSS v4 theme, for classes such as bg-brand-9." },
  { id: "shadcn", label: "shadcn/ui", file: "shadcn-theme.css", type: "text/css", about: "The color variables of a shadcn/ui theme. Your radius stays in your own stylesheet." },
  { id: "json", label: "JSON config", file: "color.json", type: "application/json", about: "The config. The library and the command-line tool make the same colors from it." },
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

const roleLabels: readonly { role: Role; label: string }[] = [
  { role: "primary", label: "Primary" },
  { role: "neutral", label: "Neutral" },
  { role: "destructive", label: "Destructive" },
];
const CHARTS = 5;

/** The palette of each shadcn/ui role. The preview uses the same roles. */
function Roles() {
  const { result, roles, setRoles } = useApp();
  if (!result) return null;
  const selection = selectRoles(result, roles);
  const palettes = rolePalettes(result).map((p) => ({ value: p.name, label: p.name }));
  // A role without a palette shows an empty option, which the user cannot select.
  const options = (name: string | undefined) => (name === undefined ? [{ value: "", label: "No palette", isDisabled: true }, ...palettes] : palettes);
  const row = "grid grid-cols-2 gap-2 sm:grid-cols-5";
  return (
    <fieldset className="flex max-w-3xl flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">Palettes of the roles</legend>
      <div className={row}>
        {roleLabels.map(({ role, label }) => {
          const name = selection[role]?.name;
          return <OptionField key={role} label={label} value={name ?? ""} options={options(name)} onChange={(value) => setRoles(chooseRole(result, roles, role, value))} />;
        })}
      </div>
      <div className={row}>
        {Array.from({ length: CHARTS }, (_, index) => {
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
  );
}

/** The result in each export format, to copy or to download. */
export function Exports() {
  const { result, resultConfig, roles } = useApp();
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
  if (!output) return null;

  return (
    <div className="flex flex-col gap-3">
      <h2 className="sr-only">Export</h2>
      <ToggleGroup type="single" variant="outline" size="sm" className="max-w-full flex-wrap gap-y-1" aria-label="Export format" value={id} onValueChange={(value) => value && setId(value as FormatId)}>
        {formats.map((f) => (
          <ToggleGroupItem key={f.id} value={f.id}>
            {f.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p className="max-w-prose text-sm text-pretty text-muted-foreground">{format.about}</p>
      {id === "shadcn" && <Roles />}
      {"problem" in output ? (
        <div role="alert" className="max-w-prose rounded-xl border border-warning-6 bg-warning-3 px-3 py-2 text-sm">
          <p className="font-medium text-warning-11">This config cannot make a {format.label} theme.</p>
          <p>{output.problem}.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={() => output.text} label={`Copy ${format.label}`} />
            <Button variant="outline" onClick={() => download(output.text, format.file, format.type)}>
              <DownloadIcon aria-hidden="true" />
              Download {format.file}
            </Button>
          </div>
          <pre
            tabIndex={0}
            role="region"
            aria-label={`${format.label} export`}
            className="max-h-[60dvh] overflow-auto rounded-xl bg-muted p-4 font-mono text-xs leading-relaxed"
          >
            {output.text}
          </pre>
        </>
      )}
    </div>
  );
}
