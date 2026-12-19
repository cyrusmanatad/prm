import type { StageValue } from '@weavdash/ui/stage';
import type { Experience, Role, View, Volume } from '../app/view';
import type { CreatorHome, Money, ProfessionalHub, StageCount } from '../screens/home/types';

const NAMES = {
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
    ],
};
const ONBOARDING = { partner: 'Brand details', professional: 'Project intake' };
const REMINDERS = {
    partner: ['Send the revised rate card', 'Ask for the studio address', 'Renew the equipment insurance'],
    professional: ['Send the revised quote', 'Confirm the location for Friday', 'Renew the equipment insurance'],
};

const eur = (major: number): Money => ({ currency: 'EUR', amount_minor: String(major * 100) });
const usd = (major: number): Money => ({ currency: 'USD', amount_minor: String(major * 100) });
const gbp = (major: number): Money => ({ currency: 'GBP', amount_minor: String(major * 100) });

const stage = (value: StageValue, count: number, ...totals: Money[]): StageCount => ({ value, count, totals });

const EMPTY: CreatorHome = {
    tasks: {
        reminders: [],
        reminderTotal: 0,
        onboarding: [],
        onboardingTotal: 0,
        leadsDue: 0,
        dueLeads: [],
        approvals: 0,
    },
    metrics: { openLeads: 0, openValue: [], partnerships: 0 },
    stages: (['lead', 'pitched', 'negotiating', 'onboarded', 'active', 'repeat-client', 'lost'] as const).map((value) =>
        stage(value, 0),
    ),
    recent: [],
    activity: [],
    profilePublished: false,
};

