<script setup lang="ts">
import '../../../css/media-kit-public.css';
import { computed } from 'vue';
import { compact, labels, price, templates, type Sections, type TemplateKey } from './templates';

/**
 * The public media kit as the editor previews it (D48). Markup and classes match resources/views/media-kit.blade.php
 * and share resources/css/media-kit-public.css, so the preview shows what visitors will see.
 */
const props = defineProps<{
    template: TemplateKey;
    title: string;
    /** Produced by the editor's limited schema; the server sanitizes it again on save and display. */
    bio: string;
    website: string;
    socialLinks: { label: string; url: string }[];
    sections: Sections;
    /** Images visitors may see, in order, with the member-only preview URL. */
    images?: { id: string; alt: string; caption: string; width: number; height: number; url: string }[];
    professional: boolean;
    /** The enquiry form (D50) is on. The buttons link to it once the kit is live; until then they are only shown. */
    enquiries?: boolean;
    contactUrl?: string;
}>();

const heading = computed(() => labels(props.professional));
const ordered = computed(() => templates[props.template].order.filter((key) => props.sections[key].visible));
const audienceRows = computed(() => props.sections.audience.rows.filter((row) => row.platform));
const packages = computed(() => props.sections.rates.packages.filter((pkg) => pkg.name));
const partners = computed(() => props.sections.partners.items.filter((item) => item.name));
const shown = (key: string) =>
    key === 'portfolio'
        ? (props.images?.length ?? 0) > 0
        : key === 'audience'
          ? audienceRows.value.length > 0 || props.sections.audience.note !== ''
          : key === 'rates'
            ? props.sections.rates.mode === 'on_request' || packages.value.length > 0
            : partners.value.length > 0;
const meta = (row: Sections['audience']['rows'][number]) =>
    [
        row.avg_views !== null ? `${compact(row.avg_views)} average views` : '',
        row.engagement !== null ? `${Number(row.engagement.toFixed(2))}% engagement` : '',
    ]
        .filter(Boolean)
        .join(' · ');
const socials = computed(() => props.socialLinks.filter((link) => link.label && link.url));
/** Placeholder text is highlighted in the preview only; it can never be published. */
const parts = (value: string) => value.split(/(\[[^[\]\n]{2,120}\])/u).filter(Boolean);
const isPlaceholder = (part: string) => /^\[[^[\]\n]{2,120}\]$/u.test(part);
</script>

