import type { StageValue } from '@weavdash/ui/stage';
import type { Experience, Volume } from '../app/view';
import type { Activity, LeadDetail, OnboardingStatus, Records, Reminder } from '../screens/leads/types';

type Creator = Exclude<Experience, 'brand'>;

/** The first eleven appear on Home, so their place in this list matters. */
const NAMES: Record<Creator, string[]> = {
    partner: [
        'Fernhollow',
        'Marrowby Tea',
        'Pellwick Paper',
        'Harbourlane Coffee',
        'Quillon Outdoor',
        'Hushwood Sound',
        'Velloway Luggage',
        'Cindergate Cycles',
        'Lumenfold Lamps',
        'Saltmarrow Linen',
        'Plumbury Farm Shop',
        'Thistledown & Moorcroft-Aldersey Sustainable Picnicware',
        'Ostrel Cameras',
        'Wickensea Soap',
        'Tallowmere Candles',
        'Brackenfold Boots',
    ],
    professional: [
        'Aldermoor House Hotel',
        'Corriegate Theatre',
        'Wrenfield Dental',
        'Bramblecross Weddings',
        'Ostler & Vane Architects',
        'Tidewell Swim School',
        'Larkmere Museum',
        'Dunmarrow Bakery',
        'Northquill Books',
        'Hazelrig Gardens',
        'Copperfold Joinery',
        'Thistledown & Moorcroft-Aldersey Chamber Music Festival',
        'Ostrel Dance',
        'Wickensea Sailing',
        'Tallowmere Primary School',
        'Brackenfold Farm Stay',
    ],
};
const CONTACTS = ['Ada Vintner', 'Ruben Oakes', 'Lio Marchetti', 'Sanna Pryce', 'Emre Halloway', 'June Tackett'];
const REMINDERS: Record<Creator, [string, string, string]> = {
    partner: ['Send the revised rate card', 'Ask for the studio address', 'Renew the equipment insurance'],
    professional: ['Send the revised quote', 'Confirm the location for Friday', 'Renew the equipment insurance'],
};

const slug = (name: string) => name.toLowerCase().replace(/\W+/g, '-');

/** A conversation in the history: its kind, its text and when it was logged. */
type Entry = [kind: string, at: string, body: string];
const moved = (at: string, from: StageValue, to: StageValue): Entry => [
    'stage',
    at,
    `Stage changed from ${from} to ${to}.`,
];
const added = (at: string): Entry => ['created', at, 'Lead captured.'];
const snoozed = (at: string, to: string): Entry => ['snoozed', at, `Next action moved to ${to}.`];

const PATH: StageValue[] = ['lead', 'pitched', 'negotiating', 'onboarded', 'active', 'repeat-client'];
const TALK: Entry[] = [
    ['email', '', 'Sent three ideas for a spring series, with the rates for each.'],
    ['call', '', 'Twenty minutes about dates and usage rights. A budget follows by email.'],
    ['note', '', 'Prefers short videos to photos. Decisions need a second signature.'],
    ['reply', '', 'Likes the second idea and asks for two more dates.'],
    ['chat', '', 'Agreed to talk again after the holidays.'],
    ['email', '', 'Sent the usage terms and the list of dates.'],
];

const HOUR = 3_600_000;
const pad = (value: number) => String(value).padStart(2, '0');
/** A local time without a zone, as everywhere in this data. */
export const stamp = (date: Date) =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;

