<script setup lang="ts">
/** Levels other than 3 are styled only inside a `wd-page` page. */
withDefaults(defineProps<{ title: string; description?: string; headingLevel?: 2 | 3 | 4 }>(), { headingLevel: 3 });
</script>

<template>
    <div class="wd-empty-state">
        <component :is="`h${headingLevel}`">{{ title }}</component>
        <p v-if="description">{{ description }}</p>
        <slot />
    </div>
</template>
