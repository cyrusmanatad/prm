import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { nextTick, reactive, ref } from 'vue';
import CommandMenu from '../../resources/js/features/portals/CommandMenu.vue';
import { filterCommands, portalCommands } from '../../resources/js/features/portals/commands';
import {
    clearRecentPages,
    recentPages,
    rememberError,
    rememberPage,
} from '../../resources/js/features/portals/recentPages';
import type { PortalExperience } from '../../resources/js/features/portals/portalNavigation';

const visit = vi.hoisted(() => vi.fn());
const page = reactive<{ url: string; props: Record<string, unknown> }>({ url: '/partner/home', props: {} });
vi.mock('@inertiajs/vue3', () => ({ usePage: () => page, router: { get: visit } }));

const workspace = (experience: PortalExperience = 'partner', role = 'owner', name = 'Bea Studio') => ({
    kind: experience === 'brand' ? 'brand' : 'creator',
    experience: experience === 'professional' ? 'professional' : 'partner',
    name,
    role,
});
const offered = (experience: PortalExperience, query = '', options = {}) =>
    Object.fromEntries(
        filterCommands(
            portalCommands({ experience, owner: true, canCreate: true, recent: [], query, ...options }),
            query,
        ).map((group) => [group.label, group.commands.map(({ label, href }) => `${label} ${href}`)]),
    );

const wrappers: VueWrapper[] = [];
beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    page.props = { activeWorkspace: workspace() };
});
afterEach(() => {
    wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
    clearRecentPages();
    visit.mockReset();
    document.body.innerHTML = '';
});

it('offers the working destinations, creation and the workspace page of each portal', () => {
    const partner = offered('partner');
    expect(Object.keys(partner)).toEqual(['Go to', 'Create', 'Workspace']);
    expect(partner['Go to']).toContain('My leads /partner/leads');
    expect(partner['Go to']!.join()).not.toMatch(/Inbox|Autopilot|Earnings/);
    expect(partner['Create']).toEqual(['Add a lead /partner/leads?create=1']);
    expect(partner['Workspace']).toEqual(['Switch workspace /workspaces']);
    expect(offered('professional')['Create']).toEqual(['Add a client /professional/leads?create=1']);
    expect(offered('brand')).not.toHaveProperty('Create');
    expect(offered('partner', '', { canCreate: false })).not.toHaveProperty('Create');
    expect(offered('partner', '', { owner: false })['Go to']!.join()).not.toContain('Private invoice drafts');
});

it('matches every word in the group, name or note, and always ends with the search', () => {
    expect(offered('partner', ' LEADS  my ')).toEqual({
        'Go to': ['My leads /partner/leads'],
        Search: ['Search leads for “LEADS my” /partner/leads?q=LEADS%20my'],
    });
    expect(offered('partner', 'a&b #1')).toEqual({
        Search: ['Search leads for “a&b #1” /partner/leads?q=a%26b%20%231'],
    });
    expect(offered('professional', 'zz')).toEqual({
        Search: ['Search clients for “zz” /professional/leads?q=zz'],
    });
    expect(offered('brand', 'zz')).toEqual({
        Search: [
            'Search lead registrations for “zz” /brand/lead-registrations?q=zz',
            'Search partners for “zz” /brand?q=zz',
        ],
    });
    expect(offered('partner', '   ')).not.toHaveProperty('Search');
});

it('remembers recent pages of one workspace, newest first, without the open one', () => {
    const own = workspace();
    rememberPage(own, '/partner/leads?q=x&create=1#create', 'My leads');
    rememberPage(own, '/partner/campaigns/1', 'Summer launch');
    expect(recentPages()).toEqual([{ key: '/partner/leads', href: '/partner/leads?q=x', label: 'My leads' }]);
    rememberPage(own, '/partner/leads', 'My leads');
    expect(recentPages()).toEqual([
        { key: '/partner/campaigns/1', href: '/partner/campaigns/1', label: 'Summer launch', note: 'Campaigns' },
    ]);
    for (let n = 2; n < 12; n++) rememberPage(own, `/partner/campaigns/${n}`, `Campaign ${n}`);
    expect(recentPages()).toHaveLength(6);
    // Home greets the person; its sidebar name says where it leads.
    rememberPage(own, '/partner/home', 'Good morning, Bea');
    rememberPage(own, '/partner/leads', 'My leads');
    expect(recentPages()[0]).toEqual({ key: '/partner/home', href: '/partner/home', label: 'Home' });

    // An error page is not remembered, and the page before it can be opened again.
    rememberError();
    expect(recentPages()[0]!.label).toBe('My leads');
    expect(recentPages()).toHaveLength(6);

    // Another workspace, or a page outside the portal, forgets the names.
    rememberPage(workspace('partner', 'owner', 'Other'), '/partner/home', 'Home');
    expect(recentPages()).toEqual([]);
    rememberPage(workspace('partner', 'owner', 'Other'), '/partner/leads', 'My leads');
    expect(recentPages()).toHaveLength(1);
    rememberPage(workspace('partner', 'owner', 'Other'), '/workspaces', 'Workspaces');
    expect(recentPages()).toEqual([]);
});

