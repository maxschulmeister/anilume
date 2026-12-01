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

/** A config value of the link as text. The router reads JSON in a value, so a value can be a number or an object here. */
const asText = (value: unknown) => (value === undefined || typeof value === "string" ? value : JSON.stringify(value));

const rootRoute = createRootRoute();
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  // Each key is set, also to undefined: the router keeps the raw value of a key that is not there.
  // A config value that is not text gets the checks of the link as text: for example 123 gets the message for a bad link.
  validateSearch: (search: Record<string, unknown>): Search => ({
    c: asText(search.c),
    r: typeof search.r === "string" ? search.r : undefined,
    config: asText(search.config),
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
