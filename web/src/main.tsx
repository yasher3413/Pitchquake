import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, RouterProvider } from "react-router";
import "./index.css";
import { Shell } from "./components/Shell";
import { Home } from "./pages/Home";
import { Matchday } from "./pages/Matchday";
import { Method } from "./pages/Method";
import { NotFound } from "./pages/NotFound";
import { QuakePage } from "./pages/QuakePage";
import { ReplayIndex, ReplayPage } from "./pages/Replay";
import { TeamPage } from "./pages/TeamPage";
import { RouteError } from "./components/RouteError";

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: true, staleTime: 10_000 } },
});

const router = createBrowserRouter([
  {
    element: <Shell />,
    errorElement: <RouteError />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/matchday", element: <Matchday /> },
      { path: "/replay", element: <ReplayIndex /> },
      { path: "/replay/:id", element: <ReplayPage /> },
      { path: "/team/:code", element: <TeamPage /> },
      { path: "/quake/:id", element: <QuakePage /> },
      { path: "/how-it-works", element: <Method /> },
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
