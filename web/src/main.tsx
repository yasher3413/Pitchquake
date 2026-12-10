import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, Outlet, RouterProvider } from "react-router";
import { LeagueProvider } from "./lib/league";
import "./index.css";
import { Shell } from "./components/Shell";
import { Home } from "./pages/Home";
import { NotFound } from "./pages/NotFound";
import { RouteError } from "./components/RouteError";
import { Loading } from "./components/PageState";

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: true, staleTime: 10_000 } },
});

const EPL = { key: "epl", base: "/premier-league" };

const router = createBrowserRouter([
  {
    element: <Shell />,
    errorElement: <RouteError />,
    hydrateFallbackElement: <Loading />,
    children: [
      { path: "/", element: <Home /> },
      // Everything but the table loads on demand.
      { path: "/matchday", lazy: async () => ({ Component: (await import("./pages/Matchday")).Matchday }) },
      { path: "/replay", lazy: async () => ({ Component: (await import("./pages/Replay")).ReplayIndex }) },
      { path: "/replay/:id", lazy: async () => ({ Component: (await import("./pages/Replay")).ReplayPage }) },
      {
        path: "/replay/:id/match/:mid",
        lazy: async () => ({ Component: (await import("./pages/ReplayMatchPage")).ReplayMatchPage }),
      },
      { path: "/match/:id", lazy: async () => ({ Component: (await import("./pages/MatchPage")).MatchPage }) },
      { path: "/team/:code", lazy: async () => ({ Component: (await import("./pages/TeamPage")).TeamPage }) },
      { path: "/quake/:id", lazy: async () => ({ Component: (await import("./pages/QuakePage")).QuakePage }) },
      { path: "/how-it-works", lazy: async () => ({ Component: (await import("./pages/Method")).Method }) },
      {
        path: "/premier-league",
        element: (
          <LeagueProvider value={EPL}>
            <Outlet />
          </LeagueProvider>
        ),
        children: [
          { index: true, lazy: async () => ({ Component: (await import("./pages/LeagueHome")).LeagueHome }) },
          { path: "team/:code", lazy: async () => ({ Component: (await import("./pages/TeamPage")).TeamPage }) },
          { path: "match/:id", lazy: async () => ({ Component: (await import("./pages/MatchPage")).MatchPage }) },
        ],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