<template>
    <div class="mk" :class="`mk-${template}`">
        <div class="mk-inner">
            <header class="mk-hero">
                <p class="mk-eyebrow">{{ professional ? 'Portfolio' : 'Media kit' }}</p>
                <p class="mk-title">
                    <template v-if="title"
                        ><template v-for="(part, index) in parts(title)" :key="index"
                            ><mark v-if="isPlaceholder(part)" class="mk-placeholder">{{ part }}</mark
                            ><template v-else>{{ part }}</template></template
                        ></template
                    ><template v-else>Your public title</template>
                </p>
                <div v-if="bio" class="mk-intro" v-html="bio"></div>
                <p v-else class="mk-intro">Your introduction appears here.</p>
                <ul v-if="enquiries || website" class="mk-links">
                    <li v-if="enquiries">
                        <a v-if="contactUrl" class="mk-cta" :href="contactUrl" target="_blank">Contact</a>
                        <span v-else class="mk-cta">Contact</span>
                    </li>
                    <li v-if="website">
                        <a :href="website" rel="noopener noreferrer" target="_blank">Visit website</a>
                    </li>
                </ul>
            </header>
            <template v-for="key in ordered" :key="key">
                <section v-if="key === 'audience' && shown(key)" class="mk-section mk-audience">
                    <p class="mk-heading">{{ heading.audience }}</p>
                    <ul v-if="audienceRows.length" class="mk-figures">
                        <li v-for="(row, index) in audienceRows" :key="index" class="mk-figure">
                            <span class="mk-platform">{{ row.platform }}</span>
                            <template v-if="row.followers !== null">
                                <span class="mk-figure-value">{{ compact(row.followers) }}</span>
                                <span class="mk-figure-label">followers</span>
                            </template>
                            <span v-if="meta(row)" class="mk-figure-meta">{{ meta(row) }}</span>
                        </li>
                    </ul>
                    <p v-if="sections.audience.note" class="mk-note">
                        <template v-for="(part, index) in parts(sections.audience.note)" :key="index"
                            ><mark v-if="isPlaceholder(part)" class="mk-placeholder">{{ part }}</mark
                            ><template v-else>{{ part }}</template></template
                        >
                    </p>
                </section>
                <section v-else-if="key === 'portfolio' && shown(key)" class="mk-section mk-portfolio">
                    <p class="mk-heading">{{ heading.portfolio }}</p>
                    <ul class="mk-gallery">
                        <li v-for="image in images" :key="image.id">
                            <figure class="mk-shot">
                                <img
                                    :src="image.url"
                                    :alt="image.alt"
                                    :width="image.width"
                                    :height="image.height"
                                    loading="lazy"
                                />
                                <figcaption v-if="image.caption">{{ image.caption }}</figcaption>
                            </figure>
                        </li>
                    </ul>
                </section>
                <section v-else-if="key === 'rates' && shown(key)" class="mk-section mk-rates">
                    <p class="mk-heading">{{ heading.rates }}</p>
                    <p v-if="sections.rates.mode === 'on_request'" class="mk-on-request">
                        {{ professional ? 'Pricing on request.' : 'Rates on request.' }}
                        <a v-if="enquiries && contactUrl" :href="contactUrl" target="_blank">Get in touch</a
                        ><template v-else>Get in touch</template>
                        {{ professional ? 'to discuss your project.' : 'to discuss your campaign.' }}
                    </p>
                    <ul v-else class="mk-packages">
                        <li v-for="(pkg, index) in packages" :key="index" class="mk-package">
                            <span class="mk-package-name">
                                <template v-for="(part, i) in parts(pkg.name)" :key="i"
                                    ><mark v-if="isPlaceholder(part)" class="mk-placeholder">{{ part }}</mark
                                    ><template v-else>{{ part }}</template></template
                                >
                            </span>
                            <span class="mk-package-price">{{
                                pkg.price_minor !== null
                                    ? price(pkg.price_minor, sections.rates.currency)
                                    : 'Price on request'
                            }}</span>
                            <p v-if="pkg.details" class="mk-package-details">
                                <template v-for="(part, i) in parts(pkg.details)" :key="i"
                                    ><mark v-if="isPlaceholder(part)" class="mk-placeholder">{{ part }}</mark
                                    ><template v-else>{{ part }}</template></template
                                >
                            </p>
                        </li>
                    </ul>
                    <p v-if="enquiries && sections.rates.mode !== 'on_request'" class="mk-rates-contact">
                        <a v-if="contactUrl" class="mk-cta" :href="contactUrl" target="_blank">Send an enquiry</a>
                        <span v-else class="mk-cta">Send an enquiry</span>
                    </p>
                </section>
                <section v-else-if="key === 'partners' && shown(key)" class="mk-section mk-partners">
                    <p class="mk-heading">{{ heading.partners }}</p>
                    <ul class="mk-partner-list">
                        <li v-for="(item, index) in partners" :key="index">
                            <a v-if="item.url" :href="item.url" rel="noopener noreferrer nofollow" target="_blank"
                                >{{ item.name
                                }}<svg class="mk-partner-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                    <path d="M7 7h10v10M7 17 17 7" /></svg
                            ></a>
                            <template v-else
                                ><template v-for="(part, i) in parts(item.name)" :key="i"
                                    ><mark v-if="isPlaceholder(part)" class="mk-placeholder">{{ part }}</mark
                                    ><template v-else>{{ part }}</template></template
                                ></template
                            >
                        </li>
                    </ul>
                </section>
            </template>
            <section v-if="socials.length" class="mk-section">
                <p class="mk-heading">Social accounts</p>
                <ul class="mk-links">
                    <li v-for="link in socials" :key="link.label + link.url">
                        <a :href="link.url" rel="noopener noreferrer" target="_blank">{{ link.label }}</a>
                    </li>
                </ul>
            </section>
            <p class="mk-footer">Shared with WeavDash</p>
        </div>
    </div>
</template>

<style scoped>
/* Starter text still to replace: visible in the preview only. */
.mk-placeholder {
    padding: 0 0.15em;
    border-radius: 4px;
    background: #f8eed9;
    color: #7a4b12;
    outline: 1px dashed #c9a24b;
}
</style>
