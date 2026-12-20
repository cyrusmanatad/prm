import { beforeEach, expect, test } from 'vitest';
import { brandHome } from '../src/mock/brand';
import { createProgramme, type ProgrammeStore } from '../src/mock/programme';
import { OWN_BRAND, OWN_PARTNERSHIP, startProgramme } from '../src/mock/programme-data';
import { createStore } from '../src/mock/store';
import { startRecords } from '../src/mock/leads';
import { clock } from '../src/mock/workspaces';
import { CHOICES } from '../src/app/view';
import {
    candidatesOf,
    contractOf,
    grantedOf,
    isComplete,
    lateLink,
    listRoster,
    meets,
    partSearch,
    readinessOf,
    rewardText,
    rosterOf,
    sumOf,
} from '../src/screens/programme/model';
import { creatorNews, eventsOf, tasksOf } from '../src/screens/programme/news';
import { checkOffer } from '../src/screens/rewards/offer';

let desk: ProgrammeStore;
beforeEach(() => {
    desk = createProgramme(startProgramme('normal'), { delay: 0 });
});
const claim = (id: string) => desk.get().claims.find((row) => row.id === id)!;
const offer = (id: string) => desk.get().offers.find((row) => row.id === id)!;
const shared = (source: string) =>
    desk.get().shared.find((row) => row.source_id === source && row.partnership_id === OWN_PARTNERSHIP)!;
const full = (id: string) => ({ amount_minor: claim(id).amount_minor, reason: '' });
const INPUT = { display_name: 'Cindergate', summary: '', share_contact: false, campaign_id: null };
const CYCLES = { id: 'cindergate-cycles', stage: 'negotiating' as const, contact_name: 'June', contact_email: null };

test('the whole way: share a lead, claim, approve, deliver, and both sides see it', async () => {
    const ready = () => readinessOf(offer('winter-introductions'), OWN_PARTNERSHIP, desk.get(), clock);
    expect(ready()).toMatchObject({ ok: false, text: '1 of 2 leads is ready.' });
    const lead = await desk.shareLead(OWN_PARTNERSHIP, CYCLES, INPUT);
    expect(ready().ok).toBe(true);
    const made = await desk.claim(
        'winter-introductions',
        OWN_PARTNERSHIP,
        [shared('pellwick-paper').id, lead.ok ? lead.value : ''],
        'Both met at the fair.',
    );
    const id = made.ok ? made.value : '';
    const home = () => brandHome('normal', 'owner', desk.get()).awards.filter((row) => row.id === id);
    expect(home()).toMatchObject([{ state: 'pending', partner_name: 'Mara Linde Studio', lead_count: 2 }]);
    expect(await desk.approve(id, 1, full(id))).toMatchObject({ ok: true });
    expect(home()).toMatchObject([{ state: 'approved' }]);
    expect(await desk.deliver(id, 2, '2026-12-18', '')).toMatchObject({ problem: 'refused' });
    expect(await desk.deliver(id, 2, '2026-12-17', 'Transfer 7')).toMatchObject({ ok: true });
    expect(claim(id)).toMatchObject({ state: 'fulfilled', reference: 'Transfer 7', version: 3 });
    expect(home()).toEqual([]);
});

test('a refused claim gives its leads back, an open one keeps them', async () => {
    const eligible = () =>
        candidatesOf(offer('winter-introductions'), 'tomas-rell', desk.get())
            .filter((row) => row.eligible)
            .map((row) => row.lead.id);
    expect(eligible()).not.toContain('reg-1');
    await desk.refuse('w1', 1, 'We knew both before.');
    expect(eligible()).toContain('reg-1');
    expect(claim('w1')).toMatchObject({ state: 'rejected', decision_reason: 'We knew both before.' });
    expect(await desk.approve('w1', 2, full('w1')), 'a refusal is final').toMatchObject({ problem: 'conflict' });
});