function menu(experience: PortalExperience = 'partner', props = {}, subscription?: string) {
    const wrapper = mount(CommandMenu, {
        props: { experience, ...props },
        attachTo: document.body,
        global: { provide: { professionalSubscription: ref(subscription && { state: subscription }) } },
    });
    wrappers.push(wrapper);
    return wrapper;
}
const field = () => document.querySelector<HTMLInputElement>('[role="combobox"]');
const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
const selected = () => document.querySelector('[aria-selected="true"]')?.textContent?.trim();
const settle = async () => {
    await flushPromises();
    await new Promise((resolve) => setTimeout(resolve, 5));
    await nextTick();
};
async function press(key: string, init: KeyboardEventInit = {}, target: Element = document.activeElement!) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    await settle();
    return event;
}
async function type(text: string) {
    field()!.value = text;
    field()!.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
}

it('opens from the field, moves with the arrows and returns the focus', async () => {
    const button = menu().get('button');
    expect(button.text()).toContain('Search or go to');
    expect(button.attributes('aria-haspopup')).toBe('dialog');
    await button.trigger('click');
    await settle();
    expect(document.activeElement).toBe(field());
    expect(selected()).toBe('Home');
    expect(field()!.getAttribute('aria-activedescendant')).toBe(options()[0]!.id);
    await press('ArrowUp');
    expect(selected()).toBe('Switch workspace');
    await press('ArrowDown');
    expect(selected()).toBe('Home');
    await press('Escape');
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(button.element);
});

it('searches leads with Enter when no page matches, and starts empty next time', async () => {
    const button = menu().get('button');
    await button.trigger('click');
    await settle();
    await type('Tidewater');
    expect(options()).toHaveLength(1);
    expect(document.querySelector('[role="status"]')!.textContent).toContain('No page or action matches');
    await press('Enter', { isComposing: true });
    expect(visit).not.toHaveBeenCalled();
    await press('Enter');
    expect(visit).toHaveBeenCalledExactlyOnceWith('/partner/leads?q=Tidewater');
    expect(field()).toBeNull();
    await button.trigger('click');
    await settle();
    expect(field()!.value).toBe('');
});

it('opens a row with a click, but not on a design fixture', async () => {
    const button = menu('brand', { fixture: true }).get('button');
    await button.trigger('click');
    await settle();
    options()[1]!.click();
    await settle();
    expect(field()).toBeNull();
    expect(visit).not.toHaveBeenCalled();
});

it('follows Ctrl or Cmd K unless it was handled or another dialog is open', async () => {
    menu();
    const input = document.body.appendChild(document.createElement('input'));
    input.focus();
    expect((await press('k', { ctrlKey: true })).defaultPrevented).toBe(true);
    expect(field()).not.toBeNull();
    await press('k', { ctrlKey: true, repeat: true });
    expect(field()).not.toBeNull();
    await press('K', { metaKey: true });
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(input);

    await press('k');
    await press('k', { ctrlKey: true, shiftKey: true });
    expect(field()).toBeNull();
    input.addEventListener('keydown', (event) => event.preventDefault(), { once: true });
    await press('k', { ctrlKey: true });
    expect(field()).toBeNull();
    const other = document.body.appendChild(document.createElement('dialog'));
    other.setAttribute('open', '');
    await press('k', { ctrlKey: true });
    expect(field()).toBeNull();
});

it('offers creation only to those who can create', async () => {
    const creates = async (experience: PortalExperience, role: string, subscription?: string) => {
        page.props = { activeWorkspace: workspace(experience, role) };
        const wrapper = menu(experience, {}, subscription);
        await wrapper.get('button').trigger('click');
        await settle();
        const found = options().some((option) => option.textContent?.includes('Add a'));
        wrapper.unmount();
        await settle();
        return found;
    };
    expect(await creates('partner', 'member')).toBe(true);
    expect(await creates('partner', 'viewer')).toBe(false);
    expect(await creates('professional', 'owner', 'active')).toBe(true);
    expect(await creates('professional', 'owner', 'expired')).toBe(false);
    expect(await creates('brand', 'owner')).toBe(false);
});
