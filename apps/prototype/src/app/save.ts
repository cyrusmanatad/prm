import type { Outcome } from '../screens/leads/types';
import { showMessage, type Message } from './messages';

/**
 * Runs a write and says how it ended. A failure offers to try again. `attempt` reads the version at the moment it
 * starts, so a second try is made with the latest one.
 */
export async function save<Value>(
    attempt: () => Promise<Outcome<Value>>,
    {
        failed,
        done,
        conflict,
        again,
        stays,
    }: {
        /** What did not happen: "Fernhollow was not moved". */
        failed: string;
        done?: (value: Value) => Message;
        /** Who changed it and what is shown now. */
        conflict: () => Omit<Message, 'kind'>;
        /** Runs the whole action once more, with what the screen does before and after. */
        again: () => void;
        /** The message stays when the action leads to another page. */
        stays?: boolean;
    },
): Promise<Outcome<Value>> {
    const outcome = await attempt();
    if (outcome.ok) {
        if (done) showMessage(done(outcome.value), { stays });
    } else if (outcome.problem === 'conflict') {
        showMessage({ kind: 'conflict', ...conflict() });
    } else if (outcome.problem === 'refused') {
        showMessage({ kind: 'error', title: failed, text: outcome.message });
    } else {
        showMessage({
            kind: 'error',
            title: failed,
            text: 'WeavDash did not answer, so nothing has changed.',
            action: { label: 'Try again', run: again },
        });
    }
    return outcome;
}

/** Runs when the new state has been drawn, such as to focus a row that is back. */
export const afterDraw = (run: () => void) => requestAnimationFrame(() => setTimeout(run));
