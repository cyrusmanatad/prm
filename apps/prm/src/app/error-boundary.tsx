import { Component, type ReactNode } from 'react';
import { Button } from '@weavdash/ui/button';
import { PageState } from '@weavdash/ui/page-state';

/** Never receives the error, so its text cannot reach the user. React already logs it to the console. */
function ErrorScreen({ title }: { title: string }) {
    return (
        <PageState
            kind="error"
            heading="h1"
            title={title}
            actions={<Button onClick={() => window.location.reload()}>Reload page</Button>}
        >
            <p>Something went wrong. Reload the page to try again.</p>
        </PageState>
    );
}

/** The router shows this for an error in a screen. The shell stays, and with it the way to other pages. */
export function RouteError() {
    return <ErrorScreen title="This page could not be shown" />;
}

/** For a route without a shell around it. */
export function PageError() {
    return (
        <main id="main" tabIndex={-1}>
            <RouteError />
        </main>
    );
}

/** Last resort around the whole app, for errors that no route handles. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    override state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    override render() {
        if (!this.state.failed) return this.props.children;
        return (
            <main id="main" tabIndex={-1}>
                <ErrorScreen title="WeavDash stopped working" />
            </main>
        );
    }
}
