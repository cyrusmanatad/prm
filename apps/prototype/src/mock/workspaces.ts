import type { Experience } from '../app/view';

/** Invented people, brands and amounts. The addresses use a domain that can never exist. */
export const account = { name: 'Mara Linde', email: 'mara@linde.example' };

export const workspaces: { id: string; name: string; experience: Experience }[] = [
    { id: 'linde-studio', name: 'Mara Linde Studio', experience: 'partner' },
    { id: 'slow-table', name: 'Slow Table Letters', experience: 'partner' },
    { id: 'linde-film', name: 'Linde Photo & Film', experience: 'professional' },
    { id: 'brindlecote', name: 'Brindlecote Ceramics', experience: 'brand' },
];

/** The prototype always runs on this Thursday morning, so that due dates read the same on any day. */
export const clock = new Date('2026-12-17T09:20:00');
