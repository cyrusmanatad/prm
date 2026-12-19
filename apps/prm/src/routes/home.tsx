import { createRoute } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { rootRoute } from './root';

export const homeRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: Home });

/** Placeholder until the first product screen. */
function Home() {
    return (
        <main>
            <h1>WeavDash workspace</h1>
            <Button>Sample button</Button>
        </main>
    );
}
