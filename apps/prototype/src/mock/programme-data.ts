import type { StageValue } from '@weavdash/ui/stage';
import type { Volume } from '../app/view';
import type { Registration } from '../screens/leads/types';
import type {
    ContractTemplate,
    Brand,
    Campaign,
    Claim,
    CreatorSetup,
    Offer,
    Partnership,
    PayoutMethod,
    Programme,
    Setup,
    SharedLead,
    Submission,
} from '../screens/programme/types';
import { stamp } from './leads';
import { PARTNERS_OF, registrationsOf } from './registrations';

/** The Brand of the prototype. The other ones have no workspace that can be opened. */
export const OWN_BRAND = 'brindlecote';
/** How Mara Linde Studio is connected with it: the one partnership that can be seen from both sides. */
export const OWN_PARTNERSHIP = 'mara-linde-studio';

const BRANDS: Brand[] = [
    { id: OWN_BRAND, name: 'Brindlecote Ceramics' },
    { id: 'larkfield', name: 'Larkfield Audio' },
    { id: 'moss-tallow', name: 'Moss & Tallow' },
    { id: 'orrin-bell', name: 'Orrin Bell Lighting' },
];
const MORE_BRANDS = [
    'Pipkin & Rye',
    'Saltire Notebooks',
    'Wexcombe Wool',
    'Halfmoon Teaware',
    'Glasswing Optics',
    'Tarn Outdoor',
    'Corbel Furniture',
    'Inkwell & Ash',
    'Dapplegrove Seeds',
];

const slug = (name: string) => name.toLowerCase().replace(/\W+/g, '-');

const partnership = (
    id: string,
    creator_name: string,
    accepted_at: string,
    rest: Partial<Partnership> = {},
): Partnership => ({
    id,
    brand_id: OWN_BRAND,
    workspace: null,
    creator_name,
    professional: false,
    accepted_at,
    paused: false,
    signed_in_at: null,
    profile: null,
    ...rest,
});

const MARA = {
    contact_name: 'Mara Linde',
    contact_email: 'mara@linde.example',
    website_url: 'https://linde.example',
    description: 'A small studio for calm product films and desk stories, with about four series a year.',
};

function ownPartners(volume: Volume): Partnership[] {
    const named = PARTNERS_OF(volume).map(({ id, name, since }) => partnership(id, name, since));
    const signedIn: Record<string, string> = {
        'priya-dunmore': '2026-12-16T20:30:00',
        'tomas-rell': '2026-12-16T18:00:00',
        'kofi-lanstrom': '2026-12-10T09:12:00',
    };
    const profiles: Record<string, Partnership['profile']> = {
        'tomas-rell': {
            contact_name: 'Tomas Rell',
            contact_email: 'tomas@rell.example',
            website_url: 'https://rell.example',
            description: 'Writes about small restaurants and what they put on the table.',
        },
        'priya-dunmore': {
            contact_name: 'Priya Dunmore',
            contact_email: 'hello@dunmore.example',
            website_url: '',
            description: '',
        },
    };
    const rows = [
        ...named.map((row) => ({
            ...row,
            signed_in_at: signedIn[row.id] ?? null,
            profile: profiles[row.id] ?? null,
        })),
        partnership(OWN_PARTNERSHIP, 'Mara Linde Studio', '2026-10-05T14:20:00', {
            workspace: 'linde-studio',
            signed_in_at: '2026-12-17T08:30:00',
            profile: MARA,
        }),
        partnership('juniper-hale', 'Juniper Hale', '2026-12-07T10:00:00', { signed_in_at: '2026-12-15T12:50:00' }),
    ];
    if (volume !== 'busy') return rows;
    // 64 partners in all. One of them has a suspended workspace.
    for (let index = 0; rows.length < 64; index += 1) {
        const name = `${FIRST[index % FIRST.length]} ${LAST[Math.floor(index / 3) % LAST.length]}`;
        const joined = new Date(2026, 0, 12 + index * 5, 10 + (index % 6));
        rows.push(
            partnership(slug(`${name}-${index}`), name, stamp(joined), {
                paused: index === 4,
                professional: index % 9 === 5,
                signed_in_at: index % 4 === 3 ? null : stamp(new Date(2026, 11, 9 - (index % 40), 8 + (index % 9), 10)),
            }),
        );
    }
    return rows;
}
const FIRST = ['Alba', 'Bram', 'Cleo', 'Davor', 'Edda', 'Faro', 'Greta', 'Hale', 'Imre', 'Jory', 'Kaia', 'Lev', 'Mika'];
const LAST = ['Ashdown', 'Brackwell', 'Corvane', 'Dellamere', 'Eastlake', 'Farrowby', 'Glenholt', 'Harrowin', 'Ilvery'];

