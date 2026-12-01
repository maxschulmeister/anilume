import { ConfigError, parseConfig, validateCategories, type Config, type ShadcnRoles } from "@color/engine";
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { NAME } from "./edits.ts";
import { CHART_COUNT, singleRoles, type Role } from "./roles.ts";

/** The version of the link format. It also keeps the value from looking like JSON to the router. */
const PREFIX = "v1.";
/** Longer values are refused before they are inflated. */
const MAX_LENGTH = 20_000;
/** The longest config that the app and the API read as plain JSON. */
export const MAX_JSON_LENGTH = 20_000;

export type Decoded = { readonly ok: true; readonly config: Config } | { readonly ok: false; readonly message: string };

const toBase64Url = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));

/** The config as a short text for a link: compressed JSON in base64url. */
export function encodeConfig(config: Config): string {
  return PREFIX + toBase64Url(deflateSync(strToU8(JSON.stringify(config)), { level: 9 }));
}

/** Reads a config from a link. A bad value gives a message, not an error. */
export function decodeConfig(text: string): Decoded {
  if (!text.startsWith(PREFIX)) return { ok: false, message: "The link format is not known." };
  if (text.length > MAX_LENGTH) return { ok: false, message: "The link is too long." };
  let json: unknown;
  try {
    json = JSON.parse(strFromU8(inflateSync(fromBase64Url(text.slice(PREFIX.length)))));
  } catch {
    return { ok: false, message: "The link is damaged." };
  }
  return checked(json);
}

/** Reads a plain JSON config, for example from `?config=` in a link. A bad value gives a message, not an error. */
export function readConfigJson(text: string): Decoded {
  if (text.length > MAX_JSON_LENGTH) return { ok: false, message: `The config is too long. Use ${MAX_JSON_LENGTH} characters or fewer.` };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return { ok: false, message: `The config is not valid JSON: ${(error as Error).message}.` };
  }
  return checked(json);
}

function checked(json: unknown): Decoded {
  try {
    return { ok: true, config: checkConfig(json) };
  } catch (error) {
    if (error instanceof ConfigError) return { ok: false, message: error.message };
    throw error;
  }
}

/** Parses a config from outside the app. The categories are checked too, because the ladder samples them on the page. */
export function checkConfig(json: unknown): Config {
  const config = parseConfig(json);
  try {
    if (config.categories) validateCategories(config.categories);
  } catch (error) {
    throw new ConfigError((error as Error).message);
  }
  return config;
}

// The shadcn/ui roles in the link, for example `primary.brand_charts.a.b.c.d.e`.
// A palette name has letters, digits and hyphens only, so `.` and `_` can divide the parts.

const MAX_ROLES_LENGTH = 1000;

/** The chosen roles as a text for the link. Undefined when no role is chosen. */
export function encodeRoles(roles: ShadcnRoles): string | undefined {
  const parts = [
    ...singleRoles.flatMap((role) => (roles[role] === undefined ? [] : [`${role}.${roles[role]}`])),
    ...(roles.charts?.length ? [`charts.${roles.charts.join(".")}`] : []),
  ];
  return parts.length > 0 ? parts.join("_") : undefined;
}

/** Reads the roles from a link. A part that is not valid is ignored. The palettes are checked later, against the result. */
export function decodeRoles(text: string | undefined): ShadcnRoles {
  if (text === undefined || text.length > MAX_ROLES_LENGTH) return {};
  const roles: { -readonly [K in keyof ShadcnRoles]: ShadcnRoles[K] } = {};
  for (const part of text.split("_")) {
    const [role, ...names] = part.split(".");
    if (names.length === 0 || !names.every((name) => NAME.test(name))) continue;
    if (role === "charts" && names.length <= CHART_COUNT) roles.charts = names;
    else if (names.length === 1 && singleRoles.some((single) => single === role)) roles[role as Role] = names[0]!;
  }
  return roles;
}
