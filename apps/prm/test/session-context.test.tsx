import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { ServicesProvider, useSession, useWorkspace } from '../src/lib/session/context';
import { A, Backend, createBrowser } from './support/backend';

function Screen() {
    const { status } = useSession();
    return <p>{`${status}: ${useWorkspace().name}`}</p>;
}

test('screens read the session and the open workspace from the provider', async () => {
    const tab = createBrowser(new Backend()).openTab();
    const page = () =>
        renderToString(
            <ServicesProvider services={tab}>
                <Screen />
            </ServicesProvider>,
        );
    expect(page).toThrow('No workspace is open.');
    await tab.session.start(A);
    expect(page()).toBe('<p>signed_in: Workspace A</p>');
    expect(() => renderToString(<Screen />)).toThrow('ServicesProvider');
    tab.close();
});