const shared = (row: Registration, rest: Partial<SharedLead> = {}): SharedLead => ({
    ...row,
    brand_id: OWN_BRAND,
    source_id: null,
    state: 'active',
    withdrawn_reason: null,
    version: 1,
    ...rest,
});

/** What the creators of the prototype shared, with the private lead behind it. */
function creatorLead(
    id: string,
    source_id: string,
    display_name: string,
    stage: StageValue,
    registered_at: string,
    shared_updated_at: string,
    at: { partnership_id: string; partner_name: string; partner_since: string; brand_id: string },
    summary = '',
): SharedLead {
    return shared(
        {
            id,
            display_name,
            stage,
            registered_at,
            shared_updated_at,
            event: shared_updated_at > registered_at ? 'updated' : 'registered',
            partnership_id: at.partnership_id,
            partner_name: at.partner_name,
            partner_since: at.partner_since,
            summary,
            share_contact: false,
            contact_name: null,
            contact_email: null,
            campaign: null,
        },
        { source_id, brand_id: at.brand_id },
    );
}

const campaign = (id: string, title: string, rest: Partial<Campaign>): Campaign => ({
    id,
    brand_id: OWN_BRAND,
    title,
    brief: '',
    due_date: null,
    status: 'draft',
    partnership_id: null,
    created_at: '2026-11-20T09:00:00',
    shared_at: null,
    version: 2,
    ...rest,
});

const CAMPAIGNS: Campaign[] = [
    campaign('winter-tables', 'Winter tables', {
        status: 'shared',
        partnership_id: 'tomas-rell',
        due_date: '2026-12-31',
        created_at: '2026-11-18T10:00:00',
        shared_at: '2026-11-19T09:30:00',
        brief: [
            'Show how our stoneware looks on a working restaurant table in December, not in a studio.',
            'Two short videos and one written piece. Name the glaze, and say that it is made to order in four weeks.',
            'Please do not promise prices. Send anyone who asks to the trade form.',
        ].join('\n\n'),
    }),
    campaign('slow-breakfast', 'Slow breakfast', {
        status: 'shared',
        partnership_id: OWN_PARTNERSHIP,
        due_date: '2027-01-29',
        created_at: '2026-12-08T10:00:00',
        shared_at: '2026-12-09T15:10:00',
        brief: [
            'One calm film about a breakfast for two, with the small plates and the tall cup.',
            'Natural light, hands in the picture, no voice-over. Between 60 and 90 seconds.',
            'Link the brands and cafés that ask you about it as leads of this campaign.',
        ].join('\n\n'),
    }),
    campaign('spring-glazes', 'Spring glazes', {
        brief: 'Three new glazes come in March. We want to show them before the fair.',
        due_date: '2027-03-12',
        created_at: '2026-12-11T16:40:00',
    }),
    campaign('harvest-table', 'Harvest table', {
        status: 'ended',
        // The partner left in October, so the Brand keeps only the brief.
        partnership_id: null,
        due_date: '2026-10-16',
        created_at: '2026-08-20T10:00:00',
        shared_at: '2026-08-21T10:00:00',
        brief: 'Large serving dishes on a long table outside. One photo series.',
    }),
];

const offer = (id: string, title: string, rest: Partial<Offer>): Offer => ({
    id,
    brand_id: OWN_BRAND,
    title,
    terms: '',
    reward_type: 'cash',
    amount_minor: null,
    currency: null,
    reward_text: null,
    rule_stage: 'onboarded',
    leads_per_award: 1,
    campaign_id: null,
    starts_on: null,
    ends_on: null,
    cap_per_partner: 1,
    cap_total: 10,
    audience: [],
    state: 'draft',
    shared_at: null,
    ended_at: null,
    version: 1,
    ...rest,
});