test('an approval can be taken back before the delivery, and not after it', async () => {
    expect((await desk.reopen('w3', 2, 'Wrong lead.')).ok).toBe(true);
    expect(claim('w3')).toMatchObject({ state: 'pending', decided_at: null, decision_reason: 'Wrong lead.' });
    expect(await desk.reopen('w8', 3, 'Wrong lead.')).toMatchObject({ ok: false });
});

test('another amount needs a reason, and a cap holds', async () => {
    const less = { amount_minor: '10000', reason: '' };
    expect(await desk.approve('w1', 1, less)).toMatchObject({ problem: 'refused' });
    expect((await desk.approve('w1', 1, { ...less, reason: 'One lead was new.' })).ok).toBe(true);
    expect(rewardText(claim('w1'))).toBe('€100');
    expect(grantedOf(desk.get().claims, 'winter-introductions', 'tomas-rell')).toEqual({ total: 1, partner: 1 });
    await desk.claim('first-introduction', OWN_PARTNERSHIP, [shared('pellwick-paper').id], '');
    expect(readinessOf(offer('first-introduction'), OWN_PARTNERSHIP, desk.get(), clock)).toMatchObject({
        ok: false,
        text: 'You have claimed it as often as it can be claimed.',
    });
});

test('a write with an old version changes nothing, and trouble is used up by one write', async () => {
    desk.arm('fails');
    expect(await desk.approve('w1', 1, full('w1'))).toEqual({ ok: false, problem: 'failed' });
    expect(claim('w1').state).toBe('pending');
    desk.arm('conflict');
    expect(await desk.refuse('w1', 1, 'No.')).toEqual({ ok: false, problem: 'conflict' });
    expect(claim('w1'), 'someone else approved it first').toMatchObject({ state: 'approved', version: 2 });
});

test('a claim made at the same moment by a colleague is not made twice', async () => {
    desk.arm('conflict');
    const outcome = await desk.claim('first-introduction', OWN_PARTNERSHIP, [shared('pellwick-paper').id], '');
    expect(outcome).toMatchObject({ problem: 'refused' });
    expect(desk.get().claims.filter((row) => row.offer_id === 'first-introduction')).toHaveLength(1);
});

test('taking a lead back cancels what waits and keeps what was decided', async () => {
    const id = shared('pellwick-paper').id;
    const made = await desk.claim('first-introduction', OWN_PARTNERSHIP, [id], '');
    await desk.withdraw(id, 1);
    expect(claim(made.ok ? made.value : '')).toMatchObject({ state: 'cancelled', cancel_reason: 'withdrawn' });
    const again = await desk.shareLead(OWN_PARTNERSHIP, { ...CYCLES, id: 'pellwick-paper' }, INPUT);
    expect(again).toEqual({ ok: true, value: id });
    expect(shared('pellwick-paper').registered_at, 'the first day stays').toBe('2026-10-12T09:00:00');
});

test('a partnership that ends takes its leads and open claims with it', async () => {
    await desk.endPartnership('tomas-rell');
    expect(rosterOf(desk.get(), OWN_BRAND, clock).map(({ id }) => id)).not.toContain('tomas-rell');
    expect(claim('w1')).toMatchObject({ state: 'cancelled', cancel_reason: 'partnership_ended' });
    expect(claim('w8').state).toBe('fulfilled');
    expect(desk.get().campaigns.find(({ id }) => id === 'winter-tables')?.status).toBe('ended');
    expect(brandHome('normal', 'owner', desk.get()).metrics.leadsRegistered).toBe(11);
});

test('after the end the Brand keeps details and contracts, but not where to pay', async () => {
    const setup = (id: string) => desk.get().setups.find((row) => row.partnership_id === id)!;
    const before = setup('priya-dunmore');
    expect(before.payout_change).not.toBeNull();
    await desk.endPartnership('priya-dunmore');
    expect(setup('priya-dunmore')).toEqual({ ...before, payout: null, payout_at: null, payout_change: null });
    expect(desk.get().former.map(({ creator_name }) => creator_name)).toContain('Priya Dunmore');
    await desk.endPartnership('tomas-rell');
    expect(claim('w1'), 'a cancelled claim has no date').toMatchObject({ state: 'cancelled', decided_at: null });
});

