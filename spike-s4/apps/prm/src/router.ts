import { createRouter, createRootRoute, createRoute } from "@tanstack/react-router";
import { RootLayout } from "./routes/__root";
import { IndexPage } from "./routes/index";
import { BoardPage } from "./routes/board";

const rootRoute = createRootRoute({
    component: RootLayout,
});

const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: IndexPage,
});

const boardRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/board",
    component: BoardPage,
});

const routeTree = rootRoute.addChildren([indexRoute, boardRoute]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
    interface Register {
        router: typeof router;
    }
}