const FOUR = ['tomas-rell', 'ines-okafor-vale', 'kofi-lanstrom', 'priya-dunmore'];
const eur = (amount: number) => ({ reward_type: 'cash', amount_minor: String(amount * 100), currency: 'EUR' }) as const;

const offers = (busy: boolean): Offer[] => [
    offer('winter-introductions', 'Winter introductions', {
        ...eur(150),
        terms: 'For introductions to restaurants, cafés and guesthouses. We pay within 14 days after we approve.',
        rule_stage: 'pitched',
        leads_per_award: 2,
        starts_on: '2026-12-01',
        ends_on: '2027-02-28',
        cap_per_partner: 3,
        cap_total: 20,
        audience: [...FOUR, OWN_PARTNERSHIP, ...(busy ? ['bea-quillfeather', 'joss-amberley', 'noor-vanterpool'] : [])],
        state: 'shared',
        shared_at: '2026-11-28T10:00:00',
        version: 3,
    }),
    offer('first-restaurant-order', 'First restaurant order', {
        reward_type: 'non_cash',
        reward_text: 'A set of six plates',
        terms: 'You choose the glaze. We send the set to the address in your details.',
        starts_on: '2026-10-01',
        ends_on: '2027-03-31',
        cap_per_partner: 2,
        cap_total: 12,
        audience: [...FOUR, ...(busy ? ['joss-amberley'] : [])],
        state: 'shared',
        shared_at: '2026-09-29T11:00:00',
        version: 2,
    }),
    offer('first-introduction', 'First introduction', {
        ...eur(60),
        terms: 'A thank-you for the first brand or café that a new partner brings into talks with us.',
        rule_stage: 'negotiating',
        starts_on: '2026-12-01',
        ends_on: '2027-01-31',
        cap_total: 5,
        audience: [OWN_PARTNERSHIP, 'juniper-hale'],
        state: 'shared',
        shared_at: '2026-12-08T09:00:00',
        version: 2,
    }),
    offer('breakfast-set', 'Breakfast set', {
        reward_type: 'non_cash',
        reward_text: 'A breakfast set for two',
        terms: 'For leads that come from the film.',
        campaign_id: 'slow-breakfast',
        starts_on: '2026-12-10',
        ends_on: '2027-03-31',
        cap_per_partner: 2,
        cap_total: 2,
        audience: [OWN_PARTNERSHIP],
        state: 'shared',
        shared_at: '2026-12-10T09:00:00',
        version: 2,
    }),
    offer('autumn-introductions', 'Autumn introductions', {
        ...eur(75),
        terms: 'For introductions between September and December.',
        rule_stage: 'pitched',
        starts_on: '2026-09-01',
        ends_on: '2026-12-31',
        cap_per_partner: 2,
        cap_total: 12,
        audience: FOUR,
        state: 'ended',
        shared_at: '2026-08-31T10:00:00',
        ended_at: '2026-12-05T17:00:00',
        version: 3,
    }),
    offer('spring-tables', 'Spring tables', {
        cap_per_partner: null,
        cap_total: null,
        reward_type: 'percent',
        reward_text: '5% of the first order',
        rule_stage: 'active',
        audience: ['tomas-rell'],
    }),
    offer('listening-corner', 'Listening corner', {
        brand_id: 'larkfield',
        reward_type: 'cash',
        amount_minor: '9000',
        currency: 'USD',
        terms: 'For shops and cafés that set up a listening corner.',
        rule_stage: 'onboarded',
        starts_on: '2026-02-01',
        ends_on: '2027-01-31',
        cap_per_partner: null,
        cap_total: null,
        audience: ['larkfield-linde-studio'],
        state: 'shared',
        shared_at: '2026-01-30T10:00:00',
        version: 2,
    }),
];

const claim = (
    id: string,
    offer_id: string,
    partnership_id: string,
    claimed_at: string,
    leads: [string, StageValue][],
    rest: Partial<Claim> = {},
): Claim => ({
    id,
    offer_id,
    partnership_id,
    state: 'pending',
    // The names are filled in by `startProgramme`.
    leads: leads.map(([registration_id, stage_at_claim]) => ({ registration_id, stage_at_claim, lead_name: '' })),
    note: '',
    claimed_at,
    amount_minor: null,
    currency: null,
    reward_text: null,
    decision_reason: null,
    decided_at: null,
    fulfilled_on: null,
    reference: null,
    cancel_reason: null,
    version: 1,
    ...rest,
});
const PLATES = { reward_text: 'A set of six plates' };
const cash = (amount: number) => ({ amount_minor: String(amount * 100), currency: 'EUR' });