test('a deleted lead leaves no name, text or contact at the Brand, also after it was taken back', async () => {
    const leads = createStore(startRecords('partner', 'normal'), { delay: 0 });
    leads.subscribe(() => desk.follow('linde-studio', leads.get().leads));
    const { id, version } = shared('pellwick-paper');
    const made = await desk.claim('first-introduction', OWN_PARTNERSHIP, [id], '');
    const key = made.ok ? made.value : '';
    await desk.approve(key, 1, full(key));
    await desk.withdraw(id, version);
    expect(claim(key), 'the name of the claim stays').toMatchObject({
        state: 'approved',
        leads: [{ lead_name: 'Pellwick Paper', stage_at_claim: 'negotiating' }],
    });
    await leads.remove('pellwick-paper', leads.get().leads.find((row) => row.id === 'pellwick-paper')!.version);
    expect(shared('pellwick-paper')).toMatchObject({ display_name: 'Deleted lead', summary: '', contact_name: null });
    expect(claim(key)).toMatchObject({ state: 'approved', leads: [{ lead_name: 'Deleted lead' }] });

    const other = desk.get().shared.find((row) => row.source_id === 'quillon-outdoor')!;
    await desk.endPartnership(other.partnership_id);
    desk.follow(
        'linde-studio',
        leads.get().leads.filter((row) => row.id !== 'quillon-outdoor'),
    );
    expect(claim('l1').leads[0]!.lead_name, 'also after the end of the partnership').toBe('Deleted lead');
});

test('the shared lead follows the private one, and goes with it', async () => {
    const leads = createStore(startRecords('partner', 'normal'), { delay: 0 });
    leads.subscribe(() => desk.follow('linde-studio', leads.get().leads));
    const lead = () => leads.get().leads.find(({ id }) => id === 'pellwick-paper')!;
    await leads.move(lead().id, lead().version, 'onboarded');
    expect(shared('pellwick-paper')).toMatchObject({ stage: 'onboarded', event: 'updated' });
    await desk.claim('first-introduction', OWN_PARTNERSHIP, [shared('pellwick-paper').id], '');
    await leads.remove(lead().id, lead().version);
    expect(shared('pellwick-paper')).toMatchObject({ state: 'withdrawn', withdrawn_reason: 'source_deleted' });
    expect(desk.get().claims[0]).toMatchObject({ state: 'cancelled', cancel_reason: 'source_deleted' });
});

test('a lead that is added and shared at once reaches the Brand with its name only', async () => {
    const leads = createStore(startRecords('partner', 'normal'), { delay: 0 });
    const input = { contact_name: 'A', contact_email: null, notes: 'Private', value_minor: '1', currency: 'EUR' };
    await leads.create({ ...input, brand_name: 'Wayfold Inn', next_action_due: null }, OWN_BRAND);
    desk.follow('linde-studio', leads.get().leads);
    expect(desk.get().shared[0]).toMatchObject({ display_name: 'Wayfold Inn', summary: '', contact_name: null });
});

test('setup: a new copy after a refusal, and a payout change that waits for the Brand', async () => {
    const setup = (id: string) => desk.get().setups.find((row) => row.partnership_id === id)!;
    await desk.decideContract('juniper-hale', 'juniper-1', 1, { accept: false, reason: 'Page two is missing.' });
    expect(contractOf(setup('juniper-hale'))).toBe('changes_requested');
    await desk.uploadContract(OWN_PARTNERSHIP, { name: 'signed.pdf', size: 1000 });
    expect(contractOf(setup(OWN_PARTNERSHIP))).toBe('submitted');
    expect(await desk.uploadContract(OWN_PARTNERSHIP, { name: 'b.pdf', size: 1 })).toMatchObject({ ok: false });
    await desk.choosePayout(OWN_PARTNERSHIP, 'mara-paypal');
    expect(setup(OWN_PARTNERSHIP).payout_change).toMatchObject({ previous_masked: '•••• 1234' });
    await desk.confirmPayout(OWN_PARTNERSHIP);
    expect(setup(OWN_PARTNERSHIP).payout_change).toBeNull();
    expect(await desk.confirmPayout(OWN_PARTNERSHIP)).toMatchObject({ problem: 'refused' });
});

