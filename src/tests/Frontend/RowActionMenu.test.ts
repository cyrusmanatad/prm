import { afterEach, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import RowActionMenu from '../../resources/js/components/RowActionMenu.vue';

const wrappers: VueWrapper[] = [];
afterEach(() => {
    wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
    vi.useRealTimers();
});

async function settle(): Promise<void> {
    for (let step = 0; step < 5; step++) {
        await flushPromises();
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
}

it('runs a selected action after the menu has closed, so focus moved by the action stays put', async () => {
    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    document.body.append(cancel);
    const seen: { trigger: HTMLElement; focused: Element | null; expanded: string | null }[] = [];
    const wrapper = mount(RowActionMenu, {
        props: {
            label: 'More actions for Latest studio',
            actions: [
                {
                    label: 'Delete lead…',
                    danger: true,
                    // Stands in for confirmAction: the dialog it opens focuses Cancel.
                    select: (trigger: HTMLElement) => {
                        seen.push({
                            trigger,
                            focused: document.activeElement,
                            expanded: trigger.getAttribute('aria-expanded'),
                        });
                        cancel.focus();
                    },
                },
            ],
        },
        attachTo: document.body,
    });
    wrappers.push(wrapper);
    const trigger = wrapper.get('button').element as HTMLButtonElement;

    await wrapper.get('button').trigger('keydown', { key: 'Enter' });
    await nextTick();
    const item = document.body.querySelector<HTMLElement>('[role="menuitem"]');
    expect(item?.textContent?.trim()).toBe('Delete lead…');
    item!.click();
    await settle();

    // The trigger is focused before the action runs, so a confirmation can return focus to it.
    expect(seen).toEqual([{ trigger, focused: trigger, expanded: 'false' }]);
    // The menu does not move focus back to its trigger after the action.
    expect(document.activeElement).toBe(cancel);
    cancel.remove();
});
