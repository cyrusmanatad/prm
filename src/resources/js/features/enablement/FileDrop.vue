<script setup lang="ts">
import { computed, ref } from 'vue';
import { FileText, Upload } from '@lucide/vue';
import { fileSize } from './format';

/** A PDF chooser that also accepts a dropped file. The native file input stays the labelled, keyboard-usable control. */
const props = defineProps<{ id: string; label: string; error?: string; hint?: string }>();
const file = defineModel<File | null>({ default: null });
const dragging = ref(false);
const input = ref<HTMLInputElement>();

function pick(event: Event): void {
    file.value = (event.target as HTMLInputElement).files?.[0] ?? null;
}
function drop(event: DragEvent): void {
    dragging.value = false;
    const dropped = event.dataTransfer?.files?.[0];
    if (dropped) file.value = dropped;
}
function clear(): void {
    file.value = null;
    if (input.value) input.value.value = '';
}
const describedby = computed(() =>
    [props.hint ? `${props.id}-hint` : '', props.error ? `${props.id}-error` : ''].filter(Boolean).join(' '),
);
</script>

<template>
    <div class="wd-field ps-drop-field">
        <span class="ps-drop-label" :id="`${id}-label`">{{ label }}</span>
        <div
            class="ps-drop"
            :class="{ 'is-dragging': dragging, 'is-invalid': !!error }"
            @dragover.prevent="dragging = true"
            @dragleave="dragging = false"
            @drop.prevent="drop"
        >
            <template v-if="file">
                <FileText :size="22" aria-hidden="true" />
                <span class="ps-drop-file"
                    ><strong>{{ file.name }}</strong
                    ><span class="wd-hint">{{ fileSize(file.size) }}</span></span
                >
                <button type="button" class="wd-link" @click="clear">Choose another</button>
            </template>
            <template v-else>
                <Upload :size="22" aria-hidden="true" />
                <strong>Drop a PDF here or choose a file</strong>
                <span class="wd-hint">PDF only, up to 10 MB</span>
            </template>
            <label :for="id" class="wd-button wd-button-secondary ps-drop-pick" :class="{ 'wd-sr-only': !!file }"
                >Choose file</label
            >
            <input
                :id="id"
                ref="input"
                class="ps-drop-input"
                type="file"
                accept="application/pdf"
                :aria-labelledby="`${id}-label`"
                :aria-describedby="describedby || undefined"
                :aria-invalid="error ? 'true' : undefined"
                @change="pick"
            />
        </div>
        <p v-if="hint" :id="`${id}-hint`" class="wd-hint">{{ hint }}</p>
        <p v-if="error" :id="`${id}-error`" class="wd-field-error" role="alert">{{ error }}</p>
    </div>
</template>
