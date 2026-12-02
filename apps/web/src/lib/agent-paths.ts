// The paths of the guide and of the local API. vite.config.ts imports this file before it loads the API.
// Keep it without imports: when a file that the config imports changes, the dev server restarts.

/** True when the path of a request (with or without its query) is the guide (/llms.txt) or the API (/api, /api/…). */
export function isAgentPath(url: string): boolean {
  const { pathname } = new URL(url, "http://localhost");
  return pathname === "/llms.txt" || pathname === "/api" || pathname.startsWith("/api/");
}

/**
 * The origin of a request, for the links and the guide: the Host header, and the scheme of the client.
 * Behind a proxy with HTTPS (for example Dokploy), the proxy sends `X-Forwarded-Proto: https`. Only http and https.
 */
export function originOf(headers: { readonly host?: string | undefined; readonly "x-forwarded-proto"?: string | string[] | undefined }): string {
  const forwarded = headers["x-forwarded-proto"];
  const proto = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(",")[0]?.trim();
  return `${proto === "https" ? "https" : "http"}://${headers.host ?? "localhost"}`;
}

/**
 * The host names that the preview server accepts besides localhost and IP addresses, from the variable ALLOWED_HOSTS
 * (comma-separated; ".example.com" also accepts its subdomains). Vite refuses a request for another host name.
 */
export const allowedHosts = (value: string | undefined): string[] =>
  (value ?? "")
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean);
