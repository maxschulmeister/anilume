import { RouterProvider, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { StrictMode, useCallback, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/components/app";
import type { Link } from "@/hooks/use-config";
import "@/styles/app.css";

interface Search {
  /** The config, as made by `encodeConfig`. */
  readonly c?: string | undefined;
  /** The shadcn/ui roles, as made by `encodeRoles`. */
  readonly r?: string | undefined;
  /** A plain JSON config, for example from an agent. The app reads it once and writes `c`. */
  readonly config?: string | undefined;
}

const rootRoute = createRootRoute();
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  // Each key is set, also to undefined: the router keeps the raw value of a key that is not there.
  // The router reads a value such as 123 as a number. As text, it gets the message for a bad link.
  validateSearch: (search: Record<string, unknown>): Search => ({
    c: search.c === undefined || typeof search.c === "string" ? search.c : JSON.stringify(search.c),
    r: typeof search.r === "string" ? search.r : undefined,
    // The router reads JSON in a value, so a config is an object here. As text, it gets the checks of the link.
    config: search.config === undefined || typeof search.config === "string" ? search.config : JSON.stringify(search.config),
  }),
  component: Index,
});

/** The link holds the state: the config and the shadcn/ui roles. A change replaces the entry in the browser history. */
function Index() {
  const { c, r, config } = indexRoute.useSearch();
  const link = useMemo(() => ({ c, r, config }), [c, r, config]);
  const navigate = indexRoute.useNavigate();
  // Only the search changes, so the page keeps its scroll position.
  const set = useCallback(
    (change: Search) => void navigate({ search: (previous) => ({ ...previous, ...change }), replace: true, resetScroll: false }),
    [navigate],
  );
  const onLinkChange = useCallback((next: Link) => set(next), [set]);
  return <App link={link} onLinkChange={onLinkChange} />;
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
