import { Outlet, Link } from "@tanstack/react-router";

export function RootLayout() {
    return (
        <div className="min-h-screen bg-background text-foreground">
            <nav className="border-b p-4 flex gap-4">
                <Link
                    to="/"
                    className="font-medium hover:underline"
                    activeProps={{ className: "font-bold underline" }}
                >
                    Home
                </Link>
                <Link
                    to="/board"
                    className="font-medium hover:underline"
                    activeProps={{ className: "font-bold underline" }}
                >
                    Board (Drag Demo)
                </Link>
            </nav>
            <main className="p-4">
                <Outlet />
            </main>
        </div>
    );
}
