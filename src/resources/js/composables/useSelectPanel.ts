import { onBeforeUnmount, ref, watch, type Ref } from 'vue';
import { autoUpdate, computePosition, flip, hide, offset, shift, size } from '@floating-ui/dom';

const EDGE = 8;

/**
 * Keeps an open select list above everything that could cut it off. The list stays where it is in the document, so
 * it works inside a modal dialog, but the browser paints it in the top layer: no scrolling dialog, drawer or rounded
 * card clips it. It opens below its trigger, or above when there is more room there, and never leaves the screen.
 * Browsers without the popover API keep the plain list placed by CSS.
 */
export function useSelectPanel(anchor: Ref<HTMLElement | undefined>, panel: Ref<HTMLElement | undefined>) {
    const above = ref(false);
    let stop: (() => void) | undefined;

    async function place(trigger: HTMLElement, list: HTMLElement): Promise<void> {
        // Measure the natural height again, so a list that was squeezed can grow back. Growing clamps how far the
        // options are scrolled, so keep that and put it back below.
        const options = list.querySelector<HTMLElement>('.wd-select-options');
        const scrolled = options?.scrollTop ?? 0;
        list.style.removeProperty('--wd-select-room');
        list.style.setProperty('--wd-select-width', `${trigger.offsetWidth}px`);
        const { x, y, placement, middlewareData } = await computePosition(trigger, list, {
            strategy: 'fixed',
            // Stay on the side already chosen while it fits, so filtering does not make the list jump.
            placement: above.value ? 'top-start' : 'bottom-start',
            middleware: [
                // A list as wide as its trigger joins it; a wider one is a separate card.
                offset(({ rects }) => (rects.floating.width > rects.reference.width + 1 ? 4 : 0)),
                flip({ padding: EDGE, crossAxis: false }),
                shift({ padding: EDGE }),
                size({
                    padding: EDGE,
                    apply: ({ availableHeight }) =>
                        list.style.setProperty('--wd-select-room', `${Math.max(0, Math.floor(availableHeight))}px`),
                }),
                // Only scrolling containers count: an on-screen keyboard covering the trigger must not hide the list.
                hide({ rootBoundary: 'document' }),
            ],
        });
        if (panel.value !== list) return;
        if (options && options.scrollTop !== scrolled) options.scrollTop = scrolled;
        above.value = placement.startsWith('top');
        const away = middlewareData.hide?.referenceHidden === true;
        Object.assign(list.style, {
            left: `${x}px`,
            top: `${y}px`,
            // Invisible rather than removed while its trigger is scrolled away, so keyboard focus is kept.
            opacity: away ? '0' : '',
            pointerEvents: away ? 'none' : '',
        });
    }

    watch(
        panel,
        (list) => {
            stop?.();
            stop = undefined;
            above.value = false;
            const trigger = anchor.value;
            if (!list || !trigger || typeof list.showPopover !== 'function') return;
            list.setAttribute('popover', 'manual');
            list.showPopover();
            stop = autoUpdate(trigger, list, () => void place(trigger, list));
        },
        { flush: 'post' },
    );
    onBeforeUnmount(() => stop?.());

    return { above };
}
