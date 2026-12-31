import '../css/app.css';
import { createApp, h, nextTick, provide, computed, type DefineComponent } from 'vue';
import type { Page } from '@inertiajs/core';
import { createInertiaApp, router, usePage } from '@inertiajs/vue3';
import Vue3Toastify, { type ToastContainerOptions } from 'vue3-toastify';
import 'vue3-toastify/dist/index.css';
import '../css/toasts.css';
import ConfirmationDialog from './components/ConfirmationDialog.vue';
import { registerFlashToasts } from './composables/useFlashToast';
import { rememberError, rememberPage } from './features/portals/recentPages';
import type { ActiveWorkspace } from './composables/usePortalContext';
import { syncAppearance } from './composables/useAppearance';

const pages = import.meta.glob<DefineComponent>('./pages/*.vue', { import: 'default' });

void createInertiaApp({
    title: (title) => (title ? `${title} · WeavDash` : 'WeavDash'),
    resolve: (name) => {
        const page = pages[`./pages/${name}.vue`];
        if (!page) throw new Error(`Unknown page: ${name}`);
        return page();
    },
    setup({ el, App, props, plugin }) {
        createApp({
            setup() {
                const page = usePage();
                provide(
                    'workspaceExperience',
                    computed(() => page.props.workspaceExperience ?? 'partner'),
                );
                provide(
                    'professionalSubscription',
                    computed(() => page.props.professionalSubscription),
                );
                return () => [h(App, props), h(ConfirmationDialog)];
            },
        })
            .use(plugin)
            .use(Vue3Toastify, {
                autoClose: 3500,
                position: 'top-right',
                theme: 'auto',
                newestOnTop: true,
                hideProgressBar: false,
                pauseOnHover: true,
            } as ToastContainerOptions)
            .mount(el);
        registerFlashToasts(props.initialPage.props);
        syncAppearance();
        // For the command dialog. The heading is there once the new page is drawn. A list that replaces its address while
        // it is filtered only reports success.
        const remember = async (page: Page) => {
            if (page.component === 'Error') return rememberError();
            await nextTick();
            const heading = document.querySelector('main h1')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
            rememberPage(page.props.activeWorkspace as ActiveWorkspace | null, page.url, heading);
        };
        router.on('navigate', ({ detail }) => void remember(detail.page));
        router.on('success', ({ detail }) => void remember(detail.page));
    },
    // Accent or mint depending on the header behind it; see --wd-progress in app.css.
    progress: { color: 'var(--wd-progress)' },
});
