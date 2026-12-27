import { expect, test } from 'vitest';
import { filterCommands } from '../src/components/shell/command-menu';
import { createActionsFor, destinationsFor, placeOf } from '../src/components/shell/navigation';
import { recentVisits, rememberVisit } from '../src/components/shell/recent';
import { A, B, workspace } from './support/backend';

const labels = (items: { label: string }[]) => items.map(({ label }) => label);

test('each kind of workspace gets its words, and only what exists here', () => {
    expect(labels(destinationsFor(workspace(A)))).toEqual(['Leads']);
    expect(labels(destinationsFor(workspace(A, { experience: 'professional' })))).toEqual(['Clients']);
    expect(destinationsFor(workspace(A, { kind: 'brand' }))).toEqual([]);
});

test.each([
    ['owner', ['Add a lead']],
    ['admin', ['Add a lead']],
    ['manager', ['Add a lead']],
    ['member', ['Add a lead']],
    ['viewer', []],
] as const)('%s is offered %j', (role, offered) => {
    expect(labels(createActionsFor(workspace(A, { role })))).toEqual(offered);
    expect(createActionsFor(workspace(A, { role, kind: 'brand' }))).toEqual([]);
});

test('a page belongs to a destination', () => {
    const destinations = destinationsFor(workspace(A));
    const place = (path: string) => {
        const { current, inside } = placeOf(`/w/${A}${path}`, destinations);
        return [current?.id, inside];
    };
    expect(place('/leads')).toEqual(['leads', false]);
    expect(place('/leads/')).toEqual(['leads', false]);
    expect(place('/leads/new')).toEqual(['leads', true]);
    expect(place('/other')).toEqual([undefined, false]);
    expect(place('')).toEqual([undefined, false]);
});

test('every typed word must fit, and recent pages are only a start', () => {
    const run = () => {};
    const groups = [
        { label: 'Recent', whileEmpty: true, commands: [{ id: '1', label: 'Aster', run }] },
        { label: 'Create', commands: [{ id: '2', label: 'Add a lead', run }] },
        { label: 'Switch workspace', commands: [{ id: '3', label: 'Aster Studio', note: 'Brand', run }] },
    ];
    const found = (query: string) => filterCommands(groups, query).flatMap(({ commands }) => labels(commands));
    expect(found('')).toEqual(['Aster', 'Add a lead', 'Aster Studio']);
    expect(found(' aster  brand ')).toEqual(['Aster Studio']);
    expect(found('switch')).toEqual(['Aster Studio']);
    expect(found('aster lead')).toEqual([]);
});

test('recent pages stay in their workspace', () => {
    const visit = (path: string, search = {}) => ({ path, search, href: path, label: path });
    rememberVisit(A, visit('/1'));
    rememberVisit(A, visit('/2'));
    rememberVisit(A, visit('/1', { q: 'x' }));
    expect(recentVisits(A, '')).toEqual([visit('/1', { q: 'x' }), visit('/2')]);
    expect(recentVisits(A, '/1')).toEqual([visit('/2')]);
    expect(recentVisits(B, '')).toEqual([]);
    for (let n = 3; n < 12; n++) rememberVisit(A, visit(`/${n}`));
    expect(recentVisits(A, '')).toHaveLength(6);
});
