import { expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { readFileSync } from 'node:fs';
import ContentSection from '../../resources/js/components/ContentSection.vue';
import DataTable from '../../resources/js/components/DataTable.vue';
import EmptyState from '../../resources/js/components/EmptyState.vue';
import FormField from '../../resources/js/components/FormField.vue';
import ListLoading from '../../resources/js/components/ListLoading.vue';
import PageHeading from '../../resources/js/components/PageHeading.vue';
import StatusBadge from '../../resources/js/components/StatusBadge.vue';
import { Button } from '../../resources/js/components/ui/button';
import StageMark from '../../resources/js/features/pipeline/StageMark.vue';
import { pipelineStages } from '../../resources/js/features/pipeline/stages';

it('shows a page heading with only the parts it is given', () => {
    const plain = mount(PageHeading, { props: { title: 'Brand sharing' } });
    expect(plain.get('h1').text()).toBe('Brand sharing');
    expect(plain.find('p').exists()).toBe(false);
    expect(plain.find('.wd-title-bar-actions').exists()).toBe(false);
});

it('places the heading slots around one h1 and lets the description slot replace the text', () => {
    const wrapper = mount(PageHeading, {
        props: { title: 'Northline', description: 'Plain text' },
        slots: {
            before: '<a href="/back">Back</a>',
            'after-title': '<span class="state">Active</span>',
            description: 'Since <strong>May</strong>',
            actions: '<button type="button">Share a lead</button>',
        },
    });
    expect(wrapper.findAll('h1')).toHaveLength(1);
    // The title stays the accessible name on its own; the status sits beside it, not inside.
    expect(wrapper.get('h1').text()).toBe('Northline');
    expect(wrapper.get('p').text()).toBe('Since May');
    expect(wrapper.text()).not.toContain('Plain text');
    expect(wrapper.text()).toMatch(/^Back.*Northline.*Active.*Since May.*Share a lead$/);
    expect(
        mount(PageHeading, { props: { title: 'A', description: 'Plain text' } })
            .get('p')
            .text(),
    ).toBe('Plain text');
});

it.each([
    ['lead', 1],
    ['pitched', 2],
    ['negotiating', 3],
    ['onboarded', 4],
    ['active', 5],
    ['repeat-client', 5],
])('fills the strands of the %s mark', (stage, filled) => {
    const wrapper = mount(StageMark, { props: { stage } });
    expect(wrapper.attributes('aria-hidden')).toBe('true');
    expect(wrapper.text()).toBe('');
    expect(wrapper.classes()).toContain(`is-${stage}`);
    expect(wrapper.findAll('i')).toHaveLength(5);
    expect(wrapper.findAll('i.is-on')).toHaveLength(filled);
});

it('draws Lost as one flat line and has a mark for every pipeline stage', () => {
    const lost = mount(StageMark, { props: { stage: 'lost' } });
    expect(lost.attributes('aria-hidden')).toBe('true');
    expect(lost.findAll('i')).toHaveLength(1);
    for (const { value } of pipelineStages)
        expect(
            mount(StageMark, { props: { stage: value } })
                .find('i.is-on')
                .exists(),
        ).toBe(true);
});

it('announces what is loading once and hides the placeholder rows', () => {
    const wrapper = mount(ListLoading, { props: { label: 'Loading leads…' } });
    expect(wrapper.attributes('role')).toBe('status');
    expect(wrapper.text()).toBe('Loading leads…');
    expect(wrapper.get('[aria-hidden="true"]').findAll('.wd-list-loading-row')).toHaveLength(6);
    const short = mount(ListLoading, { props: { label: 'Loading', rows: 2 } });
    expect(short.findAll('.wd-list-loading-row')).toHaveLength(2);
});

it('keeps the empty state as it was unless a heading level is given', () => {
    const props = { title: 'No leads', description: 'Add one.' };
    expect(mount(EmptyState, { props, slots: { default: '<a href="/x">Add</a>' } }).html()).toBe(
        '<div class="wd-empty-state">\n  <h3>No leads</h3>\n  <p>Add one.</p><a href="/x">Add</a>\n</div>',
    );
    const second = mount(EmptyState, { props: { ...props, headingLevel: 2 } });
    expect(second.get('h2').text()).toBe('No leads');
    expect(second.find('h3').exists()).toBe(false);
});

it('leaves the new look to the page: no shared part adds wd-page itself', () => {
    const parts = [
        mount(PageHeading, { props: { title: 'T' } }),
        mount(ListLoading, { props: { label: 'L' } }),
        mount(EmptyState, { props: { title: 'T' } }),
        mount(ContentSection, { props: { title: 'T' } }),
        mount(FormField, { props: { id: 'f', label: 'F' } }),
        mount(StatusBadge, { props: { label: 'B' } }),
        mount(StageMark, { props: { stage: 'lead' } }),
        mount(Button, { props: { class: 'wd-button wd-button-primary' } }),
        mount(DataTable, { props: { caption: 'C', columns: [], rows: [], rowKey: () => 1 } }),
    ];
    for (const part of parts) expect(part.html()).not.toMatch(/\bwd-page(?![\w-])/);
});

it('scopes every page-parts rule to wd-page or to a class of the new parts', () => {
    const css = readFileSync('resources/css/page-parts.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const sheet = document.createElement('style');
    sheet.textContent = css;
    document.head.append(sheet);
    const selectors: string[] = [];
    const collect = (rules: CSSRuleList) => {
        for (const rule of Array.from(rules)) {
            if ('selectorText' in rule) selectors.push((rule as CSSStyleRule).selectorText);
            else if (rule instanceof CSSMediaRule) collect(rule.cssRules);
        }
    };
    collect(sheet.sheet!.cssRules);
    sheet.remove();
    expect(selectors.length).toBeGreaterThan(20);
    // Brackets go first, innermost out: a comma inside :is() or :not() does not separate selectors.
    const flat = selectors.map((selector) => {
        let text = selector;
        while (/\([^()]*\)/.test(text)) text = text.replace(/\([^()]*\)/g, '');
        return text;
    });
    const single = flat.flatMap((selector) => selector.split(',')).map((part) => part.trim());
    expect(single.filter((part) => !/^\.wd-(page(?![\w-])|(title-bar|list-loading)(?![a-z]))/.test(part))).toEqual([]);
});
