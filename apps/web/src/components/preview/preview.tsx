import { useMemo } from "react";
import { useApp } from "@/components/app-context";
import { previewRoles } from "@/lib/roles";
import { ExampleApp } from "./example-app";
import { ThemeScope } from "./theme-scope";

/** The example interface in your colors, in the mode on the screen, on your background. */
export function Preview() {
  const { result, roles: chosen, mode } = useApp();
  const roles = useMemo(() => (result ? previewRoles(result, chosen) : null), [result, chosen]);
  if (!result) return <div aria-hidden="true" className="h-[32rem] rounded-xl bg-muted" />;
  if (!roles) return <p className="py-16 text-center text-sm text-muted-foreground">No color has steps. Give a group one or more steps.</p>;

  return (
    <ThemeScope roles={roles} mode={mode} className="overflow-hidden rounded-xl outline -outline-offset-1 outline-black/10 dark:outline-white/10">
      <ExampleApp roles={roles} />
    </ThemeScope>
  );
}