test('without a template no setup is complete, and a new version reaches those who have none of their own', async () => {
    const setup = (id: string) => desk.get().setups.find((row) => row.partnership_id === id)!;
    expect(isComplete(setup('tomas-rell'))).toBe(true);
    expect(isComplete({ ...setup('juniper-hale'), template: null, submissions: [] })).toBe(false);
    const file = { name: 'agreement-2027.pdf', size: 1000 };
    await desk.uploadTemplate(null, file);
    expect(setup(OWN_PARTNERSHIP).template).toMatchObject({ name: 'agreement-2027.pdf', version: 3 });
    expect(setup('ines-okafor-vale').template, 'has an agreement of its own').toMatchObject({ version: 1 });
    expect(setup('larkfield-linde-studio').template, 'another Brand').toMatchObject({ name: 'Creator terms' });
    await desk.uploadTemplate('juniper-hale', file);
    expect(setup('juniper-hale').template).toMatchObject({ partnership_id: 'juniper-hale', version: 1 });
    expect(setup('tomas-rell').submissions[0], 'the signed copy keeps its version').toMatchObject({
        template_id: 'agreement-2',
    });
    expect(await desk.uploadTemplate('wystan-corrie', file), 'it has ended').toMatchObject({ problem: 'refused' });
});

test('a delivery is news from its own day on, not from the approval', async () => {
    const later = new Date('2026-12-27T10:00:00');
    const news = () => creatorNews(desk.get(), 'linde-studio', later).map(({ text }) => text);
    const made = await desk.claim('first-introduction', OWN_PARTNERSHIP, [shared('pellwick-paper').id], '');
    const id = made.ok ? made.value : '';
    await desk.approve(id, 1, full(id));
    expect(news().join()).not.toContain('€60');
    await desk.deliver(id, 2, '2026-12-17', '');
    const soon = new Date('2026-12-22T10:00:00');
    const text = creatorNews(desk.get(), 'linde-studio', soon).map((row) => row.text);
    expect(text).toContain('Brindlecote Ceramics recorded €60 as delivered.');
    expect(news().join()).not.toContain('€60');
});

test('a brief needs its text and date before it is shared, and is fixed afterwards', async () => {
    const made = await desk.createCampaign('Summer cups');
    const id = made.ok ? made.value : '';
    expect(await desk.shareCampaign(id, 1, 'tomas-rell')).toMatchObject({ problem: 'refused' });
    await desk.saveBrief(id, 1, 'Six cups.', '2027-05-01');
    expect((await desk.shareCampaign(id, 2, 'tomas-rell')).ok).toBe(true);
    expect(await desk.saveBrief(id, 3, 'Seven cups.', '2027-05-01')).toMatchObject({ ok: false });
});

