import type { Workspace } from '../../../lib/contracts/session.ts';

/** What a creator sells to: a Professional says "client". */
export interface Words {
    one: string;
    many: string;
    One: string;
    Many: string;
    /** The label of the name. */
    name: string;
}

const LEADS: Words = { one: 'lead', many: 'leads', One: 'Lead', Many: 'Leads', name: 'Brand name' };
const CLIENTS: Words = { one: 'client', many: 'clients', One: 'Client', Many: 'Clients', name: 'Client name' };

export const wordsFor = ({ experience }: Pick<Workspace, 'experience'>): Words =>
    experience === 'professional' ? CLIENTS : LEADS;
