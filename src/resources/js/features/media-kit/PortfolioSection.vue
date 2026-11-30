<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { router } from '@inertiajs/vue3';
import { ArrowDown, ArrowUp } from '@lucide/vue';
import FormField from '../../components/FormField.vue';
import StatusBadge from '../../components/StatusBadge.vue';
import { confirmAction } from '../../composables/useConfirmation';

export type KitImage = {
    id: string;
    alt: string;
    caption: string;
    width: number;
    height: number;
    scan_state: 'pending' | 'clean' | 'rejected' | 'unscanned';
    available: boolean;
    version: number;
    url: string;
};

/**
 * Portfolio images (D48 part 2). Each change is saved straight away, separately from the kit form, because the
 * file itself is uploaded. Images appear publicly only while the kit is published and this section is shown.
 */
const props = defineProps<{
    images: KitImage[];
    limits: { max: number; kilobytes: number; uploads: boolean };
    hasKit: boolean;
    disabled: boolean;
    noun: string;
    errors?: Record<string, unknown>;
}>();
const section = defineModel<{ visible: boolean }>({ required: true });
const busy = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const file = ref<File | null>(null);
const alt = ref('');
const caption = ref('');
const bag = (name: string) => (props.errors?.[name] as Record<string, string> | undefined) ?? {};
const uploadErrors = computed(() => bag('imageUpload'));
const updateErrors = computed(() => bag('imageUpdate'));
const full = computed(() => props.images.length >= props.limits.max);
const blocked = computed(() => props.disabled || busy.value || !props.hasKit || !props.limits.uploads);

// Local copies of alt text and captions, so each image can be saved on its own.
const edits = reactive<Record<string, { alt: string; caption: string }>>({});
watch(
    () => props.images,
    (images) => {
        for (const image of images) edits[image.id] = { alt: image.alt, caption: image.caption };
    },
    { immediate: true },
);
const changed = (image: KitImage) =>
    edits[image.id] && (edits[image.id]!.alt !== image.alt || edits[image.id]!.caption !== image.caption);

const options = (errorBag: string, done?: () => void) => ({
    preserveScroll: true,
    preserveState: true,
    errorBag,
    onStart: () => (busy.value = true),
    onFinish: () => (busy.value = false),
    onSuccess: () => done?.(),
});

function upload(): void {
    if (blocked.value || !file.value) return;
    router.post(
        '/media-kit/images',
        { file: file.value, alt: alt.value.trim(), caption: caption.value.trim() },
        {
            ...options('imageUpload', () => {
                file.value = null;
                alt.value = '';
                caption.value = '';
                if (fileInput.value) fileInput.value.value = '';
            }),
            forceFormData: true,
        },
    );
}
function save(image: KitImage, position?: number): void {
    if (props.disabled || busy.value) return;
    const edit = edits[image.id] ?? { alt: image.alt, caption: image.caption };
    router.patch(
        `/media-kit/images/${image.id}`,
        {
            alt: edit.alt.trim(),
            caption: edit.caption.trim(),
            version: image.version,
            ...(position === undefined ? {} : { position }),
        },
        options('imageUpdate'),
    );
}
function remove(image: KitImage, event: Event): void {
    confirmAction(
        'Remove image',
        `Remove “${image.alt}” from your ${props.noun}? It disappears from the public page straight away. This cannot be undone.`,
        () =>
            router.delete(`/media-kit/images/${image.id}`, {
                data: { version: image.version },
                ...options('imageUpdate'),
            }),
        event,
        { tone: 'danger' },
    );
}
const badge = (image: KitImage): { label: string; tone: 'warning' | 'neutral' | 'danger' } | null =>
    image.scan_state === 'unscanned'
        ? { label: 'Unscanned (staging only)', tone: 'warning' }
        : image.scan_state === 'pending'
          ? { label: 'Checking file', tone: 'neutral' }
          : image.scan_state === 'rejected'
            ? { label: 'Rejected. Remove this file', tone: 'danger' }
            : null;
</script>

