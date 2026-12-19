import { Component, type ReactNode } from 'react';
import { Button } from '@weavdash/ui/button';

/** Never receives the error, so its text cannot reach the user. React already logs it to the console. */
function ErrorScreen({ title }: { title: string }) {
    return (
        <main role="alert">
            <h1>{title}</h1>
            <p>Something went wrong. Reload the page to try again.</p>
            <Button onClick={() => window.location.reload()}>Reload page</Button>
        </main>
    );
}

/** The router shows this for an error in a route. */
export function RouteError() {
    return <ErrorScreen title="This page could not be shown" />;
}

/** Last resort around the whole app, for errors that no route handles. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    override state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    override render() {
        return this.state.failed ? <ErrorScreen title="WeavDash stopped working" /> : this.props.children;
    }
}
