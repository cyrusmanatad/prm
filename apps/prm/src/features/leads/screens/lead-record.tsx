import { useWorkspace } from '../../../lib/session/context';
import { wordsFor } from '../lib/words';

/** Placeholder until task 5.6. */
export function LeadRecord() {
    const words = wordsFor(useWorkspace());
    return <h1>{words.One}</h1>;
}