test('the invented records fit together, and every open claim follows the rule of its offer', () => {
    for (const volume of CHOICES.data) {
        const { partnerships, former, shared: leads, claims, offers, campaigns, setups } = startProgramme(volume);
        const all = new Set([...partnerships, ...former].map(({ id }) => id));
        const ids = new Set(partnerships.map(({ id }) => id));
        expect(ids.size).toBe(partnerships.length);
        expect(leads.every(({ partnership_id }) => ids.has(partnership_id))).toBe(true);
        expect(setups.every(({ partnership_id }) => all.has(partnership_id))).toBe(true);
        for (const row of claims) {
            const terms = offers.find(({ id }) => id === row.offer_id)!;
            expect(terms.audience, row.id).toContain(row.partnership_id);
            expect(row.leads, row.id).toHaveLength(terms.leads_per_award);
            for (const { registration_id, stage_at_claim, lead_name } of row.leads) {
                const lead = leads.find(({ id }) => id === registration_id)!;
                expect(lead_name, row.id).toBe(lead.display_name);
                expect(lead.partnership_id, row.id).toBe(row.partnership_id);
                expect(lead.registered_at < row.claimed_at, `${row.id} ${lead.id}`).toBe(true);
                expect(meets(stage_at_claim, terms.rule_stage), row.id).toBe(true);
            }
        }
        for (const { status, partnership_id } of campaigns) {
            if (status === 'shared') expect(ids).toContain(partnership_id);
        }
    }
    expect(brandHome('busy', 'owner').metrics.activePartners).toBe(64);
});

test('the roster is ordered as the server does, and a paused partner has no figures', () => {
    const rows = rosterOf(startProgramme('busy'), OWN_BRAND, clock);
    const last = listRoster(rows, { q: '', order: 'last_active' }).at(-1)!;
    expect(last).toMatchObject({ paused: true, leads_total: null, last_active: null });
    expect(listRoster(rows, { q: 'linde mara', order: 'name' }).map(({ id }) => id)).toEqual([OWN_PARTNERSHIP]);
});

test('sums keep currencies apart, and a late link to a campaign is told', () => {
    const { claims, shared: leads } = startProgramme('normal');
    expect(sumOf(claims.filter(({ state }) => state === 'fulfilled'))).toEqual({
        money: [
            { currency: 'EUR', amount_minor: '7500' },
            { currency: 'USD', amount_minor: '9000' },
        ],
        others: 0,
    });
    const lead = leads.find(({ id }) => id === 'reg-3')!;
    expect(lateLink(lead)).toBe(0);
    expect(lateLink({ ...lead, campaign: { ...lead.campaign!, linked_at: '2026-12-01T10:00:00' } })).toBe(11);
});

test('the address keeps only what these screens know', () => {
    expect(partSearch({ tab: 'rewards', show: 'ended', order: 'name' })).toEqual({
        tab: 'rewards',
        show: 'ended',
        order: 'name',
    });
    expect(partSearch({ tab: 'overview', show: 'zebra', order: 'last_active' })).toEqual({});
});

test('each side is told what waits for it, and the creator hears of a decision for a week', async () => {
    const at = () => desk.get().partnerships.find(({ id }) => id === OWN_PARTNERSHIP)!;
    const tasks = (side: 'brand' | 'creator') => tasksOf(desk.get(), at(), side, clock).map(({ title }) => title);
    const news = () => creatorNews(desk.get(), 'linde-studio', clock).map(({ text }) => text);
    expect(tasks('brand')).toEqual([]);
    expect(tasks('creator')).toEqual(['Sign the contract', 'You can claim €60']);
    const made = await desk.claim('first-introduction', OWN_PARTNERSHIP, [shared('pellwick-paper').id], '');
    const id = made.ok ? made.value : '';
    expect(tasks('brand')).toEqual(['Claims €60']);
    expect(tasks('creator')).toEqual(['Sign the contract']);
    await desk.approve(id, 1, full(id));
    expect(tasks('brand')).toEqual(['€60 is approved, not delivered']);
    expect(news()).toContain('Brindlecote Ceramics approved your claim for €60. It is not delivered yet.');
    const later = new Date(clock.getTime() + 8 * 86_400_000);
    expect(creatorNews(desk.get(), 'linde-studio', later).some((row) => row.id === id)).toBe(false);
    expect(eventsOf(desk.get(), at(), 'brand').map(({ title }) => title)).toContain('You approved €60');
    expect(eventsOf(desk.get(), at(), 'creator').map(({ title }) => title)).toContain('You shared Pellwick Paper');
});

