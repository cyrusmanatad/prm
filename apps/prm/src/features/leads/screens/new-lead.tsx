import { useWorkspace } from '../../../lib/session/context';
import { wordsFor } from '../lib/words';

/** Placeholder until task 5.6. */
export function NewLead() {
    const words = wordsFor(useWorkspace());
    return <h1>Add a {words.one}</h1>;
}
