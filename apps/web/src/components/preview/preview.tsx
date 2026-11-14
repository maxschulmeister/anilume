import { useMemo } from "react";
import { useApp } from "@/components/app-context";
import { modes } from "@/lib/defaults";
import { previewRoles } from "@/lib/roles";
import { ExampleApp } from "./example-app";
import { ThemeScope } from "./theme-scope";

/** The example interface in light and dark mode, side by side. */
export function Preview() {
  const { result, roles: chosen } = useApp();
  const roles = useMemo(() => (result ? previewRoles(result, chosen) : null), [result, chosen]);
  if (!result) return null;
  if (!roles) return <p className="py-16 text-center text-sm text-muted-foreground">No palette has steps. Give a category one or more steps.</p>;

  return (
    <div className="@container flex flex-col gap-3">
      <h2 className="sr-only">Preview</h2>
      <p className="max-w-prose text-sm text-pretty text-muted-foreground">
        An example interface in your colors. Primary: “{roles.primary.name}”. Neutral: “{roles.neutral.name}”. Destructive: “{roles.semantic.negative?.name ?? "none"}”. The other status colors come
        from the palettes warning, positive and info. To change the roles, open the shadcn/ui export.
      </p>
      <div className="grid gap-4 @4xl:grid-cols-2">
        {modes.map((mode) => (
          <section key={mode} aria-label={mode === "light" ? "Preview in light mode" : "Preview in dark mode"} className="flex flex-col gap-1.5">
            <h3 className="text-xs font-medium text-muted-foreground">{mode === "light" ? "Light" : "Dark"}</h3>
            <ThemeScope roles={roles} mode={mode} className="overflow-hidden rounded-xl outline -outline-offset-1 outline-black/10 dark:outline-white/10">
              <ExampleApp roles={roles} />
            </ThemeScope>
          </section>
        ))}
      </div>
    </div>
  );
}
