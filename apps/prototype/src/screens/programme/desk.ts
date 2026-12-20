import type { PartSearch } from './model';
import type { Programme, ProgrammeDesk } from './types';

/** What every screen of this part gets: the records, what can be done with them, and where the links go. */
export interface Desk {
    programme: Programme;
    /** The writes. Null while this person may only read. */
    act: ProgrammeDesk | null;
    /** What takes something back. It stays possible when the subscription has ended and nothing can be shared or changed. */
    stop: Pick<ProgrammeDesk, 'withdraw' | 'endPartnership'> | null;
    now: Date;
    /** The address of a page in this workspace and view, with the open part or filter if given. */
    href: (page: string, search?: PartSearch & { lead?: string }) => string;
    /** Says how something ended. `stays` keeps it over the next page. */
    say: (title: string, text?: string, stays?: boolean) => void;
    /** Says that someone else was first, and what is shown now. */
    warn: (title: string, text: string) => void;
    /** Goes to another page. `replace` leaves no way back to this one. */
    go: (address: string, replace?: boolean) => void;
}
