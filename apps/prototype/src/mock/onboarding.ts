import type { LeadDetail, Outcome } from '../screens/leads/types';
import {
    FILE_LIMIT,
    LINK_DAYS,
    type ClientForm,
    type Document,
    type OnboardingDesk,
    type OnboardingRequest,
} from '../screens/onboarding/types';
import { holder, once } from './holder';
import { stamp } from './leads';
import type { Store } from './store';
import { clock } from './workspaces';

const DAY = 86_400_000;
const later = (from: string, days: number) => stamp(new Date(new Date(from).getTime() + days * DAY));
const QUOTA =
    'Workspace access is inactive or its record quota has been reached. Existing records remain available. Contact your administrator.';
const EXPIRED = 'This invitation expired. Replace it before requesting an outcome email.';
const UNSAFE = 'Remove unsafe files or wait for a clean scan before submitting.';

const EMPTY: ClientForm = { business_name: '', contact_name: '', business_email: '', website: '', brief: '' };
const BRIEFS = [
    'We open a second room in February and want to show how it feels to spend a slow morning there.\n\nThree short videos and a set of still photos, filmed on two mornings before opening. The photos are also for our own website.\n\nThe room is ready from 18 January. We would like everything by 12 February.',
    'A small series about how the product is used on an ordinary day. Two videos and six photos.\n\nPlease avoid showing the packaging, because it changes in spring.',
    'A calm film about the people behind the work, one minute long, with a shorter version for our newsletter.',
];
const FILES: Document[] = [
    { id: 'plan', name: 'room-plan-february.pdf', size: 824_000, scan_state: 'clean' },
    { id: 'photo', name: 'room-in-morning-light.jpg', size: 1_610_000, scan_state: 'clean' },
];

const answersOf = (lead: LeadDetail, index: number): ClientForm => ({
    business_name: lead.brand_name,
    contact_name: lead.contact_name ?? 'June Tackett',
    business_email: lead.contact_email ?? `hello@${lead.id.slice(0, 24).replace(/-+$/, '')}.example`,
    website: index % 3 === 2 ? '' : `https://${lead.id.slice(0, 24).replace(/-+$/, '')}.example`,
    brief: BRIEFS[index % BRIEFS.length]!,
});

const NOTE =
    'Thank you, this is clear. Two things are missing: who owns the photos afterwards, and the address of the studio on the second day.';

/** The request that a lead shows, with everything its own page needs. */
function requestOf(lead: LeadDetail, workspace: string, index: number): OnboardingRequest {
    const { id, status, created_at, submitted_at, accepted_at } = lead.onboarding!;
    const answers = submitted_at ? answersOf(lead, index) : EMPTY;
    const documents = status === 'submitted' || status === 'correction' ? FILES.slice(index % 2) : [];
    return {
        id,
        label: `${workspace} and ${lead.brand_name}`,
        status,
        version: submitted_at ? 4 : 1,
        pipeline_entry_id: lead.id,
        brand_name: lead.brand_name,
        created_at,
        expires_at: later(created_at, LINK_DAYS),
        submitted_at,
        decided_at: accepted_at ?? (status === 'correction' && submitted_at ? later(submitted_at, 0.6) : null),
        form: answers,
        documents,
        correction_note: status === 'correction' ? NOTE : '',
        submissions: submitted_at
            ? [
                  {
                      revision: 3,
                      consent_at: submitted_at,
                      snapshot: answers,
                      documents: documents.map(({ id: file }) => file),
                  },
              ]
            : [],
        emails: [
            ...(status === 'correction' && submitted_at
                ? [
                      {
                          id: `${id}-c`,
                          kind: 'corrected' as const,
                          state: 'sent' as const,
                          created_at: later(submitted_at, 0.6),
                      },
                  ]
                : []),
            ...(index % 2
                ? []
                : [
                      {
                          id: `${id}-i`,
                          kind: 'invitation' as const,
                          // One invitation shows what happens when the mail server gave no clear answer.
                          state: status === 'draft' ? ('uncertain' as const) : ('sent' as const),
                          created_at,
                      },
                  ]),
        ],
        notify_submission: true,
        opened: submitted_at !== null,
    };
}

/** Days before the current request of a lead that an earlier one was sent, which nobody answered. */
const EARLIER = [9, 12, 8, 16, 10];

