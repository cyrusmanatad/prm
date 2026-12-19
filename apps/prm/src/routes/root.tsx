import { createRootRoute, Link } from '@tanstack/react-router';

export const rootRoute = createRootRoute({ notFoundComponent: NotFound });

function NotFound() {
    return (
        <main>
            <h1>Page not found</h1>
            <p>
                Check the address, or <Link to="/">go to the start page</Link>.
            </p>
        </main>
    );
}
