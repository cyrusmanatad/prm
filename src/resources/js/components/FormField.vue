<script setup lang="ts">
import { useSlots } from 'vue';

withDefaults(
    defineProps<{
        id: string;
        label: string;
        type?: 'text' | 'email' | 'password' | 'datetime-local' | 'date';
        inputmode?: 'text' | 'decimal' | 'numeric';
        autocomplete?: string;
        error?: string;
        hint?: string;
        required?: boolean;
        readonly?: boolean;
        maxlength?: number;
        minlength?: number;
        pattern?: string;
    }>(),
    { type: 'text', required: true },
);

const value = defineModel<string>({ default: '' });
// An optional action shown beside the label (e.g. "Forgot password?"); it follows the input in tab order.
const slots = useSlots();
</script>

<template>
    <div class="wd-field" :class="{ 'wd-field-with-action': slots['label-action'] }">
        <label :for="id">{{ label }}</label>
        <input
            :id="id"
            v-model="value"
            :name="id"
            :type="type"
            :inputmode="inputmode"
            :autocomplete="autocomplete"
            :required="required"
            :readonly="readonly"
            :maxlength="maxlength"
            :minlength="minlength"
            :pattern="pattern"
            :aria-invalid="error ? 'true' : undefined"
            :aria-describedby="
                [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined
            "
        />
        <div v-if="slots['label-action']" class="wd-field-action"><slot name="label-action" /></div>
        <slot />
        <p v-if="hint" :id="`${id}-hint`" class="wd-hint">{{ hint }}</p>
        <p v-if="error" :id="`${id}-error`" class="wd-field-error" role="alert">{{ error }}</p>
    </div>
</template>