function claims(volume: Volume, leads: Registration[]): Claim[] {
    /** Two leads of a partner that met the rule when the claim was made. */
    const two = (partner: string, before: string, stages: StageValue[]) =>
        leads
            .filter((row) => row.partnership_id === partner && row.registered_at < before && stages.includes(row.stage))
            .map((row): [string, StageValue] => [row.id, row.stage]);
    const warm: StageValue[] = ['pitched', 'negotiating'];
    return [
        claim(
            'w1',
            'winter-introductions',
            'tomas-rell',
            '2026-12-11T16:20:00',
            [
                ['reg-1', 'pitched'],
                ['reg-3', 'negotiating'],
            ],
            {
                ...cash(150),
                note: 'Both came from the dinner in November. Oatmere wants twenty settings, and Tarnside has ordered a first set.',
            },
        ),
        claim(
            'w2',
            'first-restaurant-order',
            'ines-okafor-vale',
            '2026-12-16T09:45:00',
            [['reg-5', 'onboarded']],
            PLATES,
        ),
        claim('w3', 'autumn-introductions', 'kofi-lanstrom', '2026-12-04T10:00:00', [['reg-11', 'repeat-client']], {
            ...cash(75),
            state: 'approved',
            decided_at: '2026-12-10T10:00:00',
            version: 2,
        }),
        claim('w8', 'autumn-introductions', 'tomas-rell', '2026-11-02T09:10:00', [['reg-9', 'pitched']], {
            ...cash(75),
            state: 'fulfilled',
            decided_at: '2026-11-04T10:30:00',
            fulfilled_on: '2026-11-10',
            reference: 'Transfer 2041',
            version: 3,
        }),
        claim('w9', 'autumn-introductions', 'priya-dunmore', '2026-10-20T14:00:00', [['reg-8', 'pitched']], {
            ...cash(75),
            state: 'rejected',
            decision_reason: 'They ordered from us in spring already, before you introduced them.',
            decided_at: '2026-10-23T09:00:00',
            version: 2,
        }),
        claim('l1', 'listening-corner', 'larkfield-linde-studio', '2026-04-02T10:00:00', [['mara-2', 'active']], {
            amount_minor: '9000',
            currency: 'USD',
            state: 'fulfilled',
            decided_at: '2026-04-07T10:00:00',
            fulfilled_on: '2026-04-15',
            reference: 'April payout',
            version: 3,
        }),
        ...(volume === 'busy'
            ? [
                  claim(
                      'w4',
                      'winter-introductions',
                      'bea-quillfeather',
                      '2026-12-12T08:15:00',
                      two('bea-quillfeather', '2026-12-01', warm).slice(0, 2),
                      cash(150),
                  ),
                  claim(
                      'w5',
                      'winter-introductions',
                      'priya-dunmore',
                      '2026-12-13T19:02:00',
                      [
                          ['reg-8', 'negotiating'],
                          ['reg-10', 'onboarded'],
                      ],
                      cash(150),
                  ),
                  claim(
                      'w6',
                      'first-restaurant-order',
                      'joss-amberley',
                      '2026-12-14T11:26:00',
                      two('joss-amberley', '2026-12-01', ['onboarded']).slice(0, 1),
                      PLATES,
                  ),
                  claim(
                      'w7',
                      'winter-introductions',
                      'noor-vanterpool',
                      '2026-12-15T17:50:00',
                      two('noor-vanterpool', '2026-12-01', warm).slice(0, 2),
                      cash(150),
                  ),
              ]
            : []),
    ];
}

