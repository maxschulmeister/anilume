// The paths of the guide and of the local API. vite.config.ts imports this file before it loads the API.
// Keep it without imports: when a file that the config imports changes, the dev server restarts.

/** True when the path of a request (with or without its query) is the guide (/llms.txt) or the API (/api, /api/…). */
export function isAgentPath(url: string): boolean {
  const { pathname } = new URL(url, "http://localhost");
  return pathname === "/llms.txt" || pathname === "/api" || pathname.startsWith("/api/");
}
