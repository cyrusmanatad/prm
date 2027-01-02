<script setup lang="ts">
/** Placeholder rows while a list loads. Show it only when there is nothing on screen yet. */
withDefaults(defineProps<{ label: string; rows?: number }>(), { rows: 6 });
</script>

<template>
    <div class="wd-list-loading" role="status">
        <span class="wd-sr-only">{{ label }}</span>
        <div aria-hidden="true">
            <div v-for="row in rows" :key="row" class="wd-list-loading-row"><span></span><span></span></div>
        </div>
    </div>
</template>
