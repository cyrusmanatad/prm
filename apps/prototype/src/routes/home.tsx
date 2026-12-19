import { createRoute, Link } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { Wordmark } from '@weavdash/ui/logo';
import { ArrowRight } from 'lucide-react';
import { rootRoute } from './root';

export const homeRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: Home });

/** Placeholder until the application shell. */
function Home() {
    return (
        <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-6 px-5 py-16">
            <Wordmark />
            <div className="flex flex-col gap-3">
                <h1 className="text-2xl">Interface prototype</h1>
                <p className="text-foreground-soft">
                    A place to try the new WeavDash interface before it is built. It uses invented data and is not
                    connected to your workspace.
                </p>
            </div>
            <Button asChild>
                <Link to="/components">
                    See colours, type and controls
                    <ArrowRight aria-hidden="true" />
                </Link>
            </Button>
        </main>
    );
}
