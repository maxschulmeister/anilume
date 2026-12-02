// The paths and the origin of the guide and of the local API. vite.config.ts and src/server/app.ts import this file before they load the API.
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
  // Node joins repeated headers with ", ": the first value is the one of the client.
  const proto = String(headers["x-forwarded-proto"] ?? "").split(",")[0]!.trim();
  return `${proto === "https" ? "https" : "http"}://${headers.host ?? "localhost"}`;
}