const template = (
    id: string,
    name: string,
    version: number,
    size: number,
    created_at: string,
    rest: Partial<ContractTemplate> = {},
): ContractTemplate => ({ id, brand_id: OWN_BRAND, partnership_id: null, name, version, size, created_at, ...rest });
const TEMPLATE = template('agreement-2', 'Partner agreement 2026', 2, 184_000, '2026-02-16T10:00:00');
const FIRST_TEMPLATE = template('agreement-1', 'Partner agreement 2025', 1, 171_000, '2025-01-20T10:00:00');
const INES_TEMPLATE = template('agreement-ines', 'Agreement with delivery days', 1, 190_000, '2026-05-18T10:00:00', {
    partnership_id: 'ines-okafor-vale',
});
const LARKFIELD_TEMPLATE = template('creator-terms', 'Creator terms', 1, 96_000, '2026-01-12T10:00:00', {
    brand_id: 'larkfield',
});
const bank = (id: string, holder_name: string, bank_name: string, masked: string): PayoutMethod => ({
    id,
    kind: 'bank',
    bank_name,
    holder_name,
    masked,
});
const submission = (
    id: string,
    name: string,
    created_at: string,
    state: Submission['state'],
    rest: Partial<Submission> = {},
): Submission => ({
    id,
    template_id: TEMPLATE.id,
    name,
    size: 412_000,
    scan: 'clean',
    state,
    reason: null,
    created_at,
    decided_at: null,
    version: 1,
    ...rest,
});
const details = (business_name: string, email: string, address: string) => ({
    business_name,
    contact_name: business_name,
    phone: '',
    email,
    address,
});
const setup = (partnership_id: string, rest: Partial<Setup> = {}): Setup => ({
    partnership_id,
    template: TEMPLATE,
    details_shared_at: null,
    details: null,
    submissions: [],
    payout: null,
    payout_at: null,
    payout_change: null,
    ...rest,
});

const MARA_DETAILS: CreatorSetup['details'] = {
    business_name: 'Mara Linde Studio',
    contact_name: 'Mara Linde',
    phone: '',
    email: 'mara@linde.example',
    address: '4 Weaver Court, Linden Quay',
};
const MARA_METHODS: PayoutMethod[] = [
    bank('mara-bank', 'Mara Linde', 'Quayside Bank', '•••• 1234'),
    { id: 'mara-paypal', kind: 'paypal', bank_name: null, holder_name: 'Mara Linde', masked: 'm•••@linde.example' },
];

const SETUPS: Setup[] = [
    setup('juniper-hale', {
        details_shared_at: '2026-12-14T09:10:00',
        details: details('Juniper Hale', 'juniper@hale.example', '12 Orchard Row, Millbeck'),
        submissions: [submission('juniper-1', 'agreement-juniper-hale.pdf', '2026-12-15T13:05:00', 'submitted')],
        payout: bank('juniper-bank', 'Juniper Hale', 'Millbeck Savings', '•••• 7760'),
        payout_at: '2026-12-14T09:12:00',
    }),
    setup('priya-dunmore', {
        details_shared_at: '2026-09-22T10:00:00',
        details: details('Priya Dunmore', 'hello@dunmore.example', '8 Harbour Steps, Eastwick'),
        submissions: [
            submission('priya-1', 'signed-agreement.pdf', '2026-09-24T10:00:00', 'accepted', {
                decided_at: '2026-09-25T15:30:00',
                version: 2,
            }),
        ],
        payout: bank('priya-bank', 'Priya Dunmore', 'Eastwick Mutual', '•••• 3187'),
        payout_at: '2026-12-16T20:31:00',
        payout_change: { changed_at: '2026-12-16T20:31:00', previous_masked: '•••• 9052' },
    }),
    setup('tomas-rell', {
        details_shared_at: '2026-03-10T10:00:00',
        details: details('Tomas Rell', 'tomas@rell.example', '3 Tanner Lane, Oldbridge'),
        submissions: [
            submission('tomas-1', 'rell-agreement.pdf', '2026-03-12T10:00:00', 'accepted', {
                decided_at: '2026-03-13T10:00:00',
                version: 2,
            }),
        ],
        payout: {
            id: 'tomas-paypal',
            kind: 'paypal',
            bank_name: null,
            holder_name: 'Tomas Rell',
            masked: 't•••@rell.example',
        },
        payout_at: '2026-03-10T10:04:00',
    }),
    setup('kofi-lanstrom', {
        details_shared_at: '2026-08-04T10:00:00',
        details: details('Kofi Lanstrom', 'kofi@lanstrom.example', '21 Mill Terrace, Northlow'),
        submissions: [
            submission('kofi-1', 'kofi-lanstrom-signed.pdf', '2026-08-05T10:00:00', 'accepted', {
                decided_at: '2026-08-06T09:00:00',
                version: 2,
            }),
        ],
    }),
    setup('ines-okafor-vale', {
        template: INES_TEMPLATE,
        details_shared_at: '2026-05-19T10:00:00',
        details: details('Ines Okafor-Vale', 'ines@okaforvale.example', '40 Station Road, Westmarch'),
        submissions: [
            submission('ines-1', 'scan-0003.pdf', '2026-12-03T10:00:00', 'changes_requested', {
                template_id: INES_TEMPLATE.id,
                reason: 'The last page is missing. Please send the whole agreement in one file.',
                decided_at: '2026-12-04T11:00:00',
                version: 2,
            }),
        ],
        payout: bank('ines-bank', 'Ines Okafor-Vale', 'Westmarch Bank', '•••• 0418'),
        payout_at: '2026-05-19T10:10:00',
    }),
    setup(OWN_PARTNERSHIP, {
        details_shared_at: '2026-10-06T09:00:00',
        details: MARA_DETAILS,
        payout: MARA_METHODS[0],
        payout_at: '2026-10-06T09:04:00',
    }),
    setup('larkfield-linde-studio', {
        template: LARKFIELD_TEMPLATE,
        details_shared_at: '2026-03-03T10:00:00',
        details: MARA_DETAILS,
        submissions: [
            submission('mara-l1', 'creator-terms-signed.pdf', '2026-03-04T10:00:00', 'accepted', {
                template_id: LARKFIELD_TEMPLATE.id,
                decided_at: '2026-03-05T10:00:00',
                version: 2,
            }),
        ],
        payout: MARA_METHODS[1],
        payout_at: '2026-03-03T10:05:00',
    }),
];

