import { plain } from '../lib/plain-name';
import type { Problem } from '../move/problem';
import type { LeadForm } from './lead-form';

/** A lead that may have been added after all. */
export interface Unclear {
    /** The draft that it was sent from. */
    draft: number;
    name: string;
    problem: Problem;
}

/**
 * Leads that were typed and not added, for the next time. Each form writes to its own draft, and results that are not
 * clear stand apart from what is typed. So a form that is empty, or that comes later, takes nothing away from another.
 */
export class Drafts {
    readonly #typed = new Map<number, LeadForm>();
    readonly #listeners = new Set<() => void>();
    #unclear: readonly Unclear[] = [];
    #last = 0;

    /** The draft that a form goes on with, or a new one. */
    next(): { id: number; form: LeadForm | null } {
        const [first] = this.#typed;
        return first ? { id: first[0], form: first[1] } : { id: (this.#last += 1), form: null };
    }

    /** `null`: nothing is typed, or it is being saved. Nobody could tell then whether it still has to be added. */
    write(id: number, form: LeadForm | null): void {
        if (form) this.#typed.set(id, form);
        else this.#typed.delete(id);
    }

    addUnclear(result: Unclear): void {
        const isOther = ({ draft, name }: Unclear) => draft !== result.draft || plain(name) !== plain(result.name);
        this.#change([...this.#unclear.filter(isOther), result]);
    }

    /** It was added, so what was unclear about it is over. */
    added(id: number): void {
        this.write(id, null);
        this.#change(this.#unclear.filter(({ draft }) => draft !== id));
    }

    /** Thrown away, together with every unclear result, because the form showed them all. */
    discard(id: number): void {
        for (const { draft } of this.#unclear) this.write(draft, null);
        this.write(id, null);
        this.#change([]);
    }

    readonly unclear = (): readonly Unclear[] => this.#unclear;

    readonly subscribe = (listener: () => void): (() => void) => {
        this.#listeners.add(listener);
        return () => this.#listeners.delete(listener);
    };

    #change(unclear: readonly Unclear[]): void {
        this.#unclear = unclear;
        this.#listeners.forEach((listener) => listener());
    }
}
