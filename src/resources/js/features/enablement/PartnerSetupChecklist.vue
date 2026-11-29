<script setup lang="ts">
import { computed, ref } from 'vue';
import { Link, useForm } from '@inertiajs/vue3';
import { Check, TriangleAlert } from '@lucide/vue';
import ContentSection from '../../components/ContentSection.vue';
import EmptyState from '../../components/EmptyState.vue';
import StatusBadge from '../../components/StatusBadge.vue';
import { Button } from '../../components/ui/button';
import { dateOnly } from '../admin/format';
import FormDialog from '../admin/FormDialog.vue';
import { payoutSummary } from './format';
import type { BrandSetup, PayoutMethod, SetupProfile } from './types';

/** One card per connected Brand: share details, sign the contract, share a payout method. */
const props = defineProps<{
    brands: BrandSetup[];
    methods: PayoutMethod[];
    profile: SetupProfile | null;
    canManage: boolean;
}>();

const steps = (b: BrandSetup) => [!!b.profile_shared_at, b.contract === 'accepted', !!b.payout];
const done = (b: BrandSetup) => steps(b).filter(Boolean).length;
const state = (b: BrandSetup): { label: string; tone: 'success' | 'danger' | 'neutral' | 'warning' } =>
    done(b) === 3
        ? { label: 'Complete', tone: 'success' }
        : b.contract === 'changes_requested'
          ? { label: 'Action needed', tone: 'danger' }
          : b.contract === 'submitted'
            ? { label: 'Waiting for the Brand', tone: 'warning' }
            : done(b) === 0
              ? { label: 'Not started', tone: 'neutral' }
              : { label: 'In progress', tone: 'neutral' };
// Cards that need the Partner come first, then those waiting on the Brand, then complete ones.
const ordered = computed(() =>
    [...props.brands].sort((a, b) => rank(a) - rank(b) || a.brand_name.localeCompare(b.brand_name)),
);
const rank = (b: BrandSetup) =>
    b.contract === 'changes_requested' ? 0 : done(b) === 3 ? 3 : b.contract === 'submitted' ? 2 : 1;

const dialog = ref<InstanceType<typeof FormDialog>>();
const sharing = ref<BrandSetup | null>(null);
const share = useForm({ profile: true, method: '' as string });
// Server errors can carry keys that are not form fields.
const shareErrors = computed(() => share.errors as Record<string, string>);
function openShare(brand: BrandSetup, event: Event): void {
    sharing.value = brand;
    share.clearErrors();
    share.profile = !!props.profile && (!!brand.profile_shared_at || !brand.payout);
    share.method = brand.payout?.method_id ?? props.methods.find((m) => m.preferred)?.id ?? props.methods[0]?.id ?? '';
    dialog.value?.open(event.currentTarget as HTMLElement);
}
function submitShare(): void {
    if (!sharing.value || share.processing) return;
    share
        .transform((data) => ({ profile: data.profile, method: data.method || null }))
        .put(`/partner/enablement/shares/${sharing.value.partnership_id}`, {
            preserveScroll: true,
            onSuccess: () => dialog.value?.close(),
        });
}
</script>

