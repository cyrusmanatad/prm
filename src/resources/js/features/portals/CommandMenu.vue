<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onUnmounted, ref, useId, type Ref } from 'vue';
import { router } from '@inertiajs/vue3';
import { ArrowRight, Search, X } from '@lucide/vue';
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui';
import { usePortalContext } from '../../composables/usePortalContext';
import { filterCommands, portalCommands, type Command } from './commands';
import type { PortalExperience } from './portalNavigation';
import { recentPages, type RecentPage } from './recentPages';

/** Goes to a page, starts something new or searches a list, as the command menu of the React application does. */
const props = defineProps<{ experience: PortalExperience; fixture?: boolean }>();

const { owner, workspace } = usePortalContext();
const subscription = inject<Ref<{ state: string } | undefined>>('professionalSubscription', ref(undefined));
// Presentation only: the server decides on every request.
const canCreate = computed(() => {
    const role = workspace.value?.role;
    return (
        !!role && role !== 'viewer' && (props.experience !== 'professional' || subscription.value?.state === 'active')
    );
});

const id = useId();
const shortcut = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K';
const button = ref<HTMLButtonElement>();
const list = ref<HTMLElement>();
const open = ref(false);
const query = ref('');
const active = ref(0);
const recent = ref<RecentPage[]>([]);
let opener: HTMLElement | null = null;

const groups = computed(() =>
    filterCommands(
        portalCommands({
            experience: props.experience,
            owner: owner.value,
            canCreate: canCreate.value,
            recent: recent.value,
            query: query.value,
        }),
        query.value,
    ),
);
const commands = computed(() => groups.value.flatMap((group) => group.commands));
const current = computed(() => commands.value[active.value]);
const noPage = computed(() => groups.value.every((group) => group.fromQuery));
const optionId = (command: Command) => `${id}-${command.id}`;

function show(): void {
    const focused = document.activeElement;
    // Safari does not focus a button on a click.
    opener = focused instanceof HTMLElement && focused !== document.body ? focused : (button.value ?? null);
    query.value = '';
    active.value = 0;
    recent.value = recentPages();
    open.value = true;
}
function returnFocus(event: Event): void {
    event.preventDefault();
    (opener?.isConnected ? opener : button.value)?.focus();
}
function run(command: Command): void {
    open.value = false;
    if (!props.fixture) router.get(command.href);
}
function type(event: Event): void {
    query.value = (event.target as HTMLInputElement).value;
    active.value = 0;
}
async function move(step: number): Promise<void> {
    const count = commands.value.length;
    active.value = (active.value + step + count) % count;
    await nextTick();
    list.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
}
function onFieldKey(event: KeyboardEvent): void {
    // Enter and the arrows first belong to an input method that is composing.
    if (event.isComposing) return;
    if (event.key === 'ArrowDown') void move(1);
    else if (event.key === 'ArrowUp') void move(-1);
    else if (event.key === 'Enter' && current.value) run(current.value);
    else return;
    event.preventDefault();
}
function onShortcut(event: KeyboardEvent): void {
    if (event.key?.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
    // The text editor adds links with it, and another dialog or menu keeps the page behind it closed.
    if (event.defaultPrevented) return;
    if (!open.value && document.querySelector('dialog[open], [role="dialog"], [role="menu"]')) return;
    event.preventDefault();
    // A key that is held must not open and close it again.
    if (event.repeat) return;
    if (open.value) open.value = false;
    else show();
}
onMounted(() => document.addEventListener('keydown', onShortcut));
onUnmounted(() => document.removeEventListener('keydown', onShortcut));
</script>

<template>
    <button
        ref="button"
        type="button"
        class="wd-portal-search"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        @click="show"
    >
        <Search :size="18" aria-hidden="true" class="wd-portal-search-icon" />
        <span class="wd-portal-search-label">Search or go to</span>
        <kbd class="wd-portal-search-key" aria-hidden="true">{{ shortcut }}</kbd>
    </button>
    <DialogRoot v-model:open="open">
        <DialogPortal>
            <DialogOverlay class="wd-portal-drawer-overlay" />
            <DialogContent
                class="wd-command"
                v-bind="{ 'aria-describedby': undefined }"
                @close-auto-focus="returnFocus"
            >
                <DialogTitle class="wd-sr-only">Search, go to a page or start something new</DialogTitle>
                <div class="wd-command-field">
                    <Search :size="18" aria-hidden="true" />
                    <input
                        role="combobox"
                        aria-label="Search or go to"
                        aria-expanded="true"
                        :aria-controls="`${id}-list`"
                        :aria-activedescendant="current && optionId(current)"
                        aria-autocomplete="list"
                        autocomplete="off"
                        spellcheck="false"
                        maxlength="120"
                        placeholder="Search or go to"
                        :value="query"
                        @input="type"
                        @keydown="onFieldKey"
                    />
                    <!-- The name holds what the key shows, for those who speak to their computer. -->
                    <DialogClose class="wd-command-close" v-bind="{ 'aria-label': 'Esc: close' }">
                        <kbd>Esc</kbd>
                        <X :size="18" aria-hidden="true" />
                    </DialogClose>
                </div>
                <!-- A press on a heading keeps the focus in the field. -->
                <div
                    :id="`${id}-list`"
                    ref="list"
                    role="listbox"
                    aria-label="Pages and actions"
                    class="wd-command-list"
                    @mousedown.prevent
                >
                    <div
                        v-for="(group, index) in groups"
                        :key="group.label"
                        role="group"
                        :aria-labelledby="`${id}-group-${index}`"
                    >
                        <p :id="`${id}-group-${index}`" role="presentation" class="wd-command-group">
                            {{ group.label }}
                        </p>
                        <!-- The field handles the keyboard for every option. -->
                        <div
                            v-for="command in group.commands"
                            :id="optionId(command)"
                            :key="command.id"
                            role="option"
                            :aria-selected="command === current"
                            class="wd-command-option"
                            @pointermove="active = commands.indexOf(command)"
                            @click="run(command)"
                        >
                            <component :is="command.icon" v-if="command.icon" :size="18" aria-hidden="true" />
                            <span class="wd-command-label"
                                >{{ command.label
                                }}<span v-if="command.note" class="wd-command-note">
                                    <span aria-hidden="true">— </span>{{ command.note }}</span
                                ></span
                            >
                            <ArrowRight
                                v-if="command === current"
                                :size="16"
                                aria-hidden="true"
                                class="wd-command-arrow"
                            />
                        </div>
                    </div>
                </div>
                <p role="status" class="wd-command-status">
                    {{ noPage ? `No page or action matches “${query.trim()}”.` : '' }}
                </p>
                <p class="wd-command-keys" aria-hidden="true">
                    <span><kbd>↑</kbd> <kbd>↓</kbd> to move</span>
                    <span><kbd>Enter</kbd> to open</span>
                </p>
            </DialogContent>
        </DialogPortal>
    </DialogRoot>
</template>