export function creatorHome(experience: Exclude<Experience, 'brand'>, volume: Volume, role: Role): CreatorHome {
    const professional = experience === 'professional';
    const partnerships = (count: number) => (professional ? null : count);
    if (volume === 'empty') return { ...EMPTY, metrics: { ...EMPTY.metrics, partnerships: partnerships(0) } };

    const names = NAMES[experience];
    const name = (index: number) => names[index] ?? '';
    const id = (index: number) => name(index).toLowerCase().replace(/\W+/g, '-');
    const [rates = '', address = '', insurance = ''] = REMINDERS[experience];
    const busy = volume === 'busy';

    return {
        tasks: {
            reminders: [
                { id: 'r1', title: rates, due_at: '2026-12-16T16:00:00', lead: name(0), entry_id: id(0) },
                ...(busy
                    ? [
                          {
                              id: 'r4',
                              title: 'Call about the spring schedule',
                              due_at: '2026-12-16T11:30:00',
                              lead: name(4),
                              entry_id: id(4),
                          },
                          {
                              id: 'r5',
                              title: 'Return the signed usage terms',
                              due_at: '2026-12-17T09:00:00',
                              lead: name(6),
                              entry_id: id(6),
                          },
                      ]
                    : []),
                { id: 'r2', title: address, due_at: '2026-12-17T14:00:00', lead: name(2), entry_id: id(2) },
                ...(busy
                    ? [
                          {
                              id: 'r6',
                              title: 'Choose six photos for the first post',
                              due_at: '2026-12-17T16:30:00',
                              lead: name(7),
                              entry_id: id(7),
                          },
                      ]
                    : []),
                { id: 'r3', title: insurance, due_at: '2026-12-18T09:00:00', lead: null, entry_id: null },
            ],
            reminderTotal: busy ? 14 : 3,
            onboarding: [
                {
                    id: 'o1',
                    label: ONBOARDING[experience],
                    lead: name(3),
                    submitted_at: '2026-12-16T18:12:00',
                },
                ...(busy
                    ? [
                          {
                              id: 'o2',
                              label: ONBOARDING[experience],
                              lead: name(8),
                              submitted_at: '2026-12-15T10:05:00',
                          },
                          {
                              id: 'o3',
                              label: ONBOARDING[experience],
                              lead: name(9),
                              submitted_at: '2026-12-14T15:40:00',
                          },
                      ]
                    : []),
            ],
            onboardingTotal: busy ? 3 : 1,
            leadsDue: busy ? 11 : 2,
            dueLeads: [
                { id: id(0), name: name(0), next_action_due: '2026-12-15T10:00:00' },
                ...(busy
                    ? [
                          { id: id(5), name: name(5), next_action_due: '2026-12-15T15:00:00' },
                          { id: id(10), name: name(10), next_action_due: '2026-12-16T09:00:00' },
                          { id: id(8), name: name(8), next_action_due: '2026-12-16T12:00:00' },
                      ]
                    : []),
                { id: id(1), name: name(1), next_action_due: '2026-12-17T09:00:00' },
            ],
            // Drafts belong to the person who wrote them, and a viewer cannot write one.
            approvals: role === 'viewer' ? 0 : busy ? 5 : 2,
        },
        metrics: {
            openLeads: busy ? 143 : 14,
            openValue: busy ? [eur(96_450), gbp(18_200), usd(41_900)] : [eur(12_480), usd(2_300)],
            partnerships: partnerships(busy ? 12 : 3),
        },
        stages: busy
            ? [
                  stage('lead', 48, eur(21_000), usd(9_400)),
                  stage('pitched', 37, eur(24_750), gbp(6_200)),
                  stage('negotiating', 21, eur(19_300), usd(14_000)),
                  stage('onboarded', 12, eur(11_400), gbp(12_000)),
                  stage('active', 17, eur(13_500), usd(18_500)),
                  stage('repeat-client', 8, eur(6_500)),
                  stage('lost', 26, eur(9_100)),
              ]
            : [
                  stage('lead', 4, eur(1_900)),
                  stage('pitched', 3, eur(2_140), usd(900)),
                  stage('negotiating', 3, eur(3_450)),
                  stage('onboarded', 1, eur(1_640)),
                  stage('active', 2, eur(2_150), usd(1_400)),
                  stage('repeat-client', 1, eur(1_200)),
                  stage('lost', 2, eur(780)),
              ],
        recent: [
            {
                id: id(2),
                name: name(2),
                stage: 'negotiating',
                currency: 'EUR',
                value_minor: '145000',
                next_action_due: '2026-12-21T10:00:00',
                updated_at: '2026-12-17T08:41:00',
            },
            {
                id: id(3),
                name: name(3),
                stage: 'onboarded',
                currency: 'EUR',
                value_minor: '164000',
                next_action_due: null,
                updated_at: '2026-12-16T18:12:00',
            },
            {
                id: id(0),
                name: name(0),
                stage: 'pitched',
                currency: 'EUR',
                value_minor: '86000',
                next_action_due: '2026-12-15T10:00:00',
                updated_at: '2026-12-14T11:20:00',
            },
            {
                id: id(4),
                name: name(4),
                stage: 'repeat-client',
                currency: 'EUR',
                value_minor: '120000',
                next_action_due: '2027-01-08T10:00:00',
                updated_at: '2026-12-11T14:02:00',
            },
            {
                id: id(1),
                name: name(1),
                stage: 'lead',
                currency: 'EUR',
                value_minor: '60000',
                next_action_due: '2026-12-17T09:00:00',
                updated_at: '2026-12-10T09:15:00',
            },
        ],
        activity: [
            activity('a1', 'stage', id(2), name(2), '2026-12-17T08:41:00', 'pitched', 'negotiating'),
            activity('a2', 'reply', id(2), name(2), '2026-12-17T08:38:00'),
            activity('a3', 'stage', id(3), name(3), '2026-12-16T18:12:00', 'negotiating', 'onboarded'),
            activity('a4', 'email', id(0), name(0), '2026-12-14T11:20:00'),
            activity('a5', 'call', id(4), name(4), '2026-12-11T14:02:00'),
            activity('a6', 'created', id(1), name(1), '2026-12-10T09:15:00'),
        ],
        profilePublished: busy,
    };
}

/** Conversations arrive without their text; changes arrive as a fixed sentence. */
function activity(
    id: string,
    kind: string,
    entry_id: string,
    name: string,
    occurred_at: string,
    from?: StageValue,
    to?: StageValue,
) {
    return { id, kind, entry_id, name, occurred_at, body: from ? `Stage changed from ${from} to ${to}.` : '' };
}

export function professionalHub(volume: Volume, role: Role, state: View['state']): ProfessionalHub {
    const used = { empty: [0, 0, 0], normal: [16, 22, 9], busy: [169, 180, 41] }[volume];
    const limits = { empty: [50, 100, 25], normal: [50, 100, 25], busy: [200, 400, 50] }[volume];
    const owner = role === 'owner';
    return {
        subscription: {
            state: state === 'paused' ? 'expired' : 'active',
            plan: {
                name: volume === 'busy' ? 'Professional Plus pilot' : 'Professional pilot',
                ends_at: state === 'paused' ? '2026-12-15T00:00:00' : '2027-06-30T00:00:00',
            },
            usage: ['pipeline_entries', 'brand_contacts', 'onboarding_requests'].map((resource, index) => ({
                resource,
                used: used[index] ?? 0,
                limit: limits[index] ?? 0,
            })),
        },
        invoices: owner
            ? { drafts: { empty: 0, normal: 3, busy: 17 }[volume], dueWeek: { empty: 0, normal: 1, busy: 4 }[volume] }
            : null,
        payments: owner ? { empty: 0, normal: 6, busy: 88 }[volume] : null,
    };
}
