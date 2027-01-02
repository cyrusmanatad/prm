<script setup lang="ts">
/** The title row of a page. `before` sits above it (a back link), `after-title` beside it (a status). */
defineProps<{ title: string; description?: string }>();
</script>

<template>
    <header class="wd-title-bar">
        <slot name="before" />
        <div class="wd-title-bar-row">
            <div class="wd-title-bar-text">
                <div class="wd-title-bar-line">
                    <h1>{{ title }}</h1>
                    <slot name="after-title" />
                </div>
                <p v-if="description || $slots.description">
                    <slot name="description">{{ description }}</slot>
                </p>
            </div>
            <div v-if="$slots.actions" class="wd-title-bar-actions"><slot name="actions" /></div>
        </div>
    </header>
</template>
