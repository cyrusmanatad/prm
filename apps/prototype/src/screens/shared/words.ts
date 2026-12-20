/** One word for the people a creator sells to: the navigation of a Professional says "Clients". */
export interface Words {
    /** The part of the address. */
    page: string;
    one: string;
    many: string;
    One: string;
    Many: string;
    /** The label of the name. */
    name: string;
}

const LEADS: Words = { page: 'leads', one: 'lead', many: 'leads', One: 'Lead', Many: 'Leads', name: 'Brand name' };
const CLIENTS: Words = {
    page: 'clients',
    one: 'client',
    many: 'clients',
    One: 'Client',
    Many: 'Clients',
    name: 'Client name',
};

export const wordsFor = (professional: boolean) => (professional ? CLIENTS : LEADS);
