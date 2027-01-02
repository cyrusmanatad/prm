<script setup lang="ts">
import '../../css/entitlements.css';
import { computed } from 'vue';
import { Head } from '@inertiajs/vue3';
import { Ban, BadgeCheck, LockOpen, Plus, ReceiptText, ShieldCheck } from '@lucide/vue';
import { usePortalContext } from '../composables/usePortalContext';
import { useWorkspaceExperience } from '../composables/useWorkspaceExperience';
import FinanceLayout from '../components/FinanceLayout.vue';
import ContentSection from '../components/ContentSection.vue';
import EmptyState from '../components/EmptyState.vue';
import StatusBadge from '../components/StatusBadge.vue';
import UsageMeter from '../features/entitlements/UsageMeter.vue';
import {
    entitlementState,
    formatDate,
    subscriptionPausedMessage,
    termProgress,
    usageGroups,
    usageSummary,
    type UsageRow,
} from '../features/entitlements/usage';

const props = defineProps<{
    account: { name: string; email: string };
    entitlements: {
        state: string;
        plan: null | { name: string; version: number; assignment_version: number; starts_at: string; ends_at: string };
        usage: UsageRow[];
    };
}>();
const { professional } = useWorkspaceExperience();
// Brand workspaces share this page; only the Partner portal calls it Plan.
const { experience } = usePortalContext();
const title = computed(() => {
    if (professional.value) return 'Workspace subscription';
    return experience.value === 'brand' ? 'Pilot entitlements' : 'Plan';
});
const state = computed(() => entitlementState(props.entitlements.state));
const term = computed(() =>
    props.entitlements.plan ? termProgress(props.entitlements.plan.starts_at, props.entitlements.plan.ends_at) : null,
);
const pausedMessage = computed(() => (professional.value ? subscriptionPausedMessage(props.entitlements.state) : ''));
const groups = computed(() => usageGroups(props.entitlements.usage));
const summary = computed(() => usageSummary(props.entitlements.usage));
const rules = computed(() =>
    professional.value
        ? [
              {
                  icon: Plus,
                  text: 'An active subscription permits business changes within the assigned record quotas.',
              },
              { icon: LockOpen, text: 'While inactive, saved work remains readable and exportable.' },
          ]
        : [
              { icon: Plus, text: 'Limits apply only to new records.' },
              { icon: LockOpen, text: 'Existing data stays readable and editable after expiry or downgrade.' },
              { icon: Ban, text: 'Resources the plan does not list have a create limit of zero.' },
              { icon: ReceiptText, text: 'Voided drafts and payments still count toward limits.' },
          ],
);
</script>
<template>
    <Head :title="title" />
    <FinanceLayout :account-name="account.name" :account-email="account.email" :title="title">
        <template #description>
            {{
                professional
                    ? 'Your subscription status and how many records your workspace can create.'
                    : 'What your pilot plan allows and how much of it you have used.'
            }}
        </template>

        <ContentSection
            v-if="!entitlements.plan"
            :title="professional ? 'Subscription' : 'Pilot plan'"
            heading-id="plan-heading"
        >
            <template #header>
                <header class="wd-plan-head">
                    <span class="wd-plan-icon" aria-hidden="true"><BadgeCheck :size="20" /></span>
                    <h2 id="plan-heading">{{ professional ? 'Subscription' : 'Pilot plan' }}</h2>
                    <StatusBadge :label="state.label" :tone="state.tone" />
                </header>
            </template>
            <EmptyState
                :title="professional ? 'Activation is pending' : 'No limits configured'"
                :description="
                    professional
                        ? 'Contact your administrator. Saved work remains readable and exportable.'
                        : 'Development use has no configured commercial limits. Pricing, the active-brand definition, and commercial quotas remain undecided.'
                "
            />
        </ContentSection>

        <template v-else>
            <ContentSection :title="entitlements.plan.name" heading-id="plan-heading">
                <template #header>
                    <div class="wd-plan-summary">
                        <div>
                            <header class="wd-plan-head">
                                <span class="wd-plan-icon" aria-hidden="true"><BadgeCheck :size="20" /></span>
                                <div>
                                    <h2 id="plan-heading">{{ entitlements.plan.name }}</h2>
                                    <p class="wd-hint">
                                        Plan version {{ entitlements.plan.version }} · Assignment
                                        {{ entitlements.plan.assignment_version }}
                                    </p>
                                </div>
                                <StatusBadge :label="state.label" :tone="state.tone" />
                            </header>
                            <div class="wd-plan-term">
                                <p class="wd-plan-dates">
                                    <span
                                        ><span class="wd-sr-only">Starts </span
                                        >{{ formatDate(entitlements.plan.starts_at) }}</span
                                    >
                                    <span
                                        ><span class="wd-sr-only">, ends </span
                                        >{{ formatDate(entitlements.plan.ends_at) }}</span
                                    >
                                </p>
                                <div v-if="term" class="wd-usage-meter-track" aria-hidden="true">
                                    <span :style="{ width: `${term.percent}%` }" />
                                </div>
                                <p v-if="term" class="wd-hint">{{ term.summary }}</p>
                            </div>
                            <p
                                v-if="pausedMessage"
                                class="wd-plan-paused"
                                :class="{ 'is-danger': entitlements.state === 'expired' }"
                            >
                                {{ pausedMessage }}
                            </p>
                        </div>
                        <dl class="wd-plan-counts" aria-label="Usage summary">
                            <div>
                                <dt>Within limit</dt>
                                <dd>{{ summary.within }}</dd>
                            </div>
                            <div class="is-near">
                                <dt>Near limit</dt>
                                <dd>{{ summary.near }}</dd>
                            </div>
                            <div class="is-full">
                                <dt>At limit</dt>
                                <dd>{{ summary.full }}</dd>
                            </div>
                        </dl>
                    </div>
                </template>
            </ContentSection>

            <ContentSection title="Record usage" description="Counts include every record created in this workspace.">
                <div v-for="group in groups" :key="group.label" class="wd-usage-group">
                    <h3>{{ group.label }}</h3>
                    <ul class="wd-usage-grid">
                        <UsageMeter
                            v-for="row in group.rows"
                            :key="row.resource"
                            :row="row"
                            :label="row.label"
                            :paused="!!pausedMessage"
                        />
                    </ul>
                </div>
            </ContentSection>
        </template>

        <ContentSection title="How limits work">
            <ul class="wd-limit-rules">
                <li v-for="rule in rules" :key="rule.text">
                    <component :is="rule.icon" :size="18" aria-hidden="true" />
                    <span>{{ rule.text }}</span>
                </li>
            </ul>
        </ContentSection>

        <p class="wd-hint wd-entitlements-footnote">
            <ShieldCheck :size="14" aria-hidden="true" />
            <span
                >{{
                    professional
                        ? 'An administrator activates your workspace subscription.'
                        : 'Pilot administration is local and audited.'
                }}
                There is no checkout, subscription charging, or automatic upgrade.</span
            >
        </p>
    </FinanceLayout>
</template>
