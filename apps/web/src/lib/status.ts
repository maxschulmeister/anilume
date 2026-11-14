// The status roles and the names that each role knows.

export const semanticRoles = ["negative", "warning", "positive", "info"] as const;
export type SemanticRole = (typeof semanticRoles)[number];

/** The names of each status role. The first name is the name of the preset. */
export const semanticNames: Record<SemanticRole, readonly string[]> = {
  negative: ["negative", "destructive", "danger", "error"],
  warning: ["warning", "caution"],
  positive: ["positive", "success"],
  info: ["info", "information"],
};

/** Each name that the status roles know, for example "negative" and "danger". */
export const statusNames: readonly string[] = Object.values(semanticNames).flat();

/** The status role of a palette name. Undefined for a name that no role knows. */
export const statusRole = (name: string): SemanticRole | undefined => semanticRoles.find((role) => semanticNames[role].includes(name));
