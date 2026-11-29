<script setup lang="ts">
import { computed } from 'vue';
import { Head, router } from '@inertiajs/vue3';
import TabNav from '../components/TabNav.vue';
import BrandSetupList from '../features/enablement/BrandSetupList.vue';
import ContractTemplates from '../features/enablement/ContractTemplates.vue';
import PartnerContract from '../features/enablement/PartnerContract.vue';
import PartnerProfile from '../features/enablement/PartnerProfile.vue';
import PartnerSetupChecklist from '../features/enablement/PartnerSetupChecklist.vue';
import PartnerSetupPanel from '../features/enablement/PartnerSetupPanel.vue';
import type {
    BrandFigures,
    BrandPanel,
    BrandSetup,
    PartnerContract as PartnerContractData,
    PartnerRow,
    PayoutMethod,
    SetupProfile,
    Templates,
} from '../features/enablement/types';
import BrandChrome from '../features/portals/BrandChrome.vue';
import PartnerChrome from '../features/portals/PartnerChrome.vue';

/** Partner setup (D45, Part A). The kit (Part B) shows as Soon. */
const props = defineProps<{
    experience: 'brand' | 'partner';
    workspace: { name: string };
    account: { name: string; email: string };
    canManage: boolean;
    payoutAvailable: boolean;
    tab: string;
    // Brand
    show?: 'all' | 'review' | 'progress' | 'complete' | 'not_started' | 'ended';
    partners?: PartnerRow[];
    figures?: BrandFigures;
    templates?: Templates;
    panel?: BrandPanel | null;
    // Partner
    brands?: BrandSetup[];
    profile?: (SetupProfile & { version: number }) | null;
    methods?: PayoutMethod[];
    contract?: PartnerContractData | null;
}>();

const base = computed(() => `/${props.experience}/enablement`);
const tabs = computed(() =>
    props.experience === 'brand'
        ? [
              { href: base.value, label: 'Partner setup', current: props.tab === 'setup' },
              { href: `${base.value}?tab=templates`, label: 'Contract templates', current: props.tab === 'templates' },
              { label: 'Kit', soon: true as const },
          ]
        : [
              { href: base.value, label: 'Setup', current: props.tab === 'setup' && !props.contract },
              { href: `${base.value}?tab=profile`, label: 'Profile and payout', current: props.tab === 'profile' },
              { label: 'Kit', soon: true as const },
          ],
);

// The review panel is part of the address, so closing it drops only the partner parameter.
function closePanel(): void {
    const url = new URL(window.location.href);
    url.searchParams.delete('partner');
    router.get(url.pathname + url.search, {}, { preserveScroll: true, preserveState: true });
}
</script>

<template>
    <Head :title="contract ? `Contract with ${contract.brand_name}` : 'Enablement'" />
    <component
        :is="experience === 'brand' ? BrandChrome : PartnerChrome"
        :workspace-name="workspace.name"
        :account-name="account.name"
        :account-email="account.email"
    >
        <main id="main-content" class="cp ic ps wd-portal-page flex flex-col gap-4 pt-5 pb-12">
            <PartnerContract v-if="experience === 'partner' && contract" :contract="contract" :can-manage="canManage" />
            <template v-else>
                <header class="cp-head">
                    <div>
                        <h1>Enablement</h1>
                        <p class="wd-description">
                            {{
                                experience === 'brand'
                                    ? 'Collect what you need to work with each Partner: their details, a signed contract and where to pay them. You pay outside WeavDash.'
                                    : 'Brands you work with ask for your details, a signed contract and where to pay you. You choose what each Brand sees.'
                            }}
                        </p>
                    </div>
                </header>
                <TabNav label="Enablement views" :tabs="tabs" />
                <template v-if="experience === 'brand'">
                    <ContractTemplates
                        v-if="tab === 'templates'"
                        :templates="templates!"
                        :partners="partners ?? []"
                        :can-manage="canManage"
                    />
                    <BrandSetupList v-else :partners="partners ?? []" :figures="figures!" :show="show ?? 'all'" />
                </template>
                <template v-else>
                    <PartnerProfile
                        v-if="tab === 'profile'"
                        :key="profile?.version ?? 0"
                        :profile="profile ?? null"
                        :methods="methods ?? []"
                        :brands="brands ?? []"
                        :can-manage="canManage"
                        :payout-available="payoutAvailable"
                    />
                    <PartnerSetupChecklist
                        v-else
                        :brands="brands ?? []"
                        :methods="methods ?? []"
                        :profile="profile ?? null"
                        :can-manage="canManage"
                    />
                </template>
            </template>
        </main>
        <PartnerSetupPanel
            v-if="experience === 'brand' && panel"
            :key="panel.partnership_id"
            :panel="panel"
            :can-manage="canManage"
            :payout-available="payoutAvailable"
            @close="closePanel"
        />
    </component>
</template>