<template>
    <ContentSection v-if="!brands.length" title="Brands" heading-id="setup-brands-heading">
        <EmptyState
            title="No connected Brands yet"
            description="When you connect with a Brand, it can ask for your details, a signed contract and where to pay you."
        />
    </ContentSection>
    <div v-else class="ps-brand-cards">
        <article
            v-for="brand in ordered"
            :key="brand.partnership_id"
            class="wd-card ps-brand-card"
            :aria-labelledby="`setup-brand-${brand.partnership_id}`"
        >
            <header class="ps-brand-head">
                <div>
                    <p class="ic-offer-from">Brand</p>
                    <h2 :id="`setup-brand-${brand.partnership_id}`" class="ic-card-title">{{ brand.brand_name }}</h2>
                </div>
                <StatusBadge :label="state(brand).label" :tone="state(brand).tone" />
            </header>
            <div class="ps-progress-text">
                <strong>{{ done(brand) }} of 3 done</strong>
                <span v-if="brand.connected_at" class="wd-hint">Connected {{ dateOnly(brand.connected_at) }}</span>
            </div>
            <div
                class="ic-ready-bar"
                role="progressbar"
                :aria-label="`Setup for ${brand.brand_name}`"
                aria-valuemin="0"
                aria-valuemax="3"
                :aria-valuenow="done(brand)"
            >
                <span :style="{ width: `${(done(brand) / 3) * 100}%` }"></span>
            </div>
            <ol class="ps-steps">
                <li class="ps-step">
                    <span class="ps-dot" :class="{ 'is-done': brand.profile_shared_at }" aria-hidden="true"
                        ><Check v-if="brand.profile_shared_at" :size="14" /><template v-else>1</template></span
                    >
                    <span class="ps-step-body">
                        <strong>{{ brand.profile_shared_at ? 'Details shared' : 'Share your details' }}</strong>
                        <span class="wd-hint">{{
                            brand.profile_shared_at
                                ? `Shared ${dateOnly(brand.profile_shared_at)}`
                                : 'Contact and address from your profile'
                        }}</span>
                    </span>
                    <Button
                        v-if="canManage"
                        type="button"
                        class="wd-button wd-button-secondary"
                        @click="openShare(brand, $event)"
                        >{{ brand.profile_shared_at ? 'Change…' : 'Share…' }}</Button
                    >
                </li>
                <li class="ps-step">
                    <span
                        class="ps-dot"
                        :class="{
                            'is-done': brand.contract === 'accepted',
                            'is-alert': brand.contract === 'changes_requested',
                        }"
                        aria-hidden="true"
                    >
                        <Check v-if="brand.contract === 'accepted'" :size="14" /><TriangleAlert
                            v-else-if="brand.contract === 'changes_requested'"
                            :size="14"
                        /><template v-else>2</template>
                    </span>
                    <span class="ps-step-body">
                        <strong>{{
                            {
                                awaiting: 'Sign the contract',
                                submitted: 'Contract submitted · waiting for review',
                                changes_requested: 'Contract · new copy requested',
                                accepted: 'Contract accepted',
                            }[brand.contract]
                        }}</strong>
                        <span class="wd-hint">{{
                            brand.contract === 'changes_requested'
                                ? `“${brand.submission?.reason}”`
                                : brand.contract === 'accepted' && brand.submission?.decided_at
                                  ? `Accepted ${dateOnly(brand.submission.decided_at)}`
                                  : brand.template
                                    ? 'Download, sign, then upload the signed PDF'
                                    : `${brand.brand_name} has not provided a contract yet`
                        }}</span>
                    </span>
                    <Link
                        v-if="brand.template || brand.submission"
                        :href="`/partner/enablement/brands/${brand.partnership_id}`"
                        class="wd-button"
                        :class="brand.contract === 'changes_requested' ? 'wd-button-primary' : 'wd-button-secondary'"
                        >{{ brand.contract === 'changes_requested' ? 'Upload signed copy' : 'Open' }}</Link
                    >
                </li>
                <li class="ps-step">
                    <span class="ps-dot" :class="{ 'is-done': brand.payout }" aria-hidden="true"
                        ><Check v-if="brand.payout" :size="14" /><template v-else>3</template></span
                    >
                    <span class="ps-step-body">
                        <strong>{{ brand.payout ? 'Payout method shared' : 'Share a payout method' }}</strong>
                        <span class="wd-hint" :class="{ 'ps-masked': brand.payout }">{{
                            brand.payout ? payoutSummary(brand.payout) : `${brand.brand_name} sees it masked`
                        }}</span>
                    </span>
                    <Button
                        v-if="canManage"
                        type="button"
                        class="wd-button wd-button-secondary"
                        @click="openShare(brand, $event)"
                        >{{ brand.payout ? 'Change…' : 'Choose…' }}</Button
                    >
                </li>
            </ol>
        </article>
    </div>

    <FormDialog
        v-if="canManage"
        id="share-setup"
        ref="dialog"
        :title="sharing ? `Share with ${sharing.brand_name}?` : 'Share'"
        :description="sharing ? `Choose what ${sharing.brand_name} can see.` : undefined"
        submit-label="Save sharing"
        :processing="share.processing"
        :errors="share.errors"
        @submit="submitShare"
    >
        <fieldset class="ps-choices">
            <legend class="ic-legend">Your details</legend>
            <label class="ic-check">
                <input v-model="share.profile" type="checkbox" :disabled="!profile" />
                <span class="ic-check-body"
                    ><span class="ic-check-name">Share your details</span
                    ><span class="wd-hint">{{
                        profile
                            ? 'Name, contact person, phone, email and mailing address'
                            : 'Save your details on the Profile and payout tab first'
                    }}</span></span
                >
            </label>
        </fieldset>
        <fieldset class="ps-choices">
            <legend class="ic-legend">Payout method</legend>
            <label v-for="method in methods" :key="method.id" class="ic-check">
                <input v-model="share.method" type="radio" name="share-method" :value="method.id" />
                <span class="ic-check-body"
                    ><span class="ic-check-top"
                        ><span class="ic-check-name ps-masked">{{ payoutSummary(method) }}</span
                        ><StatusBadge v-if="method.preferred" label="Preferred" tone="neutral" /></span
                ></span>
            </label>
            <label class="ic-check">
                <input v-model="share.method" type="radio" name="share-method" value="" />
                <span class="ic-check-body"><span class="ic-check-name">Don’t share a payout method</span></span>
            </label>
            <p v-if="!methods.length" class="wd-hint">Add a payout method on the Profile and payout tab first.</p>
        </fieldset>
        <p class="wd-hint">
            {{ sharing?.brand_name }} sees the payout method masked; its owners and admins can reveal it, and each
            reveal is logged. You can change this at any time.
        </p>
        <p v-if="shareErrors.profile" class="wd-field-error" role="alert">
            {{ shareErrors.profile }}
        </p>
    </FormDialog>
</template>
