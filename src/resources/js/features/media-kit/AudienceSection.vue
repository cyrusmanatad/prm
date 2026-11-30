<script setup lang="ts">
import { Plus, X } from '@lucide/vue';
import FormField from '../../components/FormField.vue';
import { LIMITS, type SectionsDraft } from './templates';

/** Audience figures typed in by the creator. They are listed as given and not checked with any platform. */
defineProps<{ errors?: Record<string, string>; heading: string }>();
const section = defineModel<SectionsDraft['audience']>({ required: true });
const error = (errors: Record<string, string> | undefined, key: string) => errors?.[`sections.audience.${key}`];
</script>

<template>
    <section class="kit-section" aria-labelledby="kit-audience-title">
        <div class="kit-ed-head">
            <h3 id="kit-audience-title">
                {{ heading }} <span class="kit-section-meta">{{ section.rows.length }} of {{ LIMITS.audience }}</span>
            </h3>
            <label class="wd-checkbox"><input v-model="section.visible" type="checkbox" />Show on public kit</label>
        </div>
        <p class="wd-hint">
            Figures are shown as you enter them. They are not connected to or checked with any platform.
        </p>
        <div
            v-for="(row, index) in section.rows"
            :key="index"
            class="kit-ed-row is-audience"
            :class="{ 'kit-ed-off': !section.visible }"
        >
            <FormField
                :id="`audience-platform-${index}`"
                v-model="row.platform"
                :label="`Platform ${index + 1}`"
                :maxlength="60"
                :error="error(errors, `rows.${index}.platform`)"
            />
            <FormField
                :id="`audience-followers-${index}`"
                v-model="row.followers"
                label="Followers"
                inputmode="numeric"
                :required="false"
                :error="error(errors, `rows.${index}.followers`)"
            />
            <FormField
                :id="`audience-views-${index}`"
                v-model="row.avg_views"
                label="Average views"
                inputmode="numeric"
                :required="false"
                :error="error(errors, `rows.${index}.avg_views`)"
            />
            <FormField
                :id="`audience-engagement-${index}`"
                v-model="row.engagement"
                label="Engagement %"
                inputmode="decimal"
                :required="false"
                :error="error(errors, `rows.${index}.engagement`)"
            />
            <button
                type="button"
                class="wd-table-icon-button kit-ed-remove"
                :aria-label="`Remove platform ${index + 1}${row.platform ? ` (${row.platform})` : ''}`"
                @click="section.rows.splice(index, 1)"
            >
                <X :size="16" aria-hidden="true" />
            </button>
        </div>
        <button
            type="button"
            class="kit-ed-add"
            :disabled="section.rows.length >= LIMITS.audience"
            @click="section.rows.push({ platform: '', followers: '', avg_views: '', engagement: '' })"
        >
            <Plus :size="15" aria-hidden="true" />Add platform
        </button>
        <FormField
            id="audience-note"
            v-model="section.note"
            label="Audience note (optional, for example top locations or age range)"
            :required="false"
            :maxlength="LIMITS.note"
            :hint="`${section.note.length} / ${LIMITS.note} characters`"
            :error="error(errors, 'note')"
        />
    </section>
</template>
