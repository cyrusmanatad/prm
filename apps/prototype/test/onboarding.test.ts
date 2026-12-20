import { expect, test } from 'vitest';
import { createOnboarding } from '../src/mock/onboarding';
import { startRecords } from '../src/mock/leads';
import { createStore } from '../src/mock/store';
import { clock } from '../src/mock/workspaces';
import { historyOf } from '../src/screens/leads/model';
import type { Volume } from '../src/app/view';
import {
    changedSince,
    checkAnswers,
    checkDraft,
    checkFile,
    lastStep,
    linkWorks,
    listRequests,
    requestSummary,
} from '../src/screens/onboarding/model';
import { mergeFields } from '../src/screens/shared/merge';

const desk = (volume: Volume = 'normal', isFull = false) => {
    const store = createStore(startRecords('partner', volume), { delay: 0, isFull: () => isFull });
    const onboarding = createOnboarding(store, 'Mara Linde Studio', { scan: 0 });
    const request = (id: string) => onboarding.get().requests.find((row) => row.id === id)!;
    const lead = (id: string) => store.get().leads.find((row) => row.id === id)!;
    return { store, onboarding, request, lead };
};
const ANSWERS = {
    business_name: 'Fernhollow',
    contact_name: 'Ada Vintner',
    business_email: 'ada@fernhollow.example',
    website: '',
    brief: 'One garden video.',
};

test('the numbers of requests are those that the plan of a Professional counts', () => {
    expect(desk().onboarding.get().requests).toHaveLength(9);
    expect(desk('busy').onboarding.get().requests).toHaveLength(41);
    expect(desk('empty').onboarding.get().requests).toHaveLength(0);
});

test('a request goes to the client and back until it is accepted, and the lead follows', async () => {
    const { onboarding, request, lead } = desk();
    const made = await onboarding.create({
        pipeline_entry_id: 'fernhollow',
        label: 'Mara Linde Studio and Fernhollow',
        recipient: '',
        notify: true,
    });
    if (!made.ok) throw new Error('not created');
    const id = made.value;
    const version = () => request(id).version;
    expect(lead('fernhollow').onboarding).toMatchObject({ id, status: 'draft', submitted_at: null });
    expect(lead('fernhollow').stage, 'onboarding never moves a lead').toBe('pitched');

    expect(await onboarding.open(id)).toMatchObject({ ok: true });
    expect(await onboarding.open(id), 'the link opens once').toMatchObject({ ok: false });
    expect(await onboarding.submit(id, version(), ANSWERS)).toMatchObject({ ok: true });
    expect(await onboarding.save(id, version(), ANSWERS), 'sent answers stay').toMatchObject({ ok: false });

    await onboarding.review(id, version(), 'correct', 'Which garden?', '');
    expect(request(id)).toMatchObject({ status: 'correction', correction_note: 'Which garden?' });
    await onboarding.submit(id, version(), { ...ANSWERS, brief: 'One video in the walled garden.' });
    expect(changedSince(request(id))).toEqual(['brief']);
    await onboarding.review(id, version(), 'accept', '', '');
    expect(lead('fernhollow').onboarding).toMatchObject({ status: 'accepted' });
    expect(
        historyOf(lead('fernhollow'), [], clock, (page) => page)
            .entries.slice(0, 3)
            .map(({ title }) => title),
    ).toEqual(['Onboarding answers accepted', 'Onboarding answers received', 'Onboarding started']);
});

test('a stale version, a full plan and an expired link are refused', async () => {
    const { onboarding, request } = desk();
    expect(await onboarding.review('o1', request('o1').version - 1, 'accept', '', '')).toEqual({
        ok: false,
        problem: 'conflict',
    });
    expect(
        await desk('normal', true).onboarding.create({
            pipeline_entry_id: 'fernhollow',
            label: 'A',
            recipient: '',
            notify: false,
        }),
    ).toMatchObject({ problem: 'refused' });
    expect(linkWorks(request('o4'), clock)).toBe(true);
    expect(linkWorks(request('o7'), clock)).toBe(false);
});