/** A plausible history from the first day to the last, for leads without one of their own. */
function historyOf(stage: StageValue, first: string, last: string, seed: number): Entry[] {
    const reached = stage === 'lost' ? (seed % 2) + 1 : PATH.indexOf(stage);
    const steps: Entry[] = [];
    for (let index = 1; index <= reached; index += 1) {
        steps.push(TALK[(seed + index * 2) % TALK.length]!);
        steps.push(moved('', PATH[index - 1]!, PATH[index]!));
        if (seed % 3) steps.push(TALK[(seed + index * 2 + 1) % TALK.length]!);
    }
    if (stage === 'lost') steps.push(moved('', PATH[reached]!, 'lost'));
    const start = new Date(first).getTime();
    const part = (new Date(last).getTime() - start) / Math.max(1, steps.length);
    return [
        added(first),
        ...steps.map(([kind, , body], index): Entry => {
            const at = new Date(start + part * (index + 1));
            // In office hours, and the last entry exactly when the lead changed.
            if (index < steps.length - 1)
                at.setHours(9 + ((seed * 3 + index * 5) % 8), (seed * 7 + index * 13) % 60, 0);
            return [kind, stamp(at), body];
        }),
    ].sort(([, a], [, b]) => a.localeCompare(b));
}

const PELLWICK: Entry[] = [
    added('2026-09-22T10:12:00'),
    ['note', '2026-09-22T10:20:00', 'Found at the autumn stationery fair. They make notebooks from cotton waste.'],
    [
        'email',
        '2026-09-24T09:05:00',
        'First message: who I am, two past series and the question who looks after creators.',
    ],
    ['reply', '2026-09-29T15:41:00', 'Ruben Oakes looks after creators and asks for the media kit.'],
    ['email', '2026-09-29T16:30:00', 'Sent the media kit and the numbers of the last desk series.'],
    ['updated', '2026-09-30T08:55:00', 'Lead details updated.'],
    ['call', '2026-10-08T11:00:00', 'First call. Interested in a series about writing by hand, not in single posts.'],
    moved('2026-10-08T11:40:00', 'lead', 'pitched'),
    ['email', '2026-10-09T09:20:00', 'Sent the pitch: four parts, one studio visit, photos included.'],
    snoozed('2026-10-19T09:02:00', '2026-11-12T09:00:00'),
    ['chat', '2026-11-12T13:15:00', 'Asked whether the pitch arrived. The budget for spring opens in December.'],
    ['email', '2026-12-01T09:30:00', 'Wrote again now that December is here, with a shorter version of the pitch.'],
    ['call', '2026-12-03T14:10:00', 'They want three parts instead of four. Asked for usage rights for twelve months.'],
    [
        'note',
        '2026-12-03T14:40:00',
        'Twelve months of usage is more than in the rate card. Add a third to the price, or offer six months.',
    ],
    ['updated', '2026-12-04T10:05:00', 'Lead details updated.'],
    ['email', '2026-12-04T10:30:00', 'Offer: three parts, six months of usage, €1,450. Twelve months cost €1,900.'],
    [
        'reply',
        '2026-12-17T08:38:00',
        'Six months is fine. They want to film in their own studio and ask for dates in January.',
    ],
    moved('2026-12-17T08:41:00', 'pitched', 'negotiating'),
];
const FERNHOLLOW: Entry[] = [
    added('2026-11-16T14:05:00'),
    ['email', '2026-11-17T09:10:00', 'Introduced the garden series and asked who decides about creators.'],
    ['reply', '2026-11-20T12:22:00', 'Glad to hear more. They ask for a rate card and an example.'],
    moved('2026-11-24T09:40:00', 'lead', 'pitched'),
    ['email', '2026-11-24T09:45:00', 'Sent the pitch for two videos and the rate card.'],
    [
        'call',
        '2026-12-08T10:30:00',
        'The price is above the plan for this season. They may take one video and a set of photos.',
    ],
    ['email', '2026-12-14T11:20:00', 'Promised a revised rate card with one video and ten photos.'],
];
/** The same days with the words of a freelancer. */
const reworded = (entries: Entry[], bodies: string[]): Entry[] => {
    const rest = [...bodies];
    return entries.map(([kind, at, body]) => [kind, at, TALK.some(([talk]) => talk === kind) ? rest.shift()! : body]);
};
const PROFESSIONAL_TALKS = {
    first: [
        'Introduced my hotel work and asked who plans the pictures for the new season.',
        'Glad to hear more. They ask for a quote and an example.',
        'Sent a quote for one day, with two rooms and the garden.',
        'The quote is above the plan for this season. They may take half a day.',
        'Promised a revised quote for half a day and ten photos.',
    ],
    long: [
        'Recommended by another practice. They need pictures for a new website.',
        'First message: who I am, two past projects and the question who decides.',
        'Ruben Oakes decides and asks for the portfolio.',
        'Sent the portfolio and two examples with prices.',
        'First call. They want portraits of the team and the rooms, not stock photos.',
        'Sent the plan: four half days, one visit first, retouching included.',
        'Asked whether the plan arrived. The budget for spring opens in December.',
        'Wrote again now that December is here, with a shorter version of the plan.',
        'They want three half days instead of four. Asked to use the pictures in print too.',
        'Print use is not in the quote. Add a third to the price, or offer web use only.',
        'Offer: three half days, web use, €1,450. With print it costs €1,900.',
        'Web use is fine. They want to start in January and ask for dates.',
    ],
};
const WORK = [
    'Sent the first cut of the next part for approval.',
    'Approved, with one change to the opening shot.',
    'Agreed the dates for the next shoot.',
    'Sent the final files and the list of captions.',
    'Asked for a portrait version of the cover photo.',
    'The pictures went online this morning.',
];

