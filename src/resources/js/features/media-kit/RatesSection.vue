<script setup lang="ts">
import { computed } from 'vue';
import { Plus, X } from '@lucide/vue';
import FormField from '../../components/FormField.vue';
import SelectField from '../../components/SelectField.vue';
import { currencyOptions } from '../pipeline/leadFields';
import { LIMITS, type SectionsDraft } from './templates';

/** Rates (Partner) or services (Professional): named packages with an optional price, or "on request". */
const props = defineProps<{ errors?: Record<string, string>; heading: string; professional: boolean }>();
const section = defineModel<SectionsDraft['rates']>({ required: true });
const error = (key: string) => props.errors?.[`sections.rates.${key}`];
const currencies = computed(() => currencyOptions(section.value.currency));
const noun = computed(() => (props.professional ? 'service' : 'package'));
</script>

<template>
    <section class="kit-section" aria-labelledby="kit-rates-title">
        <div class="kit-ed-head">
            <h3 id="kit-rates-title">{{ heading }}</h3>
            <label class="wd-checkbox"><input v-model="section.visible" type="checkbox" />Show on public kit</label>
        </div>
        <fieldset class="kit-ed-modes">
            <legend>How to show {{ professional ? 'pricing' : 'rates' }}</legend>
            <label class="wd-checkbox"
                ><input v-model="section.mode" type="radio" name="rates-mode" value="packages" />List {{ noun }}s</label
            >
            <label class="wd-checkbox"
                ><input v-model="section.mode" type="radio" name="rates-mode" value="on_request" />{{
                    professional ? 'Pricing' : 'Rates'
                }}
                on request</label
            >
        </fieldset>
        <template v-if="section.mode === 'packages'">
            <SelectField
                id="rates-currency"
                v-model="section.currency"
                label="Currency"
                :options="currencies"
                searchable
                :error="error('currency')"
            />
            <div
                v-for="(pkg, index) in section.packages"
                :key="index"
                class="kit-ed-row is-package"
                :class="{ 'kit-ed-off': !section.visible }"
            >
                <FormField
                    :id="`package-name-${index}`"
                    v-model="pkg.name"
                    :label="`${professional ? 'Service' : 'Package'} ${index + 1}`"
                    :maxlength="80"
                    :error="error(`packages.${index}.name`)"
                />
                <FormField
                    :id="`package-price-${index}`"
                    v-model="pkg.price"
                    :label="`Price in ${section.currency} (optional)`"
                    inputmode="decimal"
                    :required="false"
                    :error="error(`packages.${index}.price_minor`)"
                />
                <button
                    type="button"
                    class="wd-table-icon-button kit-ed-remove"
                    :aria-label="`Remove ${noun} ${index + 1}${pkg.name ? ` (${pkg.name})` : ''}`"
                    @click="section.packages.splice(index, 1)"
                >
                    <X :size="16" aria-hidden="true" />
                </button>
                <FormField
                    :id="`package-details-${index}`"
                    v-model="pkg.details"
                    class="is-details"
                    label="What is included (optional)"
                    :required="false"
                    :maxlength="LIMITS.details"
                    :error="error(`packages.${index}.details`)"
                />
            </div>
            <button
                type="button"
                class="kit-ed-add"
                :disabled="section.packages.length >= LIMITS.packages"
                @click="section.packages.push({ name: '', price: '', details: '' })"
            >
                <Plus :size="15" aria-hidden="true" />Add {{ noun }}
            </button>
        </template>
        <p v-else class="wd-hint">
            Visitors see “{{ professional ? 'Pricing' : 'Rates' }} on request” and can reach you through your lead link.
        </p>
    </section>
</template>