/** What the Brand keeps of a partner whose partnership ended in the summer. */
const ENDED_SETUP = setup('wystan-corrie', {
    details_shared_at: '2025-11-03T10:00:00',
    details: details('Wystan Corrie', 'wystan@corrie.example', '17 Lantern Street, Fenwick'),
    submissions: [
        submission('wystan-1', 'corrie-agreement-signed.pdf', '2025-11-05T10:00:00', 'accepted', {
            template_id: FIRST_TEMPLATE.id,
            decided_at: '2025-11-06T09:30:00',
            version: 2,
        }),
    ],
});

/** The connections of the three creator workspaces. Only Mara Linde Studio is a partner of Brindlecote. */
function connections(volume: Volume): Partnership[] {
    const of = (workspace: string, creator_name: string, brands: [string, string][], professional = false) =>
        brands.map(([brand_id, since]) =>
            partnership(`${brand_id}-${workspace}`, creator_name, since, {
                brand_id,
                workspace,
                professional,
                paused: brand_id === 'moss-tallow',
                profile: MARA,
            }),
        );
    return [
        ...of('linde-studio', 'Mara Linde Studio', [
            ['larkfield', '2026-03-02T10:00:00'],
            ['moss-tallow', '2026-06-15T10:00:00'],
            ...(volume === 'busy'
                ? MORE_BRANDS.map((name, index): [string, string] => [
                      slug(name),
                      stamp(new Date(2026, 1 + index, 4 + index, 10)),
                  ])
                : []),
        ]),
        ...of('slow-table', 'Slow Table Letters', [
            ['larkfield', '2026-07-07T10:00:00'],
            ['orrin-bell', '2026-08-11T10:00:00'],
            ['moss-tallow', '2026-09-01T10:00:00'],
        ]),
        ...of(
            'linde-film',
            'Linde Photo & Film',
            [
                ['larkfield', '2026-10-01T10:00:00'],
                ['moss-tallow', '2026-09-01T10:00:00'],
            ],
            true,
        ),
    ];
}

