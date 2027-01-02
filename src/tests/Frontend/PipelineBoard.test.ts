import { afterEach, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import PipelineBoard from '../../resources/js/features/pipeline/PipelineBoard.vue';
import SelectField from '../../resources/js/components/SelectField.vue';
import type { Entry } from '../../resources/js/features/pipeline/types';

const wrappers: VueWrapper[] = [];
afterEach(() => {
    wrappers.forEach((wrapper) => wrapper.unmount());
    wrappers.length = 0;
    vi.useRealTimers();
});
const lead = (stage: string, currency = 'USD', value_minor = '100'): Entry => ({
    id: stage,
    brand_name: `${stage} studio`,
    contact_name: null,
    contact_email: null,
    stage,
    currency,
    value_minor,
    version: 1,
    next_action_due: null,
});
function board(extra: Record<string, unknown> = {}) {
    const wrapper = mount(PipelineBoard, {
        props: {
            entries: [lead('lead')],
            counts: [
                { stage: 'lead', count: 26 },
                { stage: 'pitched', count: 1 },
            ],
            totals: [{ currency: 'USD', amount_minor: '2700', count: 27 }],
            filters: { q: '', stage: '', due: false },
            nextCursor: 'page-two',
            ...extra,
        },
    });
    wrappers.push(wrapper);
    return wrapper;
}
it('uses matching counts across pages and labels page-only money separately', () => {
    const wrapper = board();
    const pitched = wrapper.get('section[aria-label="Pitched"]');
    expect(pitched.text()).toContain('1 leads on other pages');
    expect(pitched.find('h3').text()).toBe('Pitched');
    expect(pitched.find('.column-count').text()).toBe('1');
    expect(wrapper.get('section[aria-label="Lead"]').text()).toContain('Page value: USD 1.00');
    expect(wrapper.find('.pipeline-total').text()).toBe('USD 27.00');
});
it('keeps Repeat Client and Lost out of Active and retains exact separate currencies', () => {
    const wrapper = board({
        entries: [lead('active'), lead('repeat-client', 'PHP', '999999999999999999'), lead('lost')],
        counts: [
            { stage: 'active', count: 1 },
            { stage: 'repeat-client', count: 1 },
            { stage: 'lost', count: 1 },
        ],
    });
    expect(wrapper.get('section[aria-label="Active"]').findAll('button')).toHaveLength(1);
    expect(wrapper.get('section[aria-label="Repeat Client"]').text()).toContain('PHP 9,999,999,999,999,999.99');
    expect(wrapper.get('section[aria-label="Lost"]').text()).toContain('Lost');
    expect(wrapper.findAll('.pipeline-grid > section')).toHaveLength(5);
});
it('queries the server with reset cursors and restores controls on browser history props', async () => {
    vi.useFakeTimers();
    const wrapper = board();
    await wrapper.get('#pipeline-search').setValue('Older target');
    await vi.advanceTimersByTimeAsync(300);
    expect(wrapper.emitted('load')?.at(-1)).toEqual([{ q: 'Older target' }]);
    await wrapper.setProps({ filters: { q: 'Older target', stage: '', due: false } });
    await wrapper.setProps({ filters: { q: '', stage: 'lost', due: true } });
    expect((wrapper.get('#pipeline-search').element as HTMLInputElement).value).toBe('');
    expect((wrapper.get('input[type="checkbox"]').element as HTMLInputElement).checked).toBe(true);
    await wrapper.setProps({ filters: { q: 'Older target', stage: '', due: false } });
    expect((wrapper.get('#pipeline-search').element as HTMLInputElement).value).toBe('Older target');
    await wrapper
        .findAll('button')
        .find((button) => button.text() === 'Next 25 leads')!
        .trigger('click');
    expect(wrapper.emitted('load')?.at(-1)).toEqual([{ q: 'Older target', cursor: 'page-two' }]);
    await wrapper
        .findAll('button')
        .find((button) => button.text().startsWith('Lost'))!
        .trigger('click');
    expect(wrapper.emitted('load')?.at(-1)).toEqual([{ q: 'Older target', stage: 'lost' }]);
});
it('does not erase newer search text when an earlier response returns', async () => {
    vi.useFakeTimers();
    const wrapper = board();
    await wrapper.get('#pipeline-search').setValue('Older');
    await vi.advanceTimersByTimeAsync(300);
    await wrapper.get('#pipeline-search').setValue('Older target');
    await wrapper.setProps({ filters: { q: 'Older', stage: '', due: false } });
    expect((wrapper.get('#pipeline-search').element as HTMLInputElement).value).toBe('Older target');
    await vi.advanceTimersByTimeAsync(300);
    expect(wrapper.emitted('load')?.at(-1)).toEqual([{ q: 'Older target' }]);
});

it('resets paging when a filter is edited before its debounce runs', async () => {
    vi.useFakeTimers();
    const wrapper = board();
    await wrapper.get('#pipeline-search').setValue('New query');
    await wrapper
        .findAll('button')
        .find((button) => button.text() === 'Next 25 leads')!
        .trigger('click');
    expect(wrapper.emitted('load')?.at(-1)).toEqual([{ q: 'New query' }]);
    await vi.advanceTimersByTimeAsync(300);
    expect(wrapper.emitted('load')).toHaveLength(1);
});

it('cancels an unsubmitted search when browser history restores another filter', async () => {
    vi.useFakeTimers();
    const wrapper = board();
    await wrapper.get('#pipeline-search').setValue('Unsubmitted draft');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await wrapper.setProps({ filters: { q: 'Restored query', stage: 'lead', due: false } });
    await vi.advanceTimersByTimeAsync(300);
    expect(wrapper.emitted('load')).toBeUndefined();
    expect((wrapper.get('#pipeline-search').element as HTMLInputElement).value).toBe('Restored query');
});

function transfer() {
    return { effectAllowed: '', dropEffect: '', setData: vi.fn() };
}
it('allows only local writer drags, highlights other stages and clears cancelled or same-stage drags', async () => {
    const wrapper = board({ movable: true });
    const card = wrapper.get('.lead-card');
    const dataTransfer = transfer();
    expect(card.attributes('draggable')).toBe('true');
    await wrapper.get('section[aria-label="Pitched"]').trigger('drop', { dataTransfer });
    expect(wrapper.emitted('move')).toBeUndefined();
    await card.trigger('dragstart', { dataTransfer });
    expect(card.classes()).toContain('lead-dragging');
    expect(wrapper.get('section[aria-label="Lead"]').classes()).not.toContain('column-accepts');
    const target = wrapper.get('section[aria-label="Pitched"]');
    expect(target.classes()).toContain('column-accepts');
    await target.trigger('dragover', { dataTransfer });
    expect(target.classes()).toContain('column-over');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await wrapper.vm.$nextTick();
    expect(target.classes()).not.toContain('column-over');
    await card.trigger('dragstart', { dataTransfer });
    await wrapper.get('section[aria-label="Lead"]').trigger('drop', { dataTransfer });
    expect(wrapper.emitted('move')).toBeUndefined();
    expect(card.classes()).not.toContain('lead-dragging');
    await card.trigger('dragstart', { dataTransfer });
    await card.trigger('dragend');
    expect(target.classes()).not.toContain('column-accepts');
    await card.trigger('dragstart', { dataTransfer });
    await target.trigger('drop', { dataTransfer });
    await target.trigger('drop', { dataTransfer });
    expect(wrapper.emitted('move')).toEqual([[lead('lead'), 'pitched']]);
});
it.each([{ movable: false }, { movable: true, loading: true }, { movable: true, moving: 'lead' }, {}])(
    'disables dragging for static, read-only, loading and pending boards: %j',
    async (props) => {
        const wrapper = board(props);
        const card = wrapper.get('.lead-card');
        expect(card.attributes('draggable')).toBe('false');
        await card.trigger('dragstart', { dataTransfer: transfer() });
        await wrapper.get('section[aria-label="Pitched"]').trigger('drop');
        expect(wrapper.emitted('move')).toBeUndefined();
    },
);

it('offers one stage filter as chips counting every stage under the other filters', async () => {
    const wrapper = board({
        filters: { q: 'studio', stage: 'lead', due: false },
        counts: [{ stage: 'lead', count: 26 }],
        stageCounts: [
            { stage: 'lead', count: 26 },
            { stage: 'pitched', count: 1 },
            { stage: 'lost', count: 2 },
        ],
    });
    const chips = wrapper.get('[role="group"][aria-label="Filter by stage"]');
    expect(chips.findAll('button').map((chip) => chip.text().replace(/\s+/g, ' '))).toEqual([
        'All 29',
        'Lead 26',
        'Pitched 1',
        'Negotiating 0',
        'Onboarded 0',
        'Active 0',
        'Repeat Client 0',
        'Lost 2',
    ]);
    expect(chips.get('[aria-pressed="true"]').text()).toContain('Lead');
    // Phones get the same filter as a Stage select with counts (UXR-12); the Apply button is gone.
    const phone = wrapper.getComponent(SelectField);
    expect(phone.props('label')).toBe('Filter by stage');
    expect(phone.props('modelValue')).toBe('lead');
    expect((phone.props('options') as { label: string }[]).map((option) => option.label)).toEqual([
        'All (29)',
        'Lead (26)',
        'Pitched (1)',
        'Negotiating (0)',
        'Onboarded (0)',
        'Active (0)',
        'Repeat Client (0)',
        'Lost (2)',
    ]);
    phone.vm.$emit('change', 'lost');
    expect(wrapper.emitted('load')?.at(-1)).toEqual([{ q: 'studio', stage: 'lost' }]);
    expect(wrapper.findAll('button').some((button) => button.text() === 'Apply filters')).toBe(false);
    await chips.findAll('button')[2]!.trigger('click');
    expect(wrapper.emitted('load')?.at(-1)).toEqual([{ q: 'studio', stage: 'pitched' }]);
    // Older callers without stage counts fall back to the board counts.
    const older = board({ counts: [{ stage: 'lead', count: 3 }] });
    expect(older.get('[aria-pressed="true"]').text().replace(/\s+/g, ' ')).toBe('All 3');
});

it('shows six leads per column until the rest are opened', async () => {
    const many = Array.from({ length: 8 }, (_, index) => ({ ...lead('lead'), id: `lead-${index}` }));
    const wrapper = board({ entries: many, counts: [{ stage: 'lead', count: 8 }], movable: true });
    const column = wrapper.get('section[aria-label="Lead"]');
    expect(column.findAll('.lead-card')).toHaveLength(6);
    const more = column.get('.column-more');
    expect(more.text()).toBe('Show 2 more');
    expect(more.attributes('aria-label')).toBe('Show 2 more Lead leads');
    expect(more.attributes('aria-expanded')).toBe('false');
    await more.trigger('click');
    expect(column.findAll('.lead-card')).toHaveLength(8);
    expect(more.text()).toBe('Show fewer');
});

it('lists leads with stage, value and due state for phones', async () => {
    const overdue = { ...lead('pitched', 'PHP', '250000'), id: 'due', brand_name: 'Due studio' };
    overdue.next_action_due = '2020-01-01T01:00:00Z';
    const wrapper = board({ entries: [overdue], counts: [{ stage: 'pitched', count: 1 }] });
    const row = wrapper.get('ul[aria-label="Leads"] .lead-row');
    expect(row.text().replace(/\s+/g, ' ')).toContain('Open Due studio');
    expect(row.text()).toContain('Pitched');
    expect(row.text()).toContain('Action due');
    await row.trigger('click');
    expect(wrapper.emitted('open')?.at(-1)).toEqual(['due']);
});

it('shows a loading list instead of "no matches" while a search reloads an empty board', async () => {
    const wrapper = board({ entries: [], counts: [], totals: [], nextCursor: null, loading: true });
    expect(wrapper.find('.wd-list-loading').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('No leads match these filters');
    expect(wrapper.text()).not.toContain('0 leads on this page');
    // One message only: the loading list replaces the line above the board.
    expect(wrapper.findAll('[role="status"]').map((status) => status.text())).toEqual(['Loading leads…']);
    await wrapper.setProps({ loading: false });
    expect(wrapper.find('.wd-list-loading').exists()).toBe(false);
    expect(wrapper.text()).toContain('No leads match these filters');
});

it('keeps the leads on screen while a filter reloads them', () => {
    const wrapper = board({ loading: true });
    expect(wrapper.find('.wd-list-loading').exists()).toBe(false);
    expect(wrapper.findAll('.lead-card')).toHaveLength(1);
    expect(wrapper.findAll('[role="status"]').map((status) => status.text())).toEqual(['Loading leads…']);
});

it('marks each column and phone row with its stage beside the stage name', () => {
    const wrapper = board({
        entries: [lead('pitched'), lead('lost')],
        counts: [
            { stage: 'pitched', count: 1 },
            { stage: 'lost', count: 1 },
        ],
    });
    for (const [stage, label] of [
        ['pitched', 'Pitched'],
        ['lost', 'Lost'],
    ]) {
        const title = wrapper.get(`section[aria-label="${label}"] .column-title`);
        expect(title.find(`.stage-mark.is-${stage}`).exists()).toBe(true);
        expect(title.get('h3').text()).toBe(label);
    }
    const rows = wrapper.findAll('.lead-row-meta');
    expect(rows[0]!.find('.stage-mark.is-pitched').exists()).toBe(true);
    expect(rows[0]!.text()).toContain('Pitched');
    expect(wrapper.find('.stage-dot').exists()).toBe(false);
});
