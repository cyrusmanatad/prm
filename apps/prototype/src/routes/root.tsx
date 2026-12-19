import { createRootRoute, Link } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';

export const rootRoute = createRootRoute({ notFoundComponent: NotFound });

function NotFound() {
    return (
        <main className="mx-auto flex max-w-md flex-col items-start gap-4 px-5 py-20">
            <h1>Page not found</h1>
            <p className="text-foreground-soft">This address is not part of the prototype.</p>
            <Button asChild variant="secondary">
                <Link to="/">Go to the start page</Link>
            </Button>
        </main>
    );
}