/** Two years with a client who came back: more entries than the server sends. */
function longHistory(): Entry[] {
    const early = historyOf('active', '2025-01-14T09:30:00', '2025-03-20T15:00:00', 2);
    const work = Array.from({ length: 50 }, (_, index): Entry => {
        const at = new Date(2025, 3, 2 + index * 12, 9 + (index % 8), (index * 17) % 60);
        const kind = ['email', 'reply', 'call', 'email', 'chat', 'note'][index % 6]!;
        return [kind, stamp(at), WORK[index % WORK.length]!];
    }).filter(([, at]) => at < '2026-12-10');
    return [
        ...early,
        ...work,
        moved('2026-02-10T10:00:00', 'active', 'repeat-client'),
        ['call', '2026-12-11T14:02:00', 'Wants a third year. Plans go out after the holidays, so write on 8 January.'],
    ].sort(([, a], [, b]) => (a ?? '').localeCompare(b ?? '')) as Entry[];
}

const activitiesOf = (id: string, entries: Entry[]): Activity[] =>
    entries.map(([kind, occurred_at, body], index) => ({ id: `${id}-${index}`, kind, occurred_at, body })).reverse();

/** Only what differs from a plain lead: the rest has a sensible default. */
type Seed = Partial<Omit<LeadDetail, 'activities' | 'id'>> & {
    brand_name: string;
    stage: StageValue;
    first: string;
    last: string;
    value?: [number, string];
    history?: Entry[];
};

function lead(
    { first, last, value: [major, currency] = [0, 'EUR'], history, ...rest }: Seed,
    index: number,
): LeadDetail {
    const id = slug(rest.brand_name);
    const contact =
        rest.contact_name === undefined
            ? index % 4 === 3
                ? null
                : CONTACTS[index % CONTACTS.length]!
            : rest.contact_name;
    const activities = activitiesOf(id, history ?? historyOf(rest.stage, first, last, index));
    return {
        id,
        contact_name: contact,
        contact_email:
            contact && `${contact.split(' ')[0]!.toLowerCase()}@${id.slice(0, 24).replace(/-+$/, '')}.example`,
        value_minor: String(major * 100),
        currency,
        next_action_due: null,
        version: activities.length,
        notes: '',
        updated_at: activities[0]?.occurred_at ?? last,
        onboarding: null,
        sharing: [],
        linked: [],
        ...rest,
        activities,
    };
}

const onboarding = (
    id: string,
    status: OnboardingStatus,
    created_at: string,
    submitted_at: string | null,
    accepted_at?: string,
) => ({ id, status, created_at, submitted_at, ...(accepted_at && { accepted_at }) });

