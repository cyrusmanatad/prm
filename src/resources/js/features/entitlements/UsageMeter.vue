<script setup lang="ts">
import { computed } from 'vue';
import StatusBadge from '../../components/StatusBadge.vue';
import { usagePercent, usageTone, type UsageRow } from './usage';

const props = defineProps<{ row: UsageRow; label: string; paused?: boolean }>();
const tone = computed(() => usageTone(props.row));
const percent = computed(() => usagePercent(props.row));
const remaining = computed(() => Math.max(0, props.row.limit - props.row.used));
const count = computed(() => props.row.used.toLocaleString('en'));
const note = computed(() =>
    props.paused && tone.value !== 'excluded'
        ? 'New records are paused while the subscription is inactive.'
        : {
              ok: `${remaining.value.toLocaleString('en')} left`,
              near: `${remaining.value.toLocaleString('en')} left`,
              full: 'New records are blocked. Existing records stay editable.',
              excluded: "This plan doesn't allow new records.",
          }[tone.value],
);
</script>

<template>
    <li class="wd-usage-meter" :class="`is-${tone}`">
        <div class="wd-usage-meter-head">
            <h4>{{ label }}</h4>
            <StatusBadge v-if="tone === 'near'" :label="`${percent}% used`" tone="warning" />
            <StatusBadge v-else-if="tone === 'full'" label="Limit reached" tone="danger" />
            <StatusBadge v-else-if="tone === 'excluded'" label="Not included" />
        </div>
        <p v-if="tone === 'excluded'" class="wd-usage-meter-figure">
            <strong>{{ count }}</strong> existing {{ row.used === 1 ? 'record' : 'records' }}
        </p>
        <p v-else class="wd-usage-meter-figure">
            <strong>{{ count }}</strong> of {{ row.limit.toLocaleString('en') }} used
        </p>
        <div v-if="tone !== 'excluded'" class="wd-usage-meter-track" aria-hidden="true">
            <span :style="{ width: `${percent}%` }" />
        </div>
        <p class="wd-usage-meter-note">{{ note }}</p>
    </li>
</template>
