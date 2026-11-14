import type { Mode } from "@color/engine";
import { useMemo, type CSSProperties, type ReactNode } from "react";
import { useGamut } from "@/hooks/use-media";
import { themeTokens, type PreviewRoles } from "@/lib/roles";
import { cn } from "@/lib/utils";

interface ThemeScopeProps {
  readonly roles: PreviewRoles;
  readonly mode: Mode;
  readonly className?: string;
  readonly children: ReactNode;
}

/**
 * Shows its content in the colors of the result, in one mode.
 * It sets the shadcn/ui variables, so each component inside uses the new colors.
 */
export function ThemeScope({ roles, mode, className, children }: ThemeScopeProps) {
  const gamut = useGamut();
  const tokens = useMemo(() => themeTokens(roles, mode, gamut) as CSSProperties, [roles, mode, gamut]);
  return (
    <div className={cn(mode, "bg-background text-foreground", className)} style={tokens}>
      {children}
    </div>
  );
}
