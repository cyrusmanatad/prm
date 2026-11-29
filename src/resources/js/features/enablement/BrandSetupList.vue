<script setup lang="ts">
import { computed } from 'vue';
import { Link } from '@inertiajs/vue3';
import { TriangleAlert } from '@lucide/vue';
import ContentSection from '../../components/ContentSection.vue';
import DataTable, { type DataColumn } from '../../components/DataTable.vue';
import EmptyState from '../../components/EmptyState.vue';
import FigureList, { type Figure } from '../../components/FigureList.vue';
import FilterChips from '../../components/FilterChips.vue';
import PartnerAvatar from '../../components/PartnerAvatar.vue';
import StatusBadge from '../../components/StatusBadge.vue';
import { dateOnly, query } from '../admin/format';
import { contractStatuses, payoutSummary } from './format';
import type { BrandFigures, PartnerRow } from './types';

type Show = 'all' | 'review' | 'progress' | 'complete' | 'not_started' | 'ended';
const props = defineProps<{ partners: PartnerRow[]; figures: BrandFigures; show: Show }>();

const complete = (row: PartnerRow) => row.profile_shared && row.contract === 'accepted' && row.payout !== null;
const review = (row: PartnerRow) => row.contract === 'submitted' || row.payout_changed;
const notStarted = (row: PartnerRow) => !row.profile_shared && row.contract === 'awaiting' && row.payout === null;
const group = (row: PartnerRow): Exclude<Show, 'all'> =>
    !row.active
        ? 'ended'
        : review(row)
          ? 'review'
          : complete(row)
            ? 'complete'
            : notStarted(row)
              ? 'not_started'
              : 'progress';

const href = (show: string, partner?: string) =>
    '/brand/enablement' + query({ show: show === 'all' ? null : show, partner: partner ?? null });
// Ended relationships appear only under their own filter; "All" lists current Partners.
const active = computed(() => props.partners.filter((row) => row.active));
const rows = computed(() =>
    props.show === 'all' ? active.value : props.partners.filter((row) => group(row) === props.show),
);
const chips = computed(() =>
    (
        [
            ['all', 'All'],
            ['review', 'Needs your review'],
            ['progress', 'In progress'],
            ['complete', 'Complete'],
            ['not_started', 'Not started'],
            ['ended', 'Relationship ended'],
        ] as const
    )
        .map(([value, label]) => ({
            value,
            label,
            count: value === 'all' ? active.value.length : props.partners.filter((row) => group(row) === value).length,
        }))
        .filter((chip) => chip.value === 'all' || chip.count || chip.value === props.show),
);
const figureList = computed<Figure[]>(() => [
    {
        label: 'Setup complete',
        value: `${props.figures.complete} of ${props.figures.partners}`,
        scope: 'Details, contract and payout',
    },
    {
        label: 'Contracts to review',
        value: props.figures.contracts,
        attention: props.figures.contracts > 0,
        ...(props.figures.contracts ? { href: href('review'), linkLabel: 'Review now' } : { scope: 'Nothing waiting' }),
    },
    {
        label: 'Payout changes to confirm',
        value: props.figures.changes,
        attention: props.figures.changes > 0,
        ...(props.figures.changes
            ? { href: href('review'), linkLabel: 'Review now' }
            : { scope: 'Confirm changes before paying' }),
    },
    { label: 'Not started', value: props.figures.not_started, scope: 'Nothing shared yet' },
]);
const columns: DataColumn[] = [
    { key: 'partner', label: 'Partner' },
    { key: 'details', label: 'Details' },
    { key: 'contract', label: 'Contract' },
    { key: 'payout', label: 'Payout method' },
    { key: 'updated', label: 'Updated' },
];
</script>

<template>
    <FigureList label="Partner setup summary" :figures="figureList" />
    <ContentSection title="Partners" heading-id="setup-partners-heading">
        <template #header>
            <header class="cp-section-head">
                <h2 id="setup-partners-heading">
                    Partners<span class="cp-count">{{ active.length }}</span>
                </h2>
                <p class="cp-owner">Only details a Partner shares with you appear here.</p>
            </header>
        </template>
        <template v-if="partners.length">
            <FilterChips
                label="Filter by setup status"
                compact
                :chips="chips"
                :current="show"
                :href-for="(value) => href(value)"
            />
            <DataTable
                v-if="rows.length"
                caption="Partner setup status"
                :columns="columns"
                :rows="rows"
                :row-key="(row: PartnerRow) => row.partnership_id"
            >
                <template #cell-partner="{ row }">
                    <span class="ps-who">
                        <PartnerAvatar :name="row.partner_name" :seed="row.partnership_id" :size="28" />
                        <Link class="wd-link" :href="href(show, row.partnership_id)" preserve-scroll>{{
                            row.partner_name
                        }}</Link>
                        <StatusBadge v-if="!row.active" label="Relationship ended" tone="warning" />
                    </span>
                </template>
                <template #cell-details="{ row }">
                    <StatusBadge
                        :label="row.profile_shared ? 'Shared' : 'Not shared'"
                        :tone="row.profile_shared ? 'success' : 'neutral'"
                    />
                </template>
                <template #cell-contract="{ row }">
                    <StatusBadge
                        :label="contractStatuses[row.contract as PartnerRow['contract']].label"
                        :tone="contractStatuses[row.contract as PartnerRow['contract']].tone"
                    />
                </template>
                <template #cell-payout="{ row }">
                    <span v-if="row.payout_changed" class="ps-flag"
                        ><TriangleAlert :size="14" aria-hidden="true" />Changed · confirm</span
                    >
                    <span v-else-if="row.payout" class="ps-masked">{{ payoutSummary(row.payout) }}</span>
                    <StatusBadge v-else label="Not shared" tone="neutral" />
                </template>
                <template #cell-updated="{ row }">
                    <span v-if="row.updated_at">{{ dateOnly(row.updated_at) }}</span>
                    <span v-else class="wd-hint">—</span>
                </template>
            </DataTable>
            <EmptyState v-else title="No Partners with this status" description="Choose another status to see them." />
        </template>
        <EmptyState
            v-else
            title="No Partners yet"
            description="When Partners connect with you, their setup status appears here."
        />
    </ContentSection>
</template>
