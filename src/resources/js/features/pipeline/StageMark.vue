<script setup lang="ts">
/** Five strands that fill as a lead moves forward. Decorative: always show the stage name beside it. */
defineProps<{ stage: string }>();
const filled: Record<string, number> = {
    lead: 1,
    pitched: 2,
    negotiating: 3,
    onboarded: 4,
    active: 5,
    'repeat-client': 5,
};
</script>

<template>
    <span class="stage-mark" :class="`is-${stage}`" aria-hidden="true">
        <i v-if="stage === 'lost'" class="is-on"></i>
        <template v-else>
            <i v-for="strand in 5" :key="strand" :class="{ 'is-on': strand <= (filled[stage] ?? 0) }"></i>
        </template>
    </span>
</template>

<style scoped>
.stage-mark {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 2.5px;
    width: 25px;
    height: 12px;
}
.stage-mark i {
    width: 3px;
    height: 12px;
    border-radius: 2px;
    background: var(--wd-strand-off);
    transform: skewX(-16deg);
}
.stage-mark i.is-on {
    background: var(--wd-stage-lead);
}
.is-pitched i.is-on {
    background: var(--wd-stage-pitched);
}
.is-negotiating i.is-on {
    background: var(--wd-stage-negotiating);
}
.is-onboarded i.is-on {
    background: var(--wd-stage-onboarded);
}
.is-active i.is-on {
    background: var(--wd-brand);
}
.is-repeat-client i.is-on {
    background: var(--wd-brand-hover);
}
.is-repeat-client i.is-on:nth-child(even) {
    background: var(--wd-mint-strong);
}
/* Lost has no progress to show: one flat line. */
.is-lost i.is-on {
    width: 100%;
    height: 2px;
    background: var(--wd-muted);
}
</style>
