<script setup lang="ts">
import { computed, ref } from 'vue';
import { useForm } from '@inertiajs/vue3';
import { Landmark, Lock, Pencil, Plus, Smartphone, Trash2, UserRoundX, UsersRound, Wallet } from '@lucide/vue';
import ContentSection from '../../components/ContentSection.vue';
import EmptyState from '../../components/EmptyState.vue';
import FormField from '../../components/FormField.vue';
import StatusBadge from '../../components/StatusBadge.vue';
import { Button } from '../../components/ui/button';
import FormDialog from '../admin/FormDialog.vue';
import { formatDate } from '../entitlements/usage';
import { payoutKinds, payoutSummary } from './format';
import type { BrandSetup, PayoutKind, PayoutMethod, SetupProfile } from './types';

/** The Partner's details and payout methods, entered once and shared per Brand. */
const props = defineProps<{
    profile: (SetupProfile & { version: number }) | null;
    methods: PayoutMethod[];
    brands: BrandSetup[];
    canManage: boolean;
    payoutAvailable: boolean;
}>();

const sharedWith = computed(() => props.brands.filter((b) => b.profile_shared_at).map((b) => b.brand_name));
const methodBrands = (id: string) => props.brands.filter((b) => b.payout?.method_id === id).map((b) => b.brand_name);
const kindIcons = { bank: Landmark, gcash: Smartphone, maya: Smartphone, paypal: Wallet };
const methodTitle = (item: PayoutMethod) => (item.kind === 'bank' ? item.bank_name : payoutKinds[item.kind]);
const methodName = (item: PayoutMethod) =>
    `${item.kind === 'bank' ? item.bank_name : payoutKinds[item.kind]} · ${item.holder_name}`;

const details = useForm({
    version: props.profile?.version ?? 0,
    business_name: props.profile?.business_name ?? '',
    contact_name: props.profile?.contact_name ?? '',
    phone: props.profile?.phone ?? '',
    email: props.profile?.email ?? '',
    street: props.profile?.street ?? '',
    city: props.profile?.city ?? '',
    region: props.profile?.region ?? '',
    postal_code: props.profile?.postal_code ?? '',
    country: props.profile?.country ?? '',
});
function saveDetails(): void {
    if (details.processing) return;
    details.put('/partner/enablement/profile', {
        preserveScroll: true,
        onSuccess: () =>
            details.defaults({ ...details.data(), version: props.profile?.version ?? details.version + 1 }),
    });
}

// Add or change a method. The secret field is empty when editing: leave it empty to keep the stored value.
const dialog = ref<InstanceType<typeof FormDialog>>();
const editing = ref<PayoutMethod | null>(null);
const method = useForm({
    version: 0,
    kind: 'bank' as PayoutKind,
    bank_name: '',
    branch: '',
    holder_name: '',
    value: '',
    preferred: false,
    password: '',
});
// Server errors can carry keys that are not form fields.
const methodErrors = computed(() => method.errors as Record<string, string>);
function openMethod(target: PayoutMethod | null, event: Event): void {
    editing.value = target;
    method.clearErrors();
    method.version = target?.version ?? 0;
    method.kind = target?.kind ?? 'bank';
    method.bank_name = target?.bank_name ?? '';
    method.branch = target?.branch ?? '';
    method.holder_name = target?.holder_name ?? '';
    method.value = '';
    method.preferred = target ? target.preferred : !props.methods.length;
    method.password = '';
    dialog.value?.open(event.currentTarget as HTMLElement);
}
const valueLabel = computed(() =>
    method.kind === 'bank' ? 'Account number' : method.kind === 'paypal' ? 'PayPal email' : 'Mobile number',
);
function submitMethod(): void {
    if (method.processing) return;
    const options = {
        preserveScroll: true,
        onSuccess: () => dialog.value?.close(),
        onFinish: () => (method.password = ''),
    };
    if (editing.value) method.patch(`/partner/enablement/payout-methods/${editing.value.id}`, options);
    else method.post('/partner/enablement/payout-methods', options);
}

// Removing asks for the password in its own confirmation dialog, which names the method and the Brands affected.
const removeDialog = ref<InstanceType<typeof FormDialog>>();
const removing = ref<PayoutMethod | null>(null);
const removal = useForm({ version: 0, password: '' });
function openRemove(target: PayoutMethod, event: Event): void {
    removing.value = target;
    removal.clearErrors();
    removal.version = target.version;
    removal.password = '';
    removeDialog.value?.open(event.currentTarget as HTMLElement);
}
function submitRemove(): void {
    if (!removing.value || removal.processing) return;
    removal.delete(`/partner/enablement/payout-methods/${removing.value.id}`, {
        preserveScroll: true,
        onSuccess: () => removeDialog.value?.close(),
        onFinish: () => (removal.password = ''),
    });
}
</script>

