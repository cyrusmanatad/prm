<script setup lang="ts">
import { useWorkspaceExperience } from '../../composables/useWorkspaceExperience';
const { professional, path, clientLabel } = useWorkspaceExperience();
import { computed, ref } from 'vue';
import { useGreeting } from '../../composables/useGreeting';
import { Link, router } from '@inertiajs/vue3';
import LeadManager from '../pipeline/LeadManager.vue';
import PipelineBoard from '../pipeline/PipelineBoard.vue';
import PartnerChrome from './PartnerChrome.vue';
import StatusBadge from '../../components/StatusBadge.vue';
import RowActionMenu, { type RowAction } from '../../components/RowActionMenu.vue';
import { formatMoney } from '../finance/amounts';
import { money } from '../pipeline/money';
import type { PortalData } from './types';
const props = defineProps<{ data: PortalData; fixture?: boolean }>();
// Synthetic reference content cannot be enabled in a production build.
const fixture = import.meta.env.DEV && props.fixture === true;
const emit = defineEmits<{ invite: []; remove: [id: string, trigger: HTMLElement] }>();
const leadManager = ref<InstanceType<typeof LeadManager> | null>(null);
// The greeting and date moved to Home (D47); only the dev reference fixture keeps its original composition.
const { greeting } = useGreeting();
function open(path: string): void {
    if (!fixture) router.get(path);
}
// Incentive awards (D44): delivered cash per currency; non-cash rewards are counted, never summed.
const rewardsCard = computed(() => {
    const rewards = props.data.pipeline?.rewards ?? { earned: [], nonCash: 0, awaiting: 0 };
    const nonCash = `${rewards.nonCash} non-cash ${rewards.nonCash === 1 ? 'reward' : 'rewards'}`;
    const hint = [
        rewards.earned.length && rewards.nonCash ? `+ ${nonCash}` : '',
        rewards.awaiting ? `${rewards.awaiting} approved, awaiting delivery` : '',
    ].filter(Boolean);
    return {
        label: 'Rewards earned',
        value: rewards.earned.length
            ? rewards.earned.map((total) => formatMoney(total.minor, total.currency)).join(' · ')
            : rewards.nonCash
              ? nonCash
              : 'None yet',
        hint: hint.length ? hint.join(' · ') : 'Incentive rewards your Brands have delivered',
        href: path('/partner/incentives'),
    };
});
// Each Brand's actions sit in its own menu; ending a partnership is the destructive item (UXR-07).
function relationshipActions(id: string): RowAction[] {
    return [
        { label: 'Manage sharing', href: path('/partner/brand-sharing') },
        ...(props.data.canManage
            ? [
                  {
                      label: 'End partnership…',
                      danger: true,
                      select: (trigger: HTMLElement) => emit('remove', id, trigger),
                  },
              ]
            : []),
    ];
}
const summary = computed<{ label: string; value: string; hint: string; href?: string }[]>(() => [
    {
        label: 'Open pipeline',
        value:
            props.data.pipeline?.totals.map((t) => money(t.amount_minor, t.currency)).join(' · ') ||
            'No non-lost value',
        hint: 'Matching non-lost estimates, separated by currency',
    },
    ...(professional.value ? [] : [rewardsCard.value]),
]);
</script>
<template>
    <PartnerChrome
        :account-name="data.account.name"
        :account-email="fixture ? 'bea@example.test' : data.account.email"
        :fixture="fixture"
    >
        <main id="main-content" class="pro-leads wd-portal-page flex flex-col gap-6 pt-7 pb-12">
            <div class="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p v-if="fixture" class="mb-1 text-[14px] text-muted max-[599px]:hidden">Saturday, 17 October</p>
                    <h1 class="font-display text-[34px] leading-[1.1] font-bold max-[599px]:text-[28px]">
                        {{ professional ? 'Client leads' : fixture ? `${greeting}, Bea` : 'Leads' }}
                    </h1>
                    <p class="mt-2 text-[15px] text-ink-soft max-[599px]:hidden">
                        <template v-if="fixture"
                            >You have <strong>4 actions</strong> today. Autopilot handled <strong>14 tasks</strong> for
                            you this week.</template
                        ><template v-else>{{
                            professional
                                ? 'Your private client leads, in one place.'
                                : 'Your private leads and explicit brand partnerships, in one place.'
                        }}</template>
                    </p>
                </div>
                <div class="flex flex-wrap gap-2.5">
                    <a
                        v-if="professional"
                        :href="path('/partner/media-kit')"
                        class="min-h-11 rounded-[10px] border border-line-strong bg-white px-4 py-[11px] text-[14px] font-semibold text-ink"
                    >
                        Share my lead link
                    </a>
                    <button
                        v-else
                        type="button"
                        @click="open(path('/partner/media-kit'))"
                        class="min-h-11 rounded-[10px] border border-line-strong bg-white px-4 py-[11px] text-[14px] font-semibold text-ink"
                    >
                        Share my lead link
                    </button>
                    <button
                        type="button"
                        v-if="fixture || data.pipeline?.canWrite"
                        @click="!fixture && leadManager?.openCreate()"
                        class="min-h-11 rounded-[10px] bg-brand px-4 py-[11px] text-[14px] font-semibold text-white"
                    >
                        + Add lead
                    </button>
                </div>
            </div>

            <!-- Phones (UXR-12): one summary line instead of tall tiles, so the first lead is on the first screen. -->
            <p v-if="!professional && !fixture" class="text-[14px] text-ink-soft min-[600px]:hidden">
                <strong>{{ summary[0]!.label }}:</strong> {{ summary[0]!.value }}
                <template v-if="rewardsCard.value !== 'None yet'"
                    >·
                    <Link :href="rewardsCard.href" class="font-semibold underline"
                        >{{ rewardsCard.label }}: {{ rewardsCard.value }}</Link
                    ></template
                >
            </p>
            <section
                v-if="!professional"
                aria-label="Summary"
                class="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4 max-[599px]:hidden"
            >
                <template v-if="fixture">
                    <div class="rounded-[14px] border border-line bg-white px-5 py-[18px]">
                        <div class="text-[13px] font-semibold text-muted">Open pipeline</div>
                        <div class="mt-1.5 font-display text-[28px] font-bold">₱186,500</div>
                        <div class="mt-1 text-[13px] font-semibold text-forest">12 brands in play</div>
                    </div>
                    <div class="rounded-[14px] border border-line bg-white px-5 py-[18px]">
                        <div class="text-[13px] font-semibold text-muted">Expected this month</div>
                        <div class="mt-1.5 font-display text-[28px] font-bold">₱72,000</div>
                        <div class="mt-1 text-[13px] font-semibold text-forest">Weighted by win chance</div>
                    </div>
                    <div class="rounded-[14px] border border-line bg-white px-5 py-[18px]">
                        <div class="text-[13px] font-semibold text-muted">Commissions earned</div>
                        <div class="mt-1.5 font-display text-[28px] font-bold">₱18,240</div>
                        <div class="mt-1 text-[13px] font-semibold text-forest">+₱4,200 this week</div>
                    </div>
                    <div class="rounded-[14px] border border-line bg-white px-5 py-[18px]">
                        <div class="text-[13px] font-semibold text-muted">Reply rate</div>
                        <div class="mt-1.5 font-display text-[28px] font-bold">41%</div>
                        <div class="mt-1 text-[13px] font-semibold text-forest">Up from 33% last month</div>
                    </div> </template
                ><template v-else
                    ><div
                        v-for="card in summary"
                        :key="card.label"
                        class="rounded-[14px] border border-line bg-white px-5 py-[18px]"
                    >
                        <div class="text-[13px] font-semibold text-muted">{{ card.label }}</div>
                        <div class="mt-1.5 font-display text-[28px] font-bold">{{ card.value }}</div>
                        <div class="mt-1 text-[13px] text-muted">{{ card.hint }}</div>
                        <Link
                            v-if="card.href"
                            :href="card.href"
                            class="mt-2 inline-block text-[13px] font-bold underline"
                            >View incentives →</Link
                        >
                    </div></template
                >
            </section>

            <div class="flex flex-wrap items-start gap-6">
                <div class="flex min-w-0 flex-[999_1_640px] flex-col gap-6">
                    <PipelineBoard
                        v-if="fixture && data.pipeline"
                        :entries="data.pipeline.entries"
                        :counts="data.pipeline.counts"
                        :totals="data.pipeline.totals"
                        :filters="data.pipeline.filters"
                        :next-cursor="data.pipeline.nextCursor"
                    />
                    <LeadManager
                        v-else-if="data.pipeline"
                        ref="leadManager"
                        v-bind="data.pipeline"
                        :workspace="data.workspace"
                        :errors="data.errors"
                        :status="data.status"
                    />
                </div>

                <aside class="flex min-w-0 flex-[1_1_340px] flex-col gap-6">
                    <section class="wd-on-dark rounded-2xl bg-ink p-5 text-white">
                        <template v-if="fixture">
                            <h2 class="mb-1 font-display text-[18px] font-bold text-inherit">
                                From your brand partners
                            </h2>
                            <p class="mb-3.5 text-[13px] text-lilac">Perks and goals your brands set for you</p>
                            <div class="flex flex-col gap-3.5">
                                <div class="rounded-xl bg-white/7 p-3.5">
                                    <div class="flex justify-between gap-2">
                                        <span class="text-[14px] font-bold">Luntian Skincare</span>
                                        <span class="text-[12px] font-bold text-mint">Silver → Gold</span>
                                    </div>
                                    <div class="mt-1 text-[13px] text-lilac-soft">
                                        2 more sales to unlock 15% commission
                                    </div>
                                    <div class="mt-2.5 h-2 overflow-hidden rounded-full bg-white/15">
                                        <div class="h-full w-[80%] rounded-full bg-mint"></div>
                                    </div>
                                    <div class="mt-1.5 text-[12px] text-lilac">8 of 10 sales this month</div>
                                </div>
                                <div class="rounded-xl bg-white/7 p-3.5">
                                    <div class="flex justify-between gap-2">
                                        <span class="text-[14px] font-bold">Habi Home</span>
                                        <span class="text-[12px] font-bold text-mint">11.11 Sprint</span>
                                    </div>
                                    <div class="mt-1 text-[13px] text-lilac-soft">+5% bonus on orders 9–11 Nov</div>
                                    <div class="mt-2.5 h-2 overflow-hidden rounded-full bg-white/15">
                                        <div class="h-full w-[35%] rounded-full bg-mint"></div>
                                    </div>
                                    <div class="mt-1.5 text-[12px] text-lilac">Brief and assets ready in Campaigns</div>
                                </div>
                                <div class="rounded-xl bg-white/7 p-3.5">
                                    <div class="flex justify-between gap-2">
                                        <span class="text-[14px] font-bold">Kape Kultura</span>
                                        <span class="text-[12px] font-bold text-mint">New partner</span>
                                    </div>
                                    <div class="mt-1 text-[13px] text-lilac-soft">
                                        Free product kit after first 3 orders
                                    </div>
                                    <div class="mt-2.5 h-2 overflow-hidden rounded-full bg-white/15">
                                        <div class="h-full w-[33%] rounded-full bg-mint"></div>
                                    </div>
                                    <div class="mt-1.5 text-[12px] text-lilac">1 of 3 orders</div>
                                </div>
                            </div>
                            <a href="#" class="mt-3.5 inline-block text-[14px] font-bold text-mint underline"
                                >Ask a brand for support →</a
                            > </template
                        ><template v-else
                            ><h2 class="mb-3 font-display text-[18px] font-bold text-inherit">
                                From your brand partners
                            </h2>
                            <div
                                v-for="row in data.relationships"
                                :key="row.id"
                                class="mt-3 rounded-xl bg-white/7 p-3.5"
                            >
                                <div class="flex items-start justify-between gap-3">
                                    <strong class="min-w-0 [overflow-wrap:anywhere]">{{ row.brand_name }}</strong>
                                    <RowActionMenu
                                        :label="`Actions for ${row.brand_name}`"
                                        :actions="relationshipActions(row.id)"
                                    />
                                </div>
                                <p v-if="row.paused" class="mt-1 text-[13px] text-lilac">
                                    <StatusBadge label="Paused" tone="warning" />
                                    <span class="mt-1 block"
                                        >This brand's workspace is currently unavailable. The partnership is kept.</span
                                    >
                                </p>
                                <p v-else class="text-[13px] text-lilac">Active partnership</p>
                            </div>
                            <p v-if="!data.relationships.length" class="text-[13px] text-lilac">
                                No active partnerships. Accept a brand invitation to connect.
                            </p>
                            <Link
                                v-else
                                :href="path('/partner/brand-sharing')"
                                class="mt-3.5 inline-block text-[14px] font-bold text-mint underline"
                                >Manage what you share with Brands →</Link
                            ></template
                        >
                    </section>
                </aside>
            </div>
        </main>
    </PartnerChrome>
</template>