/** Everything that Brands and creators share at the start. Each call makes its own copy. */
export function startProgramme(volume: Volume): Programme {
    const none = volume === 'empty';
    const partnerships = none ? [] : [...ownPartners(volume), ...connections(volume)];
    const at = (id: string) => {
        const row = partnerships.find((item) => item.id === id)!;
        return {
            partnership_id: row.id,
            partner_name: row.creator_name,
            partner_since: row.accepted_at,
            brand_id: row.brand_id,
        };
    };
    const leads = registrationsOf(volume);
    const invitation = (id: string, email: string, created: string, expires: string, rest = {}) => ({
        id,
        recipient_email: email,
        created_at: created,
        expires_at: expires,
        status: 'pending' as const,
        email_state: 'sent' as const,
        ...rest,
    });
    const programme: Programme = {
        brands: [...BRANDS, ...(volume === 'busy' ? MORE_BRANDS.map((name) => ({ id: slug(name), name })) : [])],
        partnerships,
        former: none
            ? []
            : [{ id: 'wystan-corrie', brand_id: OWN_BRAND, workspace: null, creator_name: 'Wystan Corrie' }],
        invitations: none
            ? []
            : [
                  invitation('i1', 'rowan@thistlefield.example', '2026-12-15T11:00:00', '2026-12-22T11:00:00'),
                  invitation('i2', 'studio@halloway.example', '2026-12-11T09:30:00', '2026-12-18T09:30:00', {
                      email_state: null,
                  }),
                  ...(volume === 'busy'
                      ? Array.from({ length: 7 }, (_, index) =>
                            invitation(
                                `b${index}`,
                                `creator${index + 1}@meadowgate.example`,
                                `2026-12-1${index}T10:00:00`,
                                stamp(new Date(2026, 11, 18 + index, 10)),
                                index === 3 ? { email_state: 'failed' } : {},
                            ),
                        )
                      : []),
                  invitation('i3', 'juniper@hale.example', '2026-12-05T10:00:00', '2026-12-12T10:00:00', {
                      status: 'accepted',
                  }),
                  invitation('i4', 'post@farrowby.example', '2026-11-16T10:00:00', '2026-11-23T10:00:00', {
                      status: 'expired',
                  }),
              ],
        joinLink: none ? null : { url: 'https://join.weavdash.example/b/brindlecote', code: 'TABLE-4K7M' },
        shared: none
            ? []
            : [
                  ...leads.map((row) => shared(row)),
                  creatorLead(
                      'mara-1',
                      'pellwick-paper',
                      'Pellwick Paper',
                      'negotiating',
                      '2026-10-12T09:00:00',
                      '2026-12-17T08:41:00',
                      at(OWN_PARTNERSHIP),
                      'Notebooks from cotton waste. They look for cups and trays for a shared launch table.',
                  ),
                  creatorLead(
                      'mara-2',
                      'quillon-outdoor',
                      'Quillon Outdoor',
                      'repeat-client',
                      '2026-03-04T10:00:00',
                      '2026-04-01T10:00:00',
                      at('larkfield-linde-studio'),
                  ),
                  creatorLead(
                      'slow-1',
                      'pellwick-paper',
                      'Pellwick Paper',
                      'negotiating',
                      '2026-10-12T09:00:00',
                      '2026-12-17T08:41:00',
                      at('larkfield-slow-table'),
                  ),
                  creatorLead(
                      'film-1',
                      'wrenfield-dental',
                      'Wrenfield Dental',
                      'negotiating',
                      '2026-10-12T09:00:00',
                      '2026-12-17T08:41:00',
                      at('larkfield-linde-film'),
                  ),
              ],
        campaigns: none ? [] : CAMPAIGNS,
        offers: none ? [] : offers(volume === 'busy'),
        claims: none ? [] : claims(volume, leads),
        templates: none ? [] : [TEMPLATE, INES_TEMPLATE, LARKFIELD_TEMPLATE, FIRST_TEMPLATE],
        setups: none
            ? []
            : [
                  ...partnerships.map(
                      ({ id, brand_id }) =>
                          SETUPS.find((row) => row.partnership_id === id) ??
                          setup(id, brand_id === OWN_BRAND ? {} : { template: null }),
                  ),
                  ENDED_SETUP,
              ],
        creators: ['linde-studio', 'slow-table'].map((workspace) => ({
            workspace,
            methods: MARA_METHODS,
            details:
                workspace === 'linde-studio' ? MARA_DETAILS : { ...MARA_DETAILS, business_name: 'Slow Table Letters' },
        })),
    };
    const nameOf = (id: string) => programme.shared.find((row) => row.id === id)?.display_name ?? '';
    return {
        ...programme,
        claims: programme.claims.map((row) => ({
            ...row,
            leads: row.leads.map((lead) => ({ ...lead, lead_name: nameOf(lead.registration_id) })),
        })),
    };
}