/** Sixteen leads: four at the start, three pitched, three in talks, and what came of the others. */
function normalLeads(kind: Creator): Seed[] {
    const names = NAMES[kind];
    const name = (index: number) => names[index]!;
    const shared = kind === 'partner' ? 'Brindlecote Ceramics' : 'Larkfield Audio';
    return [
        {
            brand_name: name(0),
            stage: 'pitched',
            value: [860, 'EUR'],
            next_action_due: '2026-12-15T10:00:00',
            first: '2026-11-16T14:05:00',
            last: '2026-12-14T11:20:00',
            history: kind === 'partner' ? FERNHOLLOW : reworded(FERNHOLLOW, PROFESSIONAL_TALKS.first),
            contact_name: 'Ada Vintner',
            notes: 'Small team, quick answers by email and slow ones by phone.',
            linked: [{ id: 'ada-vintner', name: 'Ada Vintner' }],
        },
        {
            brand_name: name(1),
            stage: 'lead',
            value: [600, 'EUR'],
            next_action_due: '2026-12-17T09:00:00',
            first: '2026-12-10T09:15:00',
            last: '2026-12-10T09:15:00',
        },
        {
            brand_name: name(2),
            stage: 'negotiating',
            value: [1450, 'EUR'],
            next_action_due: '2026-12-21T10:00:00',
            first: '2026-09-22T10:12:00',
            last: '2026-12-17T08:41:00',
            history: kind === 'partner' ? PELLWICK : reworded(PELLWICK, PROFESSIONAL_TALKS.long),
            contact_name: 'Ruben Oakes',
            notes: 'Spring budget opens in December. Contracts need a second signature, so allow a week.',
            linked: [
                { id: 'ruben-oakes', name: 'Ruben Oakes' },
                { id: 'sanna-pryce', name: 'Sanna Pryce' },
            ],
            sharing: [{ brand_name: shared, paused: false, registered_at: '2026-10-12T09:00:00', campaign: null }],
        },
        {
            brand_name: name(3),
            stage: 'onboarded',
            value: [1640, 'EUR'],
            first: '2026-10-05T11:00:00',
            last: '2026-12-16T18:12:00',
            onboarding: onboarding('o1', 'submitted', '2026-12-14T09:30:00', '2026-12-16T18:12:00'),
            linked: [{ id: 'june-tackett', name: 'June Tackett' }],
        },
        {
            brand_name: name(4),
            stage: 'repeat-client',
            value: [1200, 'EUR'],
            next_action_due: '2027-01-08T10:00:00',
            first: '2025-01-14T09:30:00',
            last: '2026-12-11T14:02:00',
            history: longHistory(),
            onboarding: onboarding(
                'o0',
                'accepted',
                '2025-02-24T09:00:00',
                '2025-02-26T16:20:00',
                '2025-02-27T09:40:00',
            ),
        },
        {
            brand_name: name(5),
            stage: 'pitched',
            value: [1280, 'EUR'],
            next_action_due: '2026-12-22T09:00:00',
            first: '2026-11-09T10:00:00',
            last: '2026-12-09T15:20:00',
        },
        {
            brand_name: name(6),
            stage: 'pitched',
            value: [900, 'USD'],
            first: '2026-11-02T10:00:00',
            last: '2026-11-30T12:10:00',
            onboarding: onboarding('o4', 'draft', '2026-12-15T10:20:00', null),
        },
        {
            brand_name: name(7),
            stage: 'negotiating',
            value: [1100, 'EUR'],
            next_action_due: '2026-12-28T09:00:00',
            first: '2026-10-20T10:00:00',
            last: '2026-12-08T09:50:00',
        },
        {
            brand_name: name(8),
            stage: 'active',
            value: [1400, 'USD'],
            next_action_due: '2027-01-11T09:00:00',
            first: '2026-06-03T10:00:00',
            last: '2026-12-02T16:00:00',
            onboarding: onboarding(
                'o7',
                'accepted',
                '2026-07-20T10:00:00',
                '2026-07-22T11:30:00',
                '2026-07-22T15:05:00',
            ),
        },
        {
            brand_name: name(9),
            stage: 'active',
            value: [2150, 'EUR'],
            first: '2026-05-11T10:00:00',
            last: '2026-11-27T10:40:00',
        },
        {
            brand_name: name(10),
            stage: 'lead',
            value: [500, 'EUR'],
            next_action_due: '2027-01-05T09:00:00',
            first: '2026-12-07T16:30:00',
            last: '2026-12-07T16:30:00',
        },
        {
            brand_name: name(11),
            stage: 'negotiating',
            value: [900, 'EUR'],
            next_action_due: '2026-12-23T09:00:00',
            first: '2026-09-14T10:00:00',
            last: '2026-12-04T13:30:00',
            onboarding: onboarding('o5', 'correction', '2026-12-11T09:10:00', '2026-12-14T17:25:00'),
        },
        {
            brand_name: name(12),
            stage: 'lead',
            value: [800, 'EUR'],
            first: '2026-12-03T11:45:00',
            last: '2026-12-03T11:45:00',
        },
        // No value yet: stored as 0.
        {
            brand_name: name(13),
            stage: 'lead',
            first: '2026-11-26T17:05:00',
            last: '2026-11-26T17:05:00',
            contact_name: null,
        },
        {
            brand_name: name(14),
            stage: 'lost',
            value: [480, 'EUR'],
            first: '2026-08-10T10:00:00',
            last: '2026-10-06T10:10:00',
        },
        {
            brand_name: name(15),
            stage: 'lost',
            value: [300, 'EUR'],
            first: '2026-07-01T10:00:00',
            last: '2026-09-02T15:15:00',
        },
    ];
}

