<script setup lang="ts">
import { Head, Link, router, useForm } from '@inertiajs/vue3';
import { ref } from 'vue';
import FoundationShell from '../layouts/FoundationShell.vue';
import ContentSection from '../components/ContentSection.vue';
import FormField from '../components/FormField.vue';
import { Button } from '../components/ui/button';
import { useValidationFocus } from '../composables/useValidationFocus';
import type { AccountSummary, FieldErrors } from '../types/foundation';

defineProps<{
    account: AccountSummary;
    connected: boolean;
    selected: string | null;
    errors: FieldErrors;
}>();
const form = useForm({ current_password: '' });
const root = ref<HTMLElement>();
useValidationFocus(
    root,
    () => form.errors,
    () => !form.processing,
);

function connect(): void {
    if (!form.processing) form.post('/account/google', { onFinish: () => form.reset() });
}
</script>
<template>
    <Head title="Google sign-in" />
    <FoundationShell :account-name="account.name" :account-email="account.email" @logout="router.post('/logout')">
        <div ref="root" class="wd-workspace-content space-y-6">
            <header class="wd-page-heading">
                <h1>Google sign-in</h1>
                <Link href="/portal/enter" class="wd-link">Continue to workspace</Link>
            </header>
            <ContentSection title="Connected account">
                <p v-if="errors.google" role="alert" class="wd-field-error">{{ errors.google }}</p>
                <p v-if="connected" role="status">Google sign-in is connected to {{ account.email }}.</p>
                <template v-else>
                    <form v-if="selected" :aria-busy="form.processing" @submit.prevent="connect">
                        <p>Connect {{ selected }} to your WeavDash account ({{ account.email }}).</p>
                        <fieldset class="wd-fields" :disabled="form.processing">
                            <legend class="wd-sr-only">Confirm Google sign-in</legend>
                            <FormField
                                id="current_password"
                                v-model="form.current_password"
                                label="Current WeavDash password"
                                type="password"
                                autocomplete="current-password"
                                :error="form.errors.current_password"
                            />
                            <Button type="submit" class="wd-button wd-button-primary">Connect Google</Button>
                        </fieldset>
                    </form>
                    <a class="wd-table-button" href="/account/google/select">{{
                        selected ? 'Choose another Google account' : 'Choose Google account'
                    }}</a>
                </template>
            </ContentSection>
        </div>
    </FoundationShell>
</template>
