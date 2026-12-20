import type { StageValue } from '@weavdash/ui/stage';
import type { Volume } from '../app/view';
import type { Registration } from '../screens/leads/types';
import { stamp } from './leads';

const PARTNERS = {
    'tomas-rell': { name: 'Tomas Rell', since: '2026-03-09T10:00:00' },
    'ines-okafor-vale': { name: 'Ines Okafor-Vale', since: '2026-05-18T10:00:00' },
    'kofi-lanstrom': { name: 'Kofi Lanstrom', since: '2026-08-03T10:00:00' },
    'priya-dunmore': { name: 'Priya Dunmore', since: '2026-09-21T10:00:00' },
};
/** Only in a busy workspace. */
const MORE_PARTNERS = {
    'bea-quillfeather': { name: 'Bea Quillfeather', since: '2026-02-02T10:00:00' },
    'joss-amberley': { name: 'Joss Amberley', since: '2026-04-13T10:00:00' },
    'noor-vanterpool': { name: 'Noor Vanterpool', since: '2026-06-22T10:00:00' },
    'sol-everhart': { name: 'Sol Everhart', since: '2026-07-06T10:00:00' },
};
const ALL = { ...PARTNERS, ...MORE_PARTNERS };
type PartnerId = keyof typeof ALL;

/** The partners behind these leads, for the roster of the Brand. */
export const PARTNERS_OF = (volume: Volume): { id: string; name: string; since: string }[] =>
    Object.entries(volume === 'empty' ? {} : volume === 'busy' ? ALL : PARTNERS).map(([id, partner]) => ({
        id,
        ...partner,
    }));

const WINTER = { id: 'winter-tables', title: 'Winter tables' };
const SUMMARIES = [
    'Looks for tableware for a new dining room. Opens in spring.',
    'Wants a set for a tasting menu, and asks about trade prices.',
    '',
    'Interested in the speckled glaze. Needs delivery before March.',
];

function registration(
    id: string,
    display_name: string,
    partner: PartnerId,
    stage: StageValue,
    registered_at: string,
    shared_updated_at = registered_at,
    rest: Partial<Registration> = {},
): Registration {
    const summary = SUMMARIES[(id.length * 3) % SUMMARIES.length] ?? '';
    return {
        id,
        display_name,
        stage,
        registered_at,
        shared_updated_at,
        event: shared_updated_at > registered_at ? 'updated' : 'registered',
        partnership_id: partner,
        partner_name: ALL[partner].name,
        partner_since: ALL[partner].since,
        summary,
        share_contact: false,
        contact_name: null,
        contact_email: null,
        campaign: null,
        ...rest,
    };
}

