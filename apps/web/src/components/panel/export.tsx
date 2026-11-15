import { toCss, toJson, toShadcn, toTailwind } from "@color/engine";
import { useMemo, useState } from "react";
import { useApp } from "@/components/app-context";
import { Icon } from "@/components/parts";
import { useCopy } from "@/hooks/use-copy";
import { exportRoles, selectRoles } from "@/lib/roles";

const formats = [
  { id: "css", label: "CSS", file: "colors.css", type: "text/css", about: "The steps of each palette as CSS variables, for example --brand-9. Light mode is on :root, dark mode on .dark." },
  { id: "tailwind", label: "Tailwind", file: "tailwind-colors.css", type: "text/css", about: "The CSS variables and a Tailwind CSS v4 theme, for classes such as bg-brand-9." },
  { id: "shadcn", label: "shadcn/ui", file: "shadcn-theme.css", type: "text/css", about: "The color variables of a shadcn/ui theme. To choose the palette of a role, click its tile in the preview." },
  { id: "json", label: "JSON", file: "color.json", type: "application/json", about: "The config. The library and the command-line tool make the same colors from it." },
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

/** The code of the theme in each format, to copy or to download. */
export function Export() {
  const { result, resultConfig, config, roles } = useApp();
  const [id, setId] = useState<FormatId>("css");
  const { isCopied, hasFailed, copy } = useCopy();
  // The output belongs to the result. While the engine works on a newer config, copy and download wait.
  const isStale = resultConfig !== config;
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
    <section className="code" aria-label="Export">
      <div className="bar">
        <div className="seg" role="radiogroup" aria-label="Format">
          {formats.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={id === f.id} onClick={() => setId(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <span className="fill" />
        {output && "text" in output && (
          <>
            <button type="button" className="btn ghost" disabled={isStale} onClick={() => void copy(output.text)}>
              <Icon name={isCopied ? "check" : "copy"} size={14} />
              <span aria-live="polite">{isCopied ? "Copied" : hasFailed ? "Copy failed" : "Copy code"}</span>
            </button>
            <button type="button" className="btn bordered" disabled={isStale} onClick={() => download(output.text, format.file, format.type)}>
              <Icon name="download" size={14} />
              Download
            </button>
          </>
        )}
      </div>
      <p>{format.about}</p>
      {!output ? (
        <p>Calculating the colors…</p>
      ) : "problem" in output ? (
        <div role="alert" className="problem">
          This theme cannot make a {format.label} file. {output.problem}.
        </div>
      ) : (
        <pre tabIndex={0} aria-label={`${format.label} code`}>
          {output.text}
        </pre>
      )}
    </section>
  );
}
