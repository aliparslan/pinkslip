import { createRouter } from "@tanstack/react-router";
import { DataProvider, createAppQueryClient } from "@pinkslip/data";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { routeTree } from "./routeTree.gen";
import { RouteErrorPage } from "./features/states/PageStates";
import { PageLoading } from "./features/states/LoadStates";
import { createWebApiClient } from "./platform/api";
import { SPLIT_QUERY } from "./features/split/media";
import type { RouterContext } from "./platform/router-context";

export function getRouter() {
  // Per request on the server: no cache or client is shared between requests.
  const queryClient = createAppQueryClient();
  const api = createWebApiClient();
  const context: RouterContext = { api, queryClient };

  const router = createRouter({
    routeTree,
    context,
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    defaultViewTransition: {
      types: ({ fromLocation, toLocation, pathChanged }): string[] | false => {
        if (!pathChanged || !fromLocation || typeof window === "undefined"
          || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
        const page = (pathname: string) => router.getMatchedRoutes(pathname)[2]?.options.staticData?.page;
        const from = page(fromLocation.pathname);
        const to = page(toLocation.pathname);
        if (!from || !to || from.depth === to.depth) return false;
        if (from.split && to.split && window.matchMedia(SPLIT_QUERY).matches) return false;
        return [to.depth > from.depth ? "deeper" : "shallower"];
      },
    },
    defaultErrorComponent: RouteErrorPage,
    defaultPendingComponent: () => <PageLoading />,
    Wrap: ({ children }) => <DataProvider api={api}>{children}</DataProvider>,
  });
  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register { router: ReturnType<typeof getRouter>; }
}