const FIRST = ['Ash', 'Bramble', 'Cinder', 'Dun', 'Elder', 'Fen', 'Gull', 'Hazel', 'Iron', 'Juniper', 'Larch', 'Moss'];
const SECOND = ['wick', 'mere', 'holt', 'fold', 'combe', 'low'];
const THIRD: Record<Creator, string[]> = {
    partner: ['Ceramics', 'Linen', 'Tea', 'Cycles', 'Soap', 'Records', 'Knitwear'],
    professional: ['Theatre', 'Dental', 'Bakery', 'Museum', 'Gardens', 'Weddings', 'Books'],
};
/** How many of each stage a busy workspace has. */
const BUSY: [StageValue, number][] = [
    ['lead', 48],
    ['pitched', 37],
    ['negotiating', 21],
    ['onboarded', 12],
    ['active', 17],
    ['repeat-client', 8],
    ['lost', 26],
];
const STAGES_OF_NAMED: StageValue[] = ['pitched', 'negotiating', 'active', 'onboarded', 'onboarded', 'lead'];
/** Late on Home in a busy workspace, in the order of the names from the sixth. */
const DUE_OF_NAMED = ['2026-12-15T15:00:00', null, null, '2026-12-16T12:00:00', null, '2026-12-16T09:00:00'];

