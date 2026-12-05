<script setup lang="ts">
import '../../css/records.css';
import { router } from '@inertiajs/vue3';
import FoundationShell from '../layouts/FoundationShell.vue';
defineProps<{
    accountName: string;
    accountEmail?: string;
    title: string;
    workspaceName?: string;
    status?: string;
    errors?: Record<string, string>;
}>();
</script>

<template>
    <FoundationShell :account-name="accountName" :account-email="accountEmail" @logout="router.post('/logout')">
        <div class="rec-page wd-finance">
            <header class="rec-header">
                <div>
                    <h1>{{ title }}</h1>
                    <p><slot name="description" /></p>
                </div>
                <div v-if="$slots.actions" class="rec-header-actions"><slot name="actions" /></div>
            </header>
            <div v-if="Object.keys(errors ?? {}).length" role="alert" class="wd-banner rec-banner">
                <p v-for="(message, key) in errors" :key="key">{{ message }}</p>
                <slot name="error-action" />
            </div>
            <slot />
        </div>
    </FoundationShell>
</template>
