import { useWorkspace } from '../../../lib/session/context';
import { wordsFor } from '../lib/words';

/** Placeholder until task 5.5. */
export function LeadList() {
    const words = wordsFor(useWorkspace());
    return <h1>{words.Many}</h1>;
}
