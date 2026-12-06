<script setup lang="ts">
import { Head, router } from '@inertiajs/vue3';
import { computed, onMounted, ref } from 'vue';
import FoundationShell from '../layouts/FoundationShell.vue';
import FormField from '../components/FormField.vue';
import { Button } from '../components/ui/button';

/**
 * The public enquiry form of a media kit (D50). Same fields and shell as the lead link form (PublicLead.vue), plus
 * an optional message. The creator's own contact details are never shown here.
 */
const props = defineProps<{
    kit: { id: string; title: string; professional: boolean };
    form: string;
    errors?: Record<string, string>;
    status?: string;
}>();
const brand = ref('');
const name = ref('');
const email = ref('');
const message = ref('');
// Hidden from people and assistive technology; only automated senders fill it.
const companySite = ref('');
const consent = ref(false);
const busy = ref(false);
const done = ref(false);
const key = ref('');
const MESSAGE_LIMIT = 1000;
const kitUrl = computed(() => `/kits/${props.kit.id}`);
const noun = computed(() => (props.kit.professional ? 'portfolio' : 'media kit'));
onMounted(() => {
    key.value = crypto.randomUUID();
});
function submit(): void {
    if (busy.value) return;
    router.post(
        `/kits/${props.kit.id}/contact`,
        {
            form: props.form,
            idempotency_key: key.value,
            brand_name: brand.value,
            contact_name: name.value,
            email: email.value,
            message: message.value,
            consent: consent.value,
            company_site: companySite.value,
        },
        {
            preserveScroll: true,
            onStart: () => (busy.value = true),
            onFinish: () => (busy.value = false),
            onSuccess: () => (done.value = true),
        },
    );
}
</script>
<template>
    <Head :title="`Contact ${kit.title}`" /><FoundationShell
        ><div class="wd-workspace-content">
            <div class="wd-page-heading">
                <h1>Send your details to {{ kit.title }}</h1>
                <p class="wd-description">
                    {{ kit.title }} will see your details in WeavDash and can reply to you by email. Their own contact
                    details are not shared here.
                </p>
            </div>
            <!-- The app toast announces the result; this card keeps it on the page. -->
            <div v-if="status || done" class="wd-card kit-contact-done">
                <p>Enquiry sent. {{ kit.title }} can now follow up with you.</p>
                <a :href="kitUrl" class="wd-link">Back to the {{ noun }}</a>
            </div>
            <form v-else class="wd-card wd-fields" :aria-busy="busy" @submit.prevent="submit">
                <p v-if="errors?.limit" class="wd-field-error" role="alert">{{ errors.limit }}</p>
                <p v-if="errors?.form" class="wd-field-error" role="alert">{{ errors.form }}</p>
                <FormField
                    id="enquiry-brand"
                    v-model="brand"
                    label="Client name (individual or business)"
                    autocomplete="organization"
                    :maxlength="160"
                    :error="errors?.brand_name"
                /><FormField
                    id="enquiry-contact"
                    v-model="name"
                    label="Contact name"
                    autocomplete="name"
                    :maxlength="120"
                    :error="errors?.contact_name"
                /><FormField
                    id="enquiry-email"
                    v-model="email"
                    label="Client email"
                    type="email"
                    autocomplete="email"
                    :maxlength="255"
                    :error="errors?.email"
                />
                <div class="wd-field">
                    <label for="enquiry-message">Message (optional)</label
                    ><textarea
                        id="enquiry-message"
                        v-model="message"
                        rows="5"
                        :maxlength="MESSAGE_LIMIT"
                        aria-describedby="enquiry-message-hint"
                        :aria-invalid="errors?.message ? true : undefined"
                    />
                    <p id="enquiry-message-hint" class="wd-hint">
                        What you have in mind, with dates or budget if you know them. {{ message.length }} of
                        {{ MESSAGE_LIMIT.toLocaleString() }} characters.
                    </p>
                    <p v-if="errors?.message" class="wd-field-error" role="alert">{{ errors.message }}</p>
                </div>
                <div class="kit-contact-trap" aria-hidden="true">
                    <label for="enquiry-company-site">Company website</label>
                    <input
                        id="enquiry-company-site"
                        v-model="companySite"
                        type="text"
                        name="company_site"
                        tabindex="-1"
                        autocomplete="off"
                    />
                </div>
                <label class="wd-checkbox"
                    ><input
                        v-model="consent"
                        type="checkbox"
                        required
                        :aria-invalid="errors?.consent ? true : undefined"
                        :aria-describedby="errors?.consent ? 'enquiry-consent-error' : undefined"
                    />I agree to share these details with {{ kit.title }} for this enquiry.</label
                >
                <p v-if="errors?.consent" id="enquiry-consent-error" class="wd-field-error" role="alert">
                    {{ errors.consent }}
                </p>
                <Button type="submit" class="wd-button wd-button-primary" :disabled="busy">Send enquiry</Button>
            </form>
        </div></FoundationShell
    >
</template>

<style scoped>
.kit-contact-done {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
}
.kit-contact-done .wd-link {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    min-height: 44px;
}
/* Off-screen and invisible; automated senders that fill every field in the markup still find it. */
.kit-contact-trap {
    visibility: hidden;
    position: absolute;
    left: -10000px;
    width: 1px;
    height: 1px;
    overflow: hidden;
}
</style>
