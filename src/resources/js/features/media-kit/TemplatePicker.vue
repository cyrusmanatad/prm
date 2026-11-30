<script setup lang="ts">
import { useId } from 'vue';
import { templateKeys, templates, type TemplateKey } from './templates';

/**
 * Choosing a template changes only the public layout. Starter text is a separate action, because it can replace
 * what the creator has written (the parent asks for confirmation when there is content).
 */
defineProps<{ disabled?: boolean; hasContent: boolean }>();
const template = defineModel<TemplateKey>({ required: true });
const emit = defineEmits<{ fill: [event: Event] }>();
const id = useId();
</script>

<template>
    <div class="kit-templates">
        <div class="kit-template-list" role="radiogroup" :aria-labelledby="`${id}-label`">
            <span :id="`${id}-label`" class="wd-sr-only">Template</span>
            <label
                v-for="key in templateKeys"
                :key="key"
                class="kit-template"
                :class="{ 'is-selected': template === key }"
            >
                <input
                    v-model="template"
                    class="wd-sr-only"
                    type="radio"
                    :name="`${id}-template`"
                    :value="key"
                    :disabled="disabled"
                    :aria-describedby="`${id}-${key}-description`"
                />
                <span class="kit-template-thumb" :class="`is-${key}`" aria-hidden="true">
                    <span class="kit-thumb-hero"></span>
                    <span class="kit-thumb-line"></span>
                    <span class="kit-thumb-line is-short"></span>
                    <span class="kit-thumb-cards"><span></span><span></span><span></span></span>
                </span>
                <span class="kit-template-name">{{ templates[key].label }}</span>
                <span :id="`${id}-${key}-description`" class="kit-template-description">{{
                    templates[key].description
                }}</span>
            </label>
        </div>
        <div class="kit-template-actions">
            <button type="button" class="kit-add" :disabled="disabled" @click="emit('fill', $event)">
                {{ hasContent ? 'Replace content with starter text…' : 'Fill with starter text' }}
            </button>
            <p class="wd-hint">
                Starter text marks what to change in [brackets]. You can publish once every bracket is replaced.
            </p>
        </div>
    </div>
</template>

<style scoped>
.kit-templates {
    display: flex;
    flex-direction: column;
    gap: 10px;
}
.kit-template-list {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
}
.kit-template {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 8px 10px;
    border: 1px solid var(--wd-line);
    border-radius: 10px;
    background: var(--wd-surface);
    cursor: pointer;
}
.kit-template:hover {
    border-color: var(--wd-control-line);
}
.kit-template.is-selected {
    border-color: var(--wd-brand);
    box-shadow: 0 0 0 1px var(--wd-brand);
}
.kit-template:has(input:focus-visible) {
    outline: 3px solid var(--wd-focus);
    outline-offset: 2px;
}
.kit-template:has(input:disabled) {
    cursor: not-allowed;
    opacity: 0.7;
}
.kit-template-name {
    font-size: 13px;
    font-weight: 700;
}
.kit-template-description {
    color: var(--wd-muted);
    font-size: 12px;
    line-height: 1.4;
}
/* Small schematic of each layout. */
.kit-template-thumb {
    display: flex;
    flex-direction: column;
    gap: 4px;
    height: 72px;
    margin-bottom: 4px;
    padding: 8px;
    border-radius: 7px;
    background: #fbf7ef;
    overflow: hidden;
}
.kit-thumb-hero {
    width: 60%;
    height: 9px;
    border-radius: 3px;
    background: #221a26;
}
.kit-thumb-line {
    width: 85%;
    height: 4px;
    border-radius: 2px;
    background: #c9bba4;
}
.kit-thumb-line.is-short {
    width: 55%;
}
.kit-thumb-cards {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px;
    margin-top: auto;
}
.kit-thumb-cards span {
    height: 14px;
    border: 1px solid #eadfcb;
    border-radius: 3px;
    background: #fff;
}
.kit-template-thumb.is-spotlight {
    padding: 0 0 8px;
    background: #f6f1ea;
}
.is-spotlight .kit-thumb-hero {
    width: 100%;
    height: 26px;
    border-radius: 0 0 6px 6px;
    background: #2a1430;
}
.is-spotlight .kit-thumb-line,
.is-spotlight .kit-thumb-cards {
    margin-inline: 8px;
}
.is-spotlight .kit-thumb-cards span {
    border: 0;
    border-top: 3px solid #8e1650;
}
.kit-template-thumb.is-minimal {
    background: #fff;
    outline: 1px solid var(--wd-divider);
    outline-offset: -1px;
}
.is-minimal .kit-thumb-hero {
    width: 45%;
}
.is-minimal .kit-thumb-cards {
    display: block;
    border-top: 1px solid #e7e2e8;
}
.is-minimal .kit-thumb-cards span {
    display: none;
}
.kit-template-actions {
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.kit-template-actions .wd-hint {
    margin: 0;
}
.kit-add {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    min-height: 32px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--wd-brand);
    font: inherit;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
}
.kit-add:disabled {
    color: var(--wd-muted);
    cursor: not-allowed;
}
@media (max-width: 599px) {
    .kit-template-list {
        grid-template-columns: minmax(0, 1fr);
    }
    .kit-template {
        display: grid;
        grid-template-columns: 88px minmax(0, 1fr);
        grid-template-rows: auto 1fr;
        column-gap: 10px;
    }
    .kit-template-thumb {
        grid-row: 1 / 3;
        height: 58px;
        margin: 0;
    }
}
@media (max-width: 599px), (pointer: coarse) {
    .kit-add {
        min-height: 44px;
    }
}
</style>
