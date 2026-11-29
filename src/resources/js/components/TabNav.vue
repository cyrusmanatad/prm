<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import SoonPill from './SoonPill.vue';

export type TabLink = { href: string; label: string; current: boolean };
/** A planned view: shown in place, never a link, with the shared Soon pill. */
export type TabSoon = { label: string; soon: true };

defineProps<{ label: string; tabs: (TabLink | TabSoon)[] }>();
const isSoon = (tab: TabLink | TabSoon): tab is TabSoon => 'soon' in tab;
</script>

<template>
    <nav class="wd-tabs" :aria-label="label">
        <ul>
            <li v-for="tab in tabs" :key="isSoon(tab) ? tab.label : tab.href">
                <span v-if="isSoon(tab)" class="wd-tab-soon" aria-disabled="true">{{ tab.label }}<SoonPill /></span>
                <Link
                    v-else
                    :href="tab.href"
                    v-bind="{ 'aria-current': tab.current ? 'page' : undefined }"
                    preserve-scroll
                    >{{ tab.label }}</Link
                >
            </li>
        </ul>
    </nav>
</template>
