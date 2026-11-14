import { RouterProvider, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import type { ShadcnRoles } from "@color/engine";
import { StrictMode, useCallback, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { App, tabs, type Tab } from "@/components/app";
import { decodeRoles, encodeRoles } from "@/lib/url";
import "@/styles/app.css";

interface Search {
  /** The config, as made by `encodeConfig`. */
  readonly c?: string | undefined;
  /** The shadcn/ui roles, as made by `encodeRoles`. */
  readonly r?: string | undefined;
  readonly tab?: Tab | undefined;
}

const isTab = (value: unknown): value is Tab => tabs.includes(value as Tab);

const rootRoute = createRootRoute();
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  // Each key is set, also to undefined: the router keeps the raw value of a key that is not there.
  // The router reads a value such as 123 as a number. As text, it gets the message for a bad link.
  validateSearch: (search: Record<string, unknown>): Search => ({
    c: search.c === undefined || typeof search.c === "string" ? search.c : JSON.stringify(search.c),
    r: typeof search.r === "string" ? search.r : undefined,
    tab: isTab(search.tab) ? search.tab : undefined,
  }),
  component: Index,
});

/** The link holds the state: the config, the shadcn/ui roles and the open view. A change replaces the entry in the browser history. */
function Index() {
  const { c, r, tab } = indexRoute.useSearch();
  const roles = useMemo(() => decodeRoles(r), [r]);
  const navigate = indexRoute.useNavigate();
  // Only the search changes, so the page keeps its scroll position.
  const set = useCallback(
    (change: Search) => void navigate({ search: (previous) => ({ ...previous, ...change }), replace: true, resetScroll: false }),
    [navigate],
  );
  const onLinkChange = useCallback((link: string | undefined) => set({ c: link }), [set]);
  const onRolesChange = useCallback((next: ShadcnRoles) => set({ r: encodeRoles(next) }), [set]);
  const onTabChange = useCallback((next: Tab) => set({ tab: next === "preview" ? undefined : next }), [set]);
  return <App link={c} roles={roles} tab={tab ?? "preview"} onLinkChange={onLinkChange} onRolesChange={onRolesChange} onTabChange={onTabChange} />;
}

const router = createRouter({ routeTree: rootRoute.addChildren([indexRoute]) });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