<template>
    <div class="ps-profile">
        <div class="ps-profile-grid">
            <ContentSection title="Your details" heading-id="setup-details-heading">
                <template #header>
                    <header class="cp-section-head">
                        <div>
                            <h2 id="setup-details-heading">Your details</h2>
                            <p class="cp-owner">
                                Entered once. Brands you share with see changes, marked with an Updated date.
                            </p>
                        </div>
                        <div class="ps-details-meta">
                            <span v-if="sharedWith.length" class="ps-shared-chip"
                                ><UsersRound :size="14" aria-hidden="true" />Shared with
                                {{ sharedWith.join(', ') }}</span
                            >
                            <span v-if="profile?.updated_at" class="wd-hint"
                                >Last updated {{ formatDate(profile.updated_at) }}</span
                            >
                        </div>
                    </header>
                </template>
                <form class="ps-form" novalidate @submit.prevent="saveDetails">
                    <fieldset class="ps-fieldset" aria-describedby="setup-contact-desc">
                        <legend class="ps-legend">Contact</legend>
                        <p id="setup-contact-desc" class="ps-fieldset-desc">
                            Who Brands reach about campaigns and payments.
                        </p>
                        <div class="ps-grid">
                            <FormField
                                id="setup-business"
                                v-model="details.business_name"
                                label="Legal or business name"
                                :maxlength="160"
                                :error="details.errors.business_name"
                            />
                            <FormField
                                id="setup-contact"
                                v-model="details.contact_name"
                                label="Contact person"
                                :required="false"
                                :maxlength="120"
                                :error="details.errors.contact_name"
                            />
                            <FormField
                                id="setup-phone"
                                v-model="details.phone"
                                label="Phone"
                                :required="false"
                                autocomplete="tel"
                                :maxlength="40"
                                :error="details.errors.phone"
                            />
                            <FormField
                                id="setup-email"
                                v-model="details.email"
                                type="email"
                                label="Email"
                                :required="false"
                                autocomplete="email"
                                :maxlength="254"
                                :error="details.errors.email"
                            />
                        </div>
                    </fieldset>
                    <fieldset class="ps-fieldset" aria-describedby="setup-address-desc">
                        <legend class="ps-legend">Address</legend>
                        <p id="setup-address-desc" class="ps-fieldset-desc">Where Brands send invoices and products.</p>
                        <div class="ps-grid ps-address">
                            <FormField
                                id="setup-street"
                                class="ps-span"
                                v-model="details.street"
                                label="Street address"
                                :required="false"
                                autocomplete="street-address"
                                :maxlength="200"
                                :error="details.errors.street"
                            />
                            <FormField
                                id="setup-city"
                                v-model="details.city"
                                label="City"
                                :required="false"
                                :maxlength="120"
                                :error="details.errors.city"
                            />
                            <FormField
                                id="setup-region"
                                v-model="details.region"
                                label="Province or state"
                                :required="false"
                                :maxlength="120"
                                :error="details.errors.region"
                            />
                            <FormField
                                id="setup-postal"
                                v-model="details.postal_code"
                                label="Postal code"
                                :required="false"
                                autocomplete="postal-code"
                                :maxlength="20"
                                :error="details.errors.postal_code"
                            />
                            <FormField
                                id="setup-country"
                                v-model="details.country"
                                label="Country"
                                :required="false"
                                autocomplete="country-name"
                                :maxlength="80"
                                :error="details.errors.country"
                            />
                        </div>
                    </fieldset>
                    <p v-if="details.errors.version" class="wd-field-error" role="alert">
                        {{ details.errors.version }}
                    </p>
                    <div v-if="canManage" class="ps-form-foot">
                        <p v-if="sharedWith.length" class="wd-hint">
                            {{ sharedWith.join(', ') }} will see saved changes with an Updated date.
                        </p>
                        <Button type="submit" class="wd-button wd-button-primary" :disabled="details.processing"
                            >Save details</Button
                        >
                    </div>
                </form>
            </ContentSection>

            <ContentSection title="Payout methods" heading-id="setup-payout-heading">
                <template #header>
                    <header class="cp-section-head">
                        <div>
                            <h2 id="setup-payout-heading">Payout methods</h2>
                            <p class="cp-owner">Where Brands pay your rewards. WeavDash never moves money.</p>
                        </div>
                    </header>
                </template>
                <p v-if="!payoutAvailable" class="wd-warning" role="status">
                    Payout methods are unavailable in this environment until it is configured.
                </p>
                <ul v-if="methods.length" class="ps-methods">
                    <li
                        v-for="item in methods"
                        :key="item.id"
                        class="ps-method"
                        :class="{ 'is-preferred': item.preferred }"
                    >
                        <div class="ps-method-main">
                            <span class="ps-method-icon" aria-hidden="true"
                                ><component :is="kindIcons[item.kind]" :size="20"
                            /></span>
                            <span class="ps-method-body">
                                <span class="ps-method-title">
                                    <strong class="ps-method-name">{{ methodTitle(item) }}</strong>
                                    <StatusBadge v-if="item.preferred" label="Preferred" tone="success" />
                                </span>
                                <span class="ps-method-detail"
                                    >{{ item.holder_name }} · <span class="ps-masked">{{ item.masked }}</span></span
                                >
                            </span>
                            <span v-if="canManage && payoutAvailable" class="ps-method-actions">
                                <button
                                    type="button"
                                    class="ps-icon-button"
                                    :aria-label="`Edit payout method ${methodName(item)}`"
                                    title="Edit"
                                    @click="openMethod(item, $event)"
                                >
                                    <Pencil :size="18" aria-hidden="true" />
                                </button>
                                <button
                                    type="button"
                                    class="ps-icon-button is-danger"
                                    :aria-label="`Remove payout method ${methodName(item)}…`"
                                    title="Remove…"
                                    @click="openRemove(item, $event)"
                                >
                                    <Trash2 :size="18" aria-hidden="true" />
                                </button>
                            </span>
                        </div>
                        <p class="ps-method-foot">
                            <component
                                :is="methodBrands(item.id).length ? UsersRound : UserRoundX"
                                :size="14"
                                aria-hidden="true"
                            />{{
                                methodBrands(item.id).length
                                    ? `Shared with ${methodBrands(item.id).join(', ')}`
                                    : 'Not shared with any Brand'
                            }}
                        </p>
                    </li>
                </ul>
                <EmptyState
                    v-else
                    title="No payout methods yet"
                    description="Add a bank account, GCash, Maya or PayPal, then choose which Brands see it."
                />
                <button
                    v-if="canManage && payoutAvailable"
                    type="button"
                    class="ps-add-method"
                    @click="openMethod(null, $event)"
                >
                    <Plus :size="16" aria-hidden="true" />Add payout method
                </button>
                <div class="ps-secure">
                    <span class="ps-secure-icon" aria-hidden="true"><Lock :size="16" /></span>
                    <div>
                        <p class="ps-secure-title">How your payout details are protected</p>
                        <ul>
                            <li>Stored encrypted and shown masked to Brands you share with.</li>
                            <li>Only their owners and admins can reveal a number, and each reveal is logged.</li>
                            <li>Changes need your password, and the Brand confirms with you before paying.</li>
                        </ul>
                    </div>
                </div>
            </ContentSection>
        </div>
    </div>

    <FormDialog
        v-if="canManage"
        id="payout-method"
        ref="dialog"
        :title="editing ? 'Edit payout method' : 'Add payout method'"
        description="Where Brands pay your rewards outside WeavDash."
        :submit-label="editing ? 'Save method' : 'Add method'"
        :processing="method.processing"
        :errors="method.errors"
        @submit="submitMethod"
    >
        <fieldset class="ic-segmented ps-kinds">
            <legend class="ic-legend">Method</legend>
            <label v-for="(label, kind) in payoutKinds" :key="kind">
                <input v-model="method.kind" type="radio" name="payout-kind" :value="kind" />
                <span
                    ><span class="ic-choice-title">{{ label }}</span></span
                >
            </label>
        </fieldset>
        <template v-if="method.kind === 'bank'">
            <FormField
                id="payout-bank"
                v-model="method.bank_name"
                label="Bank name"
                :maxlength="120"
                :error="method.errors.bank_name"
            />
            <FormField
                id="payout-branch"
                v-model="method.branch"
                label="Branch (optional)"
                :required="false"
                :maxlength="120"
                :error="method.errors.branch"
            />
        </template>
        <FormField
            id="payout-holder"
            v-model="method.holder_name"
            :label="method.kind === 'gcash' || method.kind === 'maya' ? 'Registered name' : 'Account name'"
            :maxlength="160"
            :error="method.errors.holder_name"
        />
        <FormField
            id="payout-value"
            v-model="method.value"
            :type="method.kind === 'paypal' ? 'email' : 'text'"
            :inputmode="method.kind === 'paypal' ? 'text' : 'numeric'"
            :label="valueLabel"
            autocomplete="off"
            :required="!editing"
            :hint="editing ? `Currently ${editing.masked}. Leave empty to keep it.` : undefined"
            :error="method.errors.value"
        />
        <label class="ic-check">
            <input v-model="method.preferred" type="checkbox" />
            <span class="ic-check-body"><span class="ic-check-name">Make this my preferred method</span></span>
        </label>
        <FormField
            id="payout-password"
            v-model="method.password"
            type="password"
            label="Confirm your password"
            autocomplete="current-password"
            hint="Needed to add or change where you are paid."
            :error="method.errors.password"
        />
        <p v-if="methodErrors.kind" class="wd-field-error" role="alert">
            {{ methodErrors.kind }}
        </p>
    </FormDialog>

    <FormDialog
        v-if="canManage"
        id="remove-method"
        ref="removeDialog"
        title="Remove payout method?"
        :description="removing ? payoutSummary(removing) : undefined"
        submit-label="Remove method"
        tone="danger"
        :processing="removal.processing"
        :errors="removal.errors"
        @submit="submitRemove"
    >
        <p>
            {{
                removing && methodBrands(removing.id).length
                    ? `${methodBrands(removing.id).join(', ')} will no longer see a payout method for you.`
                    : 'No Brand sees this method.'
            }}
            This cannot be undone.
        </p>
        <FormField
            id="remove-password"
            v-model="removal.password"
            type="password"
            label="Confirm your password"
            autocomplete="current-password"
            :error="removal.errors.password"
        />
    </FormDialog>
</template>
