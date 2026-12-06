<script setup lang="ts">
/** Icon-only file download link. The file name gives it a unique accessible name and tooltip. */
import { Download } from '@lucide/vue';

defineProps<{ href: string; fileName: string }>();
</script>

<template>
    <a class="wd-table-icon-button" :href="href" :aria-label="`Download ${fileName}`" :title="`Download ${fileName}`"
        ><Download :size="16" aria-hidden="true"
    /></a>
</template>