<template>
    <section class="kit-section" aria-labelledby="kit-portfolio-title">
        <div class="kit-ed-head">
            <h3 id="kit-portfolio-title">
                Portfolio <span class="kit-section-meta">{{ images.length }} of {{ limits.max }}</span>
            </h3>
            <label class="wd-checkbox"><input v-model="section.visible" type="checkbox" />Show on public kit</label>
        </div>
        <p class="wd-hint">
            JPEG or PNG, up to {{ Math.round(limits.kilobytes / 1024) }} MB. Images are resized and location data is
            removed. Changes here are saved straight away.
        </p>
        <p v-if="!limits.uploads" class="wd-hint">Image uploads are turned off for this environment.</p>
        <p v-else-if="!hasKit" class="wd-hint">Save the {{ noun }} once before adding images.</p>
        <p v-if="updateErrors.version || updateErrors.alt || updateErrors.position" class="wd-field-error" role="alert">
            {{ updateErrors.version || updateErrors.alt || updateErrors.position }}
        </p>
        <ul v-if="images.length" class="kit-gallery">
            <li v-for="(image, index) in images" :key="image.id" class="kit-shot">
                <div class="kit-shot-media">
                    <img
                        v-if="image.available"
                        :src="image.url"
                        :alt="image.alt"
                        :width="image.width"
                        :height="image.height"
                    />
                    <span v-else class="kit-shot-placeholder" aria-hidden="true"></span>
                </div>
                <div class="kit-shot-fields">
                    <StatusBadge v-if="badge(image)" v-bind="badge(image)!" />
                    <FormField
                        :id="`image-alt-${image.id}`"
                        v-model="edits[image.id]!.alt"
                        :label="`Image ${index + 1} description (alt text)`"
                        :maxlength="160"
                    />
                    <FormField
                        :id="`image-caption-${image.id}`"
                        v-model="edits[image.id]!.caption"
                        label="Caption (optional)"
                        :required="false"
                        :maxlength="200"
                    />
                    <div class="kit-shot-actions">
                        <button
                            type="button"
                            class="wd-table-button"
                            :disabled="disabled || busy || !changed(image) || !edits[image.id]!.alt.trim()"
                            @click="save(image)"
                        >
                            Save details<span class="wd-sr-only">{{ ` for image ${index + 1}` }}</span>
                        </button>
                        <button
                            type="button"
                            class="wd-table-icon-button"
                            :aria-label="`Move image ${index + 1} earlier`"
                            :disabled="disabled || busy || index === 0"
                            @click="save(image, index - 1)"
                        >
                            <ArrowUp :size="16" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            class="wd-table-icon-button"
                            :aria-label="`Move image ${index + 1} later`"
                            :disabled="disabled || busy || index === images.length - 1"
                            @click="save(image, index + 1)"
                        >
                            <ArrowDown :size="16" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            class="wd-table-button kit-shot-remove"
                            :aria-label="`Remove image ${index + 1}: ${image.alt}`"
                            :disabled="disabled || busy"
                            @click="remove(image, $event)"
                        >
                            Remove…
                        </button>
                    </div>
                </div>
            </li>
        </ul>
        <div v-if="!full" class="kit-upload">
            <div class="wd-field">
                <label for="kit-image-file">Image file</label>
                <input
                    id="kit-image-file"
                    ref="fileInput"
                    type="file"
                    accept="image/jpeg,image/png"
                    :disabled="blocked"
                    :aria-invalid="uploadErrors.file ? 'true' : undefined"
                    :aria-describedby="uploadErrors.file ? 'kit-image-file-error' : undefined"
                    @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null"
                />
                <p v-if="uploadErrors.file" id="kit-image-file-error" class="wd-field-error" role="alert">
                    {{ uploadErrors.file }}
                </p>
            </div>
            <FormField
                id="kit-image-alt"
                v-model="alt"
                label="Description (alt text)"
                hint="Describe what the image shows for people who cannot see it."
                :required="false"
                :maxlength="160"
                :error="uploadErrors.alt"
            />
            <FormField
                id="kit-image-caption"
                v-model="caption"
                label="Caption (optional)"
                :required="false"
                :maxlength="200"
                :error="uploadErrors.caption"
            />
            <button
                type="button"
                class="wd-table-button kit-upload-button"
                :disabled="blocked || !file || !alt.trim()"
                @click="upload"
            >
                {{ busy ? 'Uploading…' : 'Add image' }}
            </button>
        </div>
        <p v-else class="wd-hint">You have added {{ limits.max }} images. Remove one to add another.</p>
    </section>
</template>

<style scoped>
.kit-gallery {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
}
.kit-shot {
    display: grid;
    grid-template-columns: 96px minmax(0, 1fr);
    gap: 12px;
}
.kit-shot + .kit-shot {
    padding-top: 12px;
    border-top: 1px dashed var(--wd-divider);
}
.kit-shot-media img,
.kit-shot-placeholder {
    display: block;
    width: 96px;
    height: 120px;
    border-radius: 8px;
    object-fit: cover;
    background: var(--wd-divider);
}
.kit-shot-fields {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    min-width: 0;
}
.kit-shot-fields > :deep(.wd-field) {
    width: 100%;
}
.kit-shot-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}
.kit-shot-remove {
    color: var(--wd-danger);
}
.kit-upload {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    border: 1px dashed var(--wd-control-line);
    border-radius: 10px;
    background: var(--wd-paper);
}
.kit-upload input[type='file'] {
    max-width: 100%;
    font-size: 13px;
}
.kit-upload-button {
    width: fit-content;
}
@media (max-width: 599px) {
    .kit-shot {
        grid-template-columns: 72px minmax(0, 1fr);
    }
    .kit-shot-media img,
    .kit-shot-placeholder {
        width: 72px;
        height: 90px;
    }
}
@media (max-width: 599px), (pointer: coarse) {
    .kit-shot-actions :deep(button),
    .kit-shot-actions button,
    .kit-upload-button,
    .kit-upload input[type='file'] {
        min-height: 44px;
    }
    .kit-shot-actions .wd-table-icon-button {
        min-width: 44px;
    }
}
</style>