const NORMAL: Registration[] = [
    registration(
        'reg-1',
        'Oatmere Kitchen',
        'tomas-rell',
        'negotiating',
        '2026-12-02T10:00:00',
        '2026-12-17T08:05:00',
        {
            summary: 'Twenty place settings for a new dining room. They compare two makers and decide in January.',
            share_contact: true,
            contact_name: 'Wren Castellow',
            contact_email: 'wren@oatmere.example',
            campaign: { ...WINTER, linked_at: '2026-12-02T10:00:00' },
        },
    ),
    registration('reg-2', 'Gullwick Guesthouse', 'ines-okafor-vale', 'lead', '2026-12-16T15:30:00'),
    registration(
        'reg-3',
        'Tarnside Supper Club',
        'tomas-rell',
        'onboarded',
        '2026-11-20T09:00:00',
        '2026-12-15T12:44:00',
        {
            campaign: { ...WINTER, linked_at: '2026-11-24T11:10:00' },
        },
    ),
    registration(
        'reg-4',
        'Merrow Street Deli',
        'kofi-lanstrom',
        'pitched',
        '2026-12-11T13:10:00',
        '2026-12-11T13:10:00',
        {
            share_contact: true,
        },
    ),
    registration(
        'reg-5',
        'Hollinbeck Tea Room',
        'ines-okafor-vale',
        'onboarded',
        '2026-12-04T11:00:00',
        '2026-12-15T16:20:00',
    ),
    registration('reg-6', 'Cobbleyard Wine Bar', 'tomas-rell', 'active', '2026-05-06T10:00:00', '2026-11-12T09:30:00'),
    registration('reg-7', 'Siltmarsh Inn', 'tomas-rell', 'negotiating', '2026-10-01T10:00:00', '2026-11-10T14:00:00'),
    registration(
        'reg-8',
        'Dovecote & Daughters Event Catering',
        'priya-dunmore',
        'negotiating',
        '2026-10-14T10:00:00',
        '2026-11-04T10:15:00',
    ),
    registration('reg-9', 'Lanternfield Farm Shop', 'tomas-rell', 'pitched', '2026-10-28T10:00:00'),
    registration(
        'reg-10',
        'Penhallow Bistro',
        'priya-dunmore',
        'onboarded',
        '2026-09-30T10:00:00',
        '2026-10-29T13:25:00',
    ),
    registration(
        'reg-11',
        'Ravel & Crumb',
        'kofi-lanstrom',
        'repeat-client',
        '2026-08-12T10:00:00',
        '2026-10-21T10:05:00',
    ),
    registration('reg-12', 'Underhill Canteen', 'ines-okafor-vale', 'pitched', '2026-10-15T10:00:00'),
    registration('reg-13', 'Stonewater Lodge', 'kofi-lanstrom', 'lead', '2026-10-09T10:00:00'),
    registration('reg-14', 'Amberhythe Rooms', 'tomas-rell', 'lead', '2026-09-24T10:00:00'),
    registration('reg-15', 'Thornbury Lane Pantry', 'priya-dunmore', 'lead', '2026-11-03T10:00:00'),
    registration('reg-16', 'Quayside Breakfasts', 'ines-okafor-vale', 'lead', '2026-07-08T10:00:00'),
    registration('reg-17', 'Moorend Social', 'tomas-rell', 'lost', '2026-06-17T10:00:00', '2026-08-05T10:00:00'),
];

const FIRST = ['Amber', 'Birch', 'Clover', 'Dale', 'Ember', 'Frost', 'Glade', 'Heather', 'Ivy', 'Kelp'];
const SECOND = ['yard', 'gate', 'moor', 'hythe', 'barrow'];
const THIRD = ['Kitchen', 'Rooms', 'Pantry', 'Bistro'];
const BUSY: [StageValue, number][] = [
    ['lead', 66],
    ['pitched', 44],
    ['negotiating', 30],
    ['onboarded', 19],
    ['active', 18],
    ['repeat-client', 8],
    ['lost', 10],
];

function busy(): Registration[] {
    const partners = Object.keys(MORE_PARTNERS) as PartnerId[];
    const rows = [...NORMAL];
    let number = 0;
    for (const [stage, total] of BUSY) {
        for (let index = 0; index < total; index += 1) {
            const name = `${FIRST[number % 10]}${SECOND[Math.floor(number / 10) % 5]} ${THIRD[Math.floor(number / 50) % 4]}`;
            // A third was registered this month.
            const day =
                number % 6 === 0
                    ? new Date(2026, 11, 10 - (number % 14), 11)
                    : new Date(2026, 10, 12 - (number % 120), 11);
            const registered = stamp(day);
            const later = stamp(new Date(day.getTime() + 86_400_000 * 2));
            rows.push(
                registration(
                    `reg-${number + 18}`,
                    name,
                    partners[number % 4]!,
                    stage,
                    registered,
                    stage === 'lead' ? registered : later,
                ),
            );
            number += 1;
        }
    }
    return rows;
}

const CACHE: Partial<Record<Volume, Registration[]>> = {};

/** The leads that partners registered with this Brand. A Brand only reads them, so they never change here. */
export const registrationsOf = (volume: Volume): Registration[] =>
    (CACHE[volume] ??= volume === 'empty' ? [] : volume === 'busy' ? busy() : NORMAL);