function busyLeads(kind: Creator): Seed[] {
    const named = normalLeads(kind).slice(0, 11);
    const all: Seed[] = named.map((seed, index) =>
        index < 5
            ? seed
            : {
                  ...seed,
                  stage: STAGES_OF_NAMED[index - 5]!,
                  next_action_due: DUE_OF_NAMED[index - 5] ?? null,
                  onboarding:
                      index === 8
                          ? onboarding('o2', 'submitted', '2026-12-11T10:00:00', '2026-12-15T10:05:00')
                          : index === 9
                            ? onboarding('o3', 'submitted', '2026-12-10T10:00:00', '2026-12-14T15:40:00')
                            : null,
              },
    );
    let number = 0;
    for (const [stage, total] of BUSY) {
        const open = total - all.filter((seed) => seed.stage === stage).length;
        for (let index = 0; index < open; index += 1) {
            const end = new Date(2026, 11, 9 - (number % 60), 10 + (number % 7), (number * 11) % 60);
            // Six next actions were moved to nine o'clock this morning, as "Move to a later day" does.
            const dueToday = number < 6;
            const later = new Date(2026, 11, 19 + (number % 40), 9);
            all.push({
                brand_name: `${FIRST[number % FIRST.length]}${SECOND[Math.floor(number / FIRST.length) % SECOND.length]} ${THIRD[kind][(number + Math.floor(number / 72)) % 7]}`,
                stage,
                value: [
                    number % 9 === 4 ? 0 : 250 + ((number * 170) % 2900),
                    ['EUR', 'EUR', 'USD', 'EUR', 'GBP'][number % 5]!,
                ],
                next_action_due: dueToday
                    ? '2026-12-17T09:00:00'
                    : stage !== 'lost' && number % 2
                      ? stamp(later)
                      : null,
                first: stamp(new Date(end.getTime() - (stage === 'lead' ? 0 : 24 * HOUR * (20 + (number % 90))))),
                last: stamp(end),
                ...(['onboarded', 'active', 'repeat-client'].includes(stage) && {
                    onboarding: onboarding(
                        `o${100 + number}`,
                        'accepted',
                        stamp(new Date(end.getTime() - 96 * HOUR)),
                        stamp(new Date(end.getTime() - 48 * HOUR)),
                        stamp(new Date(end.getTime() - 24 * HOUR)),
                    ),
                }),
            });
            number += 1;
        }
    }
    return all;
}

const reminder = (
    id: string,
    title: string,
    due_at: string,
    entry: string | null,
    completed_at: string | null = null,
) => ({ id, title, due_at, pipeline_entry_id: entry, completed_at, version: 1 }) satisfies Reminder;

function remindersFor(kind: Creator, busy: boolean): Reminder[] {
    const id = (index: number) => slug(NAMES[kind][index]!);
    const [rates, address, insurance] = REMINDERS[kind];
    return [
        reminder('r1', rates, '2026-12-16T16:00:00', id(0)),
        reminder('r2', address, '2026-12-17T14:00:00', id(2)),
        reminder('r3', insurance, '2026-12-18T09:00:00', null),
        reminder(
            'd1',
            'Read the offer once more before it goes out',
            '2026-12-04T10:00:00',
            id(2),
            '2026-12-04T10:21:00',
        ),
        reminder('d2', 'Look up who signs the contracts', '2026-11-17T09:00:00', id(0), '2026-11-17T09:02:00'),
        reminder('n1', 'Offer two dates in January', '2026-12-21T10:00:00', id(2)),
        ...(busy
            ? [
                  reminder('r4', 'Call about the spring schedule', '2026-12-16T11:30:00', id(4)),
                  reminder('r5', 'Return the signed usage terms', '2026-12-17T09:00:00', id(6)),
                  reminder('r6', 'Choose six photos for the first post', '2026-12-17T16:30:00', id(7)),
                  ...[5, 8, 9, 10, 1, 3, 5, 7].map((index, number) =>
                      reminder(`m${number}`, 'Write a short follow-up', '2026-12-18T09:00:00', id(index)),
                  ),
              ]
            : []),
    ];
}

/** The records of a new session. Each call makes its own copy. */
export function startRecords(kind: Creator, volume: Volume): Records {
    const brands = [
        { id: 'brindlecote', brand_name: 'Brindlecote Ceramics', paused: false },
        { id: 'larkfield', brand_name: 'Larkfield Audio', paused: false },
        { id: 'moss-tallow', brand_name: 'Moss & Tallow', paused: true },
    ];
    if (volume === 'empty') return { leads: [], reminders: [], brands: [] };
    const busy = volume === 'busy';
    const seeds = busy ? busyLeads(kind) : normalLeads(kind);
    return {
        leads: seeds
            .map((seed, index) => ({ seed, record: lead(seed, index) }))
            .sort((a, b) => b.seed.first.localeCompare(a.seed.first))
            .map(({ record }) => record),
        reminders: remindersFor(kind, busy),
        brands,
    };
}