const TODAY = '2026-12-17';

test('a draft offer may have gaps, a shared one may not', () => {
    const form = {
        title: 'Tea bowls',
        type: 'cash' as const,
        amount: '',
        currency: 'EUR',
        reward: '',
        leads: '1',
        stage: 'onboarded' as const,
        campaign: 'none',
        from: '',
        until: '',
        each: '1',
        total: '10',
        terms: '',
        audience: [],
    };
    expect(checkOffer(form, false, TODAY)).toEqual({});
    expect(Object.keys(checkOffer(form, true, TODAY)).sort()).toEqual(['amount', 'audience', 'from', 'terms', 'until']);
    expect(checkOffer({ ...form, title: ' ', amount: '0', total: '0' }, false, TODAY)).toMatchObject({
        title: 'Enter a title.',
        amount: expect.any(String) as string,
        total: expect.any(String) as string,
    });
    expect(checkOffer({ ...form, each: '5', total: '3' }, false, TODAY)).toHaveProperty('total');
    expect(checkOffer({ ...form, from: '2027-02-01', until: '2027-01-01' }, false, TODAY)).toHaveProperty('until');
    // The limits are a choice, and an offer that is over cannot be shared.
    expect(checkOffer({ ...form, each: '', total: '' }, false, TODAY)).toEqual({});
    expect(checkOffer({ ...form, each: '50', total: '' }, false, TODAY)).toEqual({});
    expect(checkOffer({ ...form, each: '10001', total: '100001' }, false, TODAY)).toMatchObject({
        each: expect.any(String) as string,
        total: expect.any(String) as string,
    });
    const ready = { ...form, amount: '20', terms: 'One set each.', from: '2026-12-01', audience: ['tomas-rell'] };
    expect(checkOffer({ ...ready, until: '2026-12-16' }, true, TODAY)).toHaveProperty('until');
    expect(checkOffer({ ...ready, until: TODAY }, true, TODAY)).toEqual({});
});

test('an offer is shared only when it is complete, and without limits it can be claimed without end', async () => {
    expect(await desk.shareOffer('spring-tables', 1)).toMatchObject({ problem: 'refused' });
    const terms = { ...offer('spring-tables'), terms: 'For the first order.', starts_on: '2026-12-01' };
    await desk.saveOffer('spring-tables', 1, { ...terms, ends_on: '2026-12-16' });
    expect(await desk.shareOffer('spring-tables', 2), 'it is over already').toMatchObject({ problem: 'refused' });
    await desk.saveOffer('spring-tables', 2, {
        ...terms,
        ends_on: TODAY,
        rule_stage: 'negotiating',
        audience: [OWN_PARTNERSHIP],
    });
    expect((await desk.shareOffer('spring-tables', 3)).ok).toBe(true);
    expect(offer('spring-tables')).toMatchObject({ cap_per_partner: null, cap_total: null, state: 'shared' });
    const ready = () => readinessOf(offer('spring-tables'), OWN_PARTNERSHIP, desk.get(), clock);
    expect(ready().ok).toBe(true);
    const made = await desk.claim('spring-tables', OWN_PARTNERSHIP, [shared('pellwick-paper').id], '');
    expect((await desk.approve(made.ok ? made.value : '', 1, { amount_minor: null, reason: '' })).ok).toBe(true);
    await desk.shareLead(OWN_PARTNERSHIP, CYCLES, INPUT);
    expect(ready().ok).toBe(true);
});

test('a partner reads why an offer cannot be claimed: its own limit, or nothing left for anyone', () => {
    const programme = desk.get();
    const text = (cap_per_partner: number, cap_total: number) =>
        readinessOf({ ...offer('winter-introductions'), cap_per_partner, cap_total }, 'tomas-rell', programme, clock)
            .text;
    expect(text(1, 20), 'one claim waits').toBe('You have claimed it as often as it can be claimed.');
    expect(text(3, 0)).toBe('Every reward of this offer is given away.');
});
