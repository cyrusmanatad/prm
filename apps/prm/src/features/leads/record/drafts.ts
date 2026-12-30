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

/** A lead that is being added, also when its form was left. */
export interface Saving {
    draft: number;
    name: string;
}

const sent = (draft: number, name: string) => `${draft} ${plain(name)}`;

/**
 * Leads that were typed and not added, for the next time. Each form writes to its own draft, and what is being saved or
 * is not clear stands apart from what is typed. So a form that is empty, or that comes later, takes nothing away from
 * another.
 */
export class Drafts {
    readonly #typed = new Map<number, LeadForm>();
    /** Drafts and names of saves that had no clear result. Known also when the warning is gone, but the text is not. */
    readonly #unsure = new Set<string>();
    readonly #listeners = new Set<() => void>();
    #unclear: readonly Unclear[] = [];
    #saving: readonly Saving[] = [];
    #last = 0;

    /** The draft that a form goes on with, or a new one. */
    next(): { id: number; form: LeadForm | null; isUnsure: boolean } {
        const [first] = this.#typed;
        return first
            ? { id: first[0], form: first[1], isUnsure: this.#unsure.has(sent(first[0], first[1].brand_name)) }
            : { id: (this.#last += 1), form: null, isUnsure: false };
    }

    /** `null`: nothing is typed, or it is being saved. Nobody could tell then whether it still has to be added. */
    write(id: number, form: LeadForm | null): void {
        if (form) this.#typed.set(id, form);
        else this.#typed.delete(id);
    }

    /** A form saves one lead at a time. Call what it returns when the save has ended. */
    startSaving(saving: Saving): () => void {
        this.#saving = [...this.#saving, saving];
        this.#tell();
        return () => {
            this.#saving = this.#saving.filter((other) => other !== saving);
            this.#tell();
        };
    }

    addUnclear(result: Unclear): void {
        const isOther = ({ draft, name }: Unclear) => draft !== result.draft || plain(name) !== plain(result.name);
        this.#unsure.add(sent(result.draft, result.name));
        this.#unclear = [...this.#unclear.filter(isOther), result];
        this.#tell();
    }

    /** A lead with this name was added, although the form showed what was unclear about it. The other names stay. */
    added(id: number, added: string): void {
        this.write(id, null);
        this.#unclear = this.#unclear.filter(({ name }) => plain(name) !== plain(added));
        this.#tell();
    }

    /** Throws away the text of this form and the warnings that it showed. The text of another form stays. */
    discard(id: number, shown: readonly Unclear[]): void {
        this.write(id, null);
        this.#unclear = this.#unclear.filter((result) => !shown.includes(result));
        this.#tell();
    }

    readonly unclear = (): readonly Unclear[] => this.#unclear;
    readonly saving = (): readonly Saving[] => this.#saving;

    readonly subscribe = (listener: () => void): (() => void) => {
        this.#listeners.add(listener);
        return () => this.#listeners.delete(listener);
    };

    #tell(): void {
        this.#listeners.forEach((listener) => listener());
    }
}
