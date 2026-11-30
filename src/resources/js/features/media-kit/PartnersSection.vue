<script setup lang="ts">
import { Plus, X } from '@lucide/vue';
import FormField from '../../components/FormField.vue';
import { LIMITS, type SectionsDraft } from './templates';

/** Brands or clients the creator lists themselves; not a record of partnerships held in WeavDash. */
const props = defineProps<{ errors?: Record<string, string>; heading: string; professional: boolean }>();
const section = defineModel<SectionsDraft['partners']>({ required: true });
const error = (key: string) => props.errors?.[`sections.partners.${key}`];
const noun = () => (props.professional ? 'client' : 'brand');
</script>

<template>
    <section class="kit-section" aria-labelledby="kit-partners-title">
        <div class="kit-ed-head">
            <h3 id="kit-partners-title">
                {{ heading }} <span class="kit-section-meta">{{ section.items.length }} of {{ LIMITS.partners }}</span>
            </h3>
            <label class="wd-checkbox"><input v-model="section.visible" type="checkbox" />Show on public kit</label>
        </div>
        <p class="wd-hint">List only {{ professional ? 'clients' : 'brands' }} that are happy to be named publicly.</p>
        <div
            v-for="(item, index) in section.items"
            :key="index"
            class="kit-ed-row is-partner"
            :class="{ 'kit-ed-off': !section.visible }"
        >
            <FormField
                :id="`partner-name-${index}`"
                v-model="item.name"
                :label="`${professional ? 'Client' : 'Brand'} ${index + 1}`"
                :maxlength="80"
                :error="error(`items.${index}.name`)"
            />
            <FormField
                :id="`partner-url-${index}`"
                v-model="item.url"
                label="Website (optional)"
                :required="false"
                :maxlength="500"
                :error="error(`items.${index}.url`)"
            />
            <button
                type="button"
                class="wd-table-icon-button kit-ed-remove"
                :aria-label="`Remove ${noun()} ${index + 1}${item.name ? ` (${item.name})` : ''}`"
                @click="section.items.splice(index, 1)"
            >
                <X :size="16" aria-hidden="true" />
            </button>
        </div>
        <button
            type="button"
            class="kit-ed-add"
            :disabled="section.items.length >= LIMITS.partners"
            @click="section.items.push({ name: '', url: '' })"
        >
            <Plus :size="15" aria-hidden="true" />Add {{ noun() }}
        </button>
    </section>
</template>
