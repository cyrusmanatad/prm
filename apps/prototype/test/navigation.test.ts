import { expect, test } from 'vitest';
import { areasFor, createActions, findArea, phoneTabs } from '../src/app/navigation';
import { CHOICES, EXPERIENCES } from '../src/app/view';

const labels = (...args: Parameters<typeof areasFor>) => areasFor(...args).map(({ label }) => label);

test('each experience has the destinations of design D2, in order', () => {
    expect(labels('partner', 'owner')).toEqual([
        'Home',
        'Leads',
        'Contacts',
        'Follow-ups',
        'Onboarding',
        'Brands',
        'Media kit',
        'Money',
    ]);
    expect(labels('professional', 'owner')).toEqual([
        'Home',
        'Clients',
        'Contacts',
        'Follow-ups',
        'Onboarding',
        'Brands',
        'Portfolio',
        'Money',
    ]);
    expect(labels('brand', 'owner')).toEqual(['Home', 'Partners', 'Leads', 'Campaigns', 'Rewards', 'Setup reviews']);
});

test('only the owner is offered Money and an invoice', () => {
    for (const role of CHOICES.role) {
        const owner = role === 'owner';
        expect(labels('partner', role).includes('Money'), role).toBe(owner);
        expect(labels('professional', role).includes('Money'), role).toBe(owner);
        expect(
            createActions('partner', role).some(({ id }) => id === 'invoice'),
            role,
        ).toBe(owner);
    }
});

test('creating follows the role: viewers never, and in a Brand only owner and admin', () => {
    const able = (experience: (typeof EXPERIENCES)[number]) =>
        CHOICES.role.filter((role) => createActions(experience, role).length > 0);
    expect(able('partner')).toEqual(['owner', 'admin', 'manager', 'member']);
    expect(able('professional')).toEqual(['owner', 'admin', 'manager', 'member']);
    expect(able('brand')).toEqual(['owner', 'admin']);
});

test('a phone has four destinations that every role may open, and each action leads to a known place', () => {
    for (const experience of EXPERIENCES) {
        for (const role of CHOICES.role) {
            const ids = areasFor(experience, role).map(({ id }) => id);
            expect(phoneTabs(experience)).toHaveLength(4);
            expect(ids).toEqual(expect.arrayContaining(phoneTabs(experience)));
            for (const { area } of createActions(experience, role)) expect(ids).toContain(area);
        }
        expect(findArea(experience, 'settings')?.label).toBe('Settings');
        expect(findArea(experience, 'nowhere')).toBeUndefined();
    }
});