test('revoking ends the access for good and cancels what was not sent', async () => {
    const { onboarding, request } = desk();
    await onboarding.renew('o4', request('o4').version, { recipient: 'a@b.example', notify: false });
    await onboarding.revoke('o4', request('o4').version);
    expect(request('o4')).toMatchObject({ status: 'revoked' });
    expect(request('o4').emails[0]).toMatchObject({ state: 'cancelled' });
    expect(linkWorks(request('o4'), clock)).toBe(false);
    expect(await onboarding.renew('o4', request('o4').version, { recipient: '', notify: false })).toMatchObject({
        ok: false,
    });
});

test('a file must pass its check before the form can be sent', async () => {
    const { onboarding, request } = desk();
    await onboarding.upload('o4', request('o4').version, { name: 'unsafe.pdf', size: 10 });
    await new Promise((done) => setTimeout(done, 5));
    const file = request('o4').documents[0]!;
    expect(file.scan_state).toBe('rejected');
    expect(await onboarding.submit('o4', request('o4').version, ANSWERS)).toMatchObject({ problem: 'refused' });
    await onboarding.removeFile('o4', request('o4').version, file.id);
    expect(await onboarding.submit('o4', request('o4').version, ANSWERS)).toMatchObject({ ok: true });
});

test('a file that was sent stays, and another one with its name can go', async () => {
    const { onboarding, request } = desk();
    const [sent] = request('o5').documents;
    expect(request('o5').submissions[0]!.documents).toContain(sent!.id);
    expect(await onboarding.removeFile('o5', request('o5').version, sent!.id)).toMatchObject({ ok: false });
    await onboarding.upload('o5', request('o5').version, { name: sent!.name, size: 10 });
    const again = request('o5').documents.at(-1)!;
    expect(await onboarding.removeFile('o5', request('o5').version, again.id)).toMatchObject({ ok: true });
    expect(request('o5').documents.map(({ id }) => id)).toContain(sent!.id);
});

test('a new link takes back the email that waits with the one before', async () => {
    const { onboarding, request } = desk();
    const renew = () => onboarding.renew('o4', request('o4').version, { recipient: 'a@b.example', notify: false });
    await renew();
    await renew();
    expect(
        request('o4')
            .emails.slice(0, 2)
            .map(({ state }) => state),
    ).toEqual(['pending', 'cancelled']);
    expect(request('o4')).toMatchObject({ opened: false, notify_submission: false });
});

test('the list opens on what waits, and searches names and titles', () => {
    const { requests } = desk().onboarding.get();
    expect(listRequests(requests, { q: '' })).toMatchObject({ status: 'submitted', total: 1 });
    expect(listRequests(requests, { q: '', show: 'all' }).total).toBe(9);
    expect(listRequests(requests.slice(0, 1), { q: '' }).status, 'nothing waits').toBe('all');
    expect(listRequests(requests, { q: 'VELLO', show: 'nonsense' }).counts.draft).toBe(1);
    const { counts } = listRequests(requests, { q: '' });
    expect(requestSummary(counts, false, 1)).toBe('1 waits for your review. 2 are with the client.');
    expect(
        lastStep(
            requests.find(({ id }) => id === 'o1')!,
            clock,
        ),
    ).toBe('Answers received yesterday');
});

test('a draft may be empty, sent answers may not', () => {
    const empty = { business_name: '', contact_name: '', business_email: '', website: '', brief: '' };
    expect(checkDraft(empty)).toEqual({});
    expect(Object.keys(checkAnswers(empty))).toHaveLength(4);
    expect(checkDraft({ ...empty, website: 'fernhollow.example' }).website).toContain('https://');
    expect(checkAnswers(ANSWERS)).toEqual({});
});

test('files are limited by kind, size and number', () => {
    expect(checkFile({ name: 'plan.pdf', size: 1000 }, 0)).toBeUndefined();
    expect(checkFile({ name: 'plan.docx', size: 1000 }, 0)).toContain('not a PDF');
    expect(checkFile({ name: 'plan.pdf', size: 3 * 1024 * 1024 }, 0)).toContain('3.0 MB');
    expect(checkFile({ name: 'plan.pdf', size: 1000 }, 5)).toContain('up to 5');
});

test('after a conflict untouched fields take the latest value and typed ones stay', () => {
    const base = { a: '1', b: '1', c: '1' };
    expect(mergeFields(base, { a: '2', b: '1', c: '2' }, { a: '3', b: '3', c: '2' })).toEqual({
        form: { a: '2', b: '3', c: '2' },
        clashes: { a: '3' },
    });
});