function startRequests(leads: LeadDetail[], workspace: string): OnboardingRequest[] {
    const invited = leads.filter(({ onboarding }) => onboarding);
    const current = invited.map((lead, index) => requestOf(lead, workspace, index));
    const earlier = invited.slice(0, leads.length > 50 ? 5 : 4).map((lead, index) => {
        const created_at = later(lead.onboarding!.created_at, -EARLIER[index]!);
        const onboarding = { id: `past-${index}`, status: 'revoked' as const, created_at, submitted_at: null };
        return { ...requestOf({ ...lead, onboarding }, workspace, index), decided_at: later(created_at, 7) };
    });
    return [...current, ...earlier].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export interface OnboardingStore extends OnboardingDesk {
    get: () => { requests: OnboardingRequest[] };
    subscribe: (listener: () => void) => () => void;
}

/** Plays App\Services\Onboarding and OnboardingDocuments. `scan` is how long the check of a file takes. */
export function createOnboarding(store: Store, workspace: string, { scan = 1200 } = {}): OnboardingStore {
    const { write, now, newId, changeLead, isFull } = store.kernel;
    const state = holder({ requests: startRequests(store.get().leads, workspace) });
    const done: Outcome = { ok: true, value: undefined };
    const stale = { ok: false, problem: 'conflict' } as const;
    const refused = (message: string) => ({ ok: false, problem: 'refused', message }) as const;

    const find = (id: string) => state.get().requests.find((row) => row.id === id);
    function change(id: string, next: (row: OnboardingRequest) => Partial<OnboardingRequest>) {
        state.set({ requests: state.get().requests.map((row) => (row.id === id ? { ...row, ...next(row) } : row)) });
        mirror(id);
    }
    /** The lead shows its newest request. */
    function mirror(id: string) {
        const row = find(id)!;
        changeLead(row.pipeline_entry_id, (lead) =>
            lead.onboarding && lead.onboarding.id !== id
                ? lead
                : {
                      ...lead,
                      onboarding: {
                          id,
                          status: row.status,
                          created_at: row.created_at,
                          submitted_at: row.submitted_at,
                          ...(row.status === 'accepted' && row.decided_at && { accepted_at: row.decided_at }),
                      },
                  },
        );
    }
    /** Every write adds one to the version, as `Onboarding` does. */
    const edit = (id: string, next: (row: OnboardingRequest) => Partial<OnboardingRequest>) =>
        change(id, (row) => ({ ...next(row), version: row.version + 1 }));
    const email = (kind: OnboardingRequest['emails'][number]['kind']) =>
        ({ id: newId('email'), kind, state: 'pending', created_at: now() }) as const;

    const withdrawn = (mail: OnboardingRequest['emails'][number]) =>
        mail.state === 'pending' ? { ...mail, state: 'cancelled' as const } : mail;

    /** Someone was first: another person in the workspace, or another tab of the client. */
    const rival = (id: string) => () => {
        const row = find(id);
        if (!row) return;
        if (row.status === 'submitted')
            edit(id, () => ({
                status: 'correction',
                correction_note: 'Please add the address of your website.',
                decided_at: now(),
            }));
        else edit(id, ({ form }) => ({ form: { ...form, website: 'https://example.com/changed-in-another-window' } }));
    };
    const onRequest = (id: string, version: number, work: (row: OnboardingRequest) => Outcome) =>
        write(() => {
            const row = find(id);
            return row?.version === version ? work(row) : stale;
        }, rival(id));
    const editable = ({ status }: OnboardingRequest) => status === 'draft' || status === 'correction';

    return {
        get: state.get,
        subscribe: state.subscribe,

        create: ({ pipeline_entry_id, label, recipient, notify }) =>
            write(
                () => {
                    // The quota of onboarding requests is its own, but the prototype has one switch for a full plan.
                    if (isFull()) return refused(QUOTA);
                    const lead = store.get().leads.find((row) => row.id === pipeline_entry_id);
                    if (!lead) return refused('The selected lead is not available.');
                    const at = now();
                    const request: OnboardingRequest = {
                        id: newId('onboarding'),
                        label,
                        status: 'draft',
                        version: 1,
                        pipeline_entry_id,
                        brand_name: lead.brand_name,
                        created_at: at,
                        expires_at: later(at, LINK_DAYS),
                        submitted_at: null,
                        decided_at: null,
                        form: EMPTY,
                        documents: [],
                        correction_note: '',
                        submissions: [],
                        emails: recipient ? [email('invitation')] : [],
                        notify_submission: notify,
                        opened: false,
                    };
                    state.set({ requests: [request, ...state.get().requests] });
                    changeLead(pipeline_entry_id, (row) => ({ ...row, onboarding: null }));
                    mirror(request.id);
                    return { ok: true, value: request.id };
                },
                () => undefined,
            ),
        review: (id, version, action, note, recipient) =>
            onRequest(id, version, (row) => {
                if (row.status !== 'submitted') return stale;
                if (recipient && new Date(row.expires_at) <= clock) return refused(EXPIRED);
                edit(id, ({ emails }) => ({
                    status: action === 'accept' ? 'accepted' : 'correction',
                    correction_note: note,
                    decided_at: now(),
                    emails: recipient ? [email(action === 'accept' ? 'accepted' : 'corrected'), ...emails] : emails,
                }));
                return done;
            }),
        revoke: (id, version) =>
            onRequest(id, version, () => {
                edit(id, ({ emails }) => ({
                    status: 'revoked',
                    decided_at: now(),
                    emails: emails.map(withdrawn),
                }));
                return done;
            }),
        renew: (id, version, { recipient, notify }) =>
            onRequest(id, version, (row) => {
                if (row.status === 'revoked') return stale;
                edit(id, ({ emails }) => ({
                    expires_at: later(now(), LINK_DAYS),
                    notify_submission: notify,
                    opened: false,
                    // An email that waits with the link before is not sent any more.
                    emails: [...(recipient ? [email('invitation')] : []), ...emails.map(withdrawn)],
                }));
                return done;
            }),

        open: (id) =>
            write(
                () => {
                    const row = find(id);
                    if (!row || row.status === 'revoked' || row.opened || new Date(row.expires_at) <= clock)
                        return stale;
                    change(id, () => ({ opened: true }));
                    return done;
                },
                () => undefined,
            ),
        save: (id, version, form) =>
            onRequest(id, version, (row) => {
                if (!editable(row)) return stale;
                edit(id, () => ({ form }));
                return done;
            }),
        submit: (id, version, form) =>
            onRequest(id, version, (row) => {
                if (!editable(row)) return stale;
                if (row.documents.some(({ scan_state }) => scan_state !== 'clean')) return refused(UNSAFE);
                const at = now();
                edit(id, ({ submissions, documents, emails, notify_submission }) => ({
                    form,
                    status: 'submitted',
                    submitted_at: at,
                    submissions: [
                        {
                            revision: version,
                            consent_at: at,
                            snapshot: form,
                            documents: documents.map(({ id: file }) => file),
                        },
                        ...submissions,
                    ],
                    emails: notify_submission ? [email('submitted'), ...emails] : emails,
                }));
                return done;
            }),
        upload: (id, version, { name, size }) =>
            onRequest(id, version, (row) => {
                if (!editable(row)) return stale;
                if (row.documents.length >= FILE_LIMIT) return refused(`You can add up to ${FILE_LIMIT} files.`);
                const file = newId('file');
                edit(id, ({ documents }) => ({
                    documents: [...documents, { id: file, name, size, scan_state: 'pending' }],
                }));
                // The scan answers later. A name with "unsafe" in it plays a file that does not pass.
                setTimeout(
                    () =>
                        change(id, ({ documents }) => ({
                            documents: documents.map((item) =>
                                item.id === file
                                    ? { ...item, scan_state: /unsafe/i.test(name) ? 'rejected' : 'clean' }
                                    : item,
                            ),
                        })),
                    scan,
                );
                return done;
            }),
        removeFile: (id, version, file) =>
            onRequest(id, version, (row) => {
                const item = row.documents.find((document) => document.id === file);
                if (!editable(row) || !item) return stale;
                if (row.submissions.some(({ documents }) => documents.includes(item.id))) return stale;
                edit(id, ({ documents }) => ({ documents: documents.filter((document) => document.id !== file) }));
                return done;
            }),
    };
}

const names = new WeakMap<Store, string>();
const made = once((store: Store) => createOnboarding(store, names.get(store) ?? 'Mara Linde'));
/** The onboarding requests of one workspace, beside its leads. */
export function onboardingOf(store: Store, workspace: string): OnboardingStore {
    names.set(store, workspace);
    return made(store);
}
