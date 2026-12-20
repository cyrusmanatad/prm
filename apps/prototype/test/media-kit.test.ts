import { expect, test } from 'vitest';
import { startRecords } from '../src/mock/leads';
import { CLOSED, createMediaKit, PAUSED } from '../src/mock/media-kit';
import { createStore } from '../src/mock/store';
import { clock } from '../src/mock/workspaces';
import type { Volume } from '../src/app/view';
import {
    checkImage,
    checkKit,
    contentOf,
    emptyKit,
    formOfKit,
    kitOf,
    kitWords,
    listLinks,
    mergeKit,
    starterKit,
    starterLeft,
    visibleParts,
} from '../src/screens/media-kit/model';

const desk = (volume: Volume = 'normal', professional = false, full = false) => {
    const store = createStore(startRecords(professional ? 'professional' : 'partner', volume), {
        delay: 0,
        isFull: () => full,
    });
    return { store, kit: createMediaKit(store, professional, volume, { scan: 0 }) };
};
const ENQUIRY = {
    brand_name: 'Larkmead Tiles',
    contact_name: 'Ines Corr',
    email: 'ines@larkmead.example',
    message: 'A spring series?',
};

test('what the form holds is what is saved', () => {
    const kit = contentOf(desk().kit.get().kit!);
    expect(kitOf(formOfKit(kit))).toEqual(kit);
    expect(checkKit(formOfKit(kit))).toEqual({});
});

test('the form names the field that is wrong', () => {
    const form = formOfKit(contentOf(desk().kit.get().kit!));
    form.sections.audience.rows[0]!.engagement = '140';
    form.sections.rates.packages[0]!.price = 'a lot';
    form.website = 'maralinde';
    expect(Object.keys(checkKit({ ...form, title: ' ' }))).toEqual([
        'title',
        'website',
        `audience.${form.sections.audience.rows[0]!.key}.engagement`,
        `rates.${form.sections.rates.packages[0]!.key}.price`,
    ]);
});

test('starter text cannot be published, but it can be hidden or saved', async () => {
    const { kit } = desk('empty');
    const start = starterKit(false);
    expect(starterLeft(start, kitWords(false))).toEqual(['Title', 'Introduction', 'Audience', 'Rates']);
    start.sections.rates.visible = false;
    expect(starterLeft(start, kitWords(false))).not.toContain('Rates');
    expect(await kit.save(0, start, true)).toMatchObject({ problem: 'refused' });
    expect(await kit.save(0, start, false)).toMatchObject({ ok: true });
    expect(kit.get().kit).toMatchObject({ version: 1, published: false });
});

test('after a conflict both changes are kept, and the same part is named', () => {
    const base = formOfKit({ ...emptyKit('Mara'), bio: 'One' });
    const mine = { ...base, title: 'Mara L.', bio: 'Mine' };
    const latest = { ...base, bio: 'Theirs', website: 'https://example.com' };
    const { form, clashes } = mergeKit(base, mine, latest);
    expect(form).toMatchObject({ title: 'Mara L.', bio: 'Mine', website: 'https://example.com' });
    expect(clashes).toEqual(['the introduction']);
});

test('an enquiry is a lead at once, if the page is public and takes them', async () => {
    const { store, kit } = desk();
    expect(await kit.enquire(ENQUIRY), 'not public').toMatchObject({ ok: false });
    const saved = kit.get().kit!;
    await kit.save(saved.version, contentOf(saved), true);
    const before = store.get().leads.length;
    const sent = await kit.enquire(ENQUIRY);
    expect(store.get().leads).toHaveLength(before + 1);
    expect(store.get().leads[0]).toMatchObject({
        id: sent.ok && sent.value,
        brand_name: 'Larkmead Tiles',
        stage: 'lead',
        currency: 'PHP',
        notes: 'Sent from the enquiry form on your media kit.\n\nA spring series?',
    });
    expect(kit.get()).toMatchObject({ received: 4, today: 1 });
});

test('a lead link works without a public page until it is revoked, and counts', async () => {
    const { store, kit } = desk();
    expect(await kit.enquire(ENQUIRY, 'link-1')).toMatchObject({ ok: true });
    expect(store.get().leads[0]).toMatchObject({ notes: '' });
    expect(kit.get().links.find(({ id }) => id === 'link-1')).toMatchObject({ leads: 2 });
    await kit.revokeLink('link-1');
    expect(await kit.enquire(ENQUIRY, 'link-1')).toMatchObject({ ok: false });
    expect(await kit.enquire(ENQUIRY, 'link-3'), 'expired').toMatchObject({ ok: false });
    expect(listLinks(kit.get().links, undefined, clock).counts).toEqual({ active: 1, expired: 1, revoked: 2, all: 4 });
});

test('a full plan tells the sender nothing about the plan, and a lead link does not say "tomorrow"', async () => {
    const { kit } = desk('busy', true, true);
    expect(await kit.enquire(ENQUIRY)).toMatchObject({ message: CLOSED });
    expect(await kit.enquire(ENQUIRY, 'link-1')).toMatchObject({ message: PAUSED });
    expect(PAUSED).toBe('This form is temporarily paused. Please contact the person who shared it.');
});

test('a new kit takes no enquiries until someone turns them on', () => {
    for (const kit of [emptyKit(), starterKit(false), starterKit(true)]) expect(kit.enquiries).toBe(false);
});

test('the question before publishing names exactly what becomes public', () => {
    const { kit: saved, images } = desk().kit.get();
    const kit = contentOf(saved!);
    const words = kitWords(false);
    expect(visibleParts(kit, images, words)).toEqual([
        'Your title and introduction',
        'Your website',
        'Audience: 3 platforms and your note',
        'Work: 5 pictures',
        'Rates: 3 packages, 2 with a price',
        'Brand partners: 4 names',
        'Elsewhere: 2 links',
        'A contact form',
    ]);
    const { audience, rates } = kit.sections;
    const without = {
        ...kit,
        enquiries: false,
        sections: {
            ...kit.sections,
            audience: { ...audience, rows: [] },
            rates: { ...rates, packages: rates.packages.slice(2) },
        },
    };
    const parts = visibleParts(
        without,
        images.map((image, index) => (index ? image : { ...image, scan_state: 'pending' })),
        words,
    );
    expect(parts).toContain('Audience: your note');
    expect(parts).toContain('Work: 4 pictures');
    expect(parts).toContain('Rates: 1 package, with “Price on request”');
    expect(parts).not.toContain('A contact form');
});

test('pictures keep their order and are refused with a reason', async () => {
    const { kit } = desk();
    const ids = () => kit.get().images.map(({ id }) => id);
    await kit.moveImage('hills', 1, -1);
    expect(ids().slice(0, 2)).toEqual(['hills', 'window']);
    expect(await kit.removeImage('hills', 1), 'an old version').toMatchObject({ problem: 'conflict' });
    await kit.removeImage('hills', 2);
    expect(ids()).not.toContain('hills');
    expect(checkImage({ name: 'a.gif', size: 1, type: 'image/gif' }, 0)).toContain('not a JPEG or PNG');
    expect(checkImage({ name: 'a.png', size: 6e6, type: 'image/png' }, 0)).toContain('larger than 5 MB');
    expect(checkImage({ name: 'a.png', size: 1, type: 'image/png' }, 12)).toContain('up to 12');
});
