<script setup lang="ts">
import { computed, ref } from 'vue';
import { useForm } from '@inertiajs/vue3';
import { FileText, Upload } from '@lucide/vue';
import ContentSection from '../../components/ContentSection.vue';
import DownloadLink from '../../components/DownloadLink.vue';
import DataTable, { type DataColumn } from '../../components/DataTable.vue';
import EmptyState from '../../components/EmptyState.vue';
import PartnerAvatar from '../../components/PartnerAvatar.vue';
import SelectField from '../../components/SelectField.vue';
import StatusBadge from '../../components/StatusBadge.vue';
import { Button } from '../../components/ui/button';
import { dateOnly } from '../admin/format';
import FormDialog from '../admin/FormDialog.vue';
import FileDrop from './FileDrop.vue';
import { fileHref, fileSize } from './format';
import type { PartnerRow, Templates } from './types';

/** The default contract every Partner signs, earlier versions, and templates for Partners on different terms. */
const props = defineProps<{ templates: Templates; partners: PartnerRow[]; canManage: boolean }>();

const latest = computed(() => props.templates.default[0] ?? null);
const earlier = computed(() => props.templates.default.slice(1));
const columns: DataColumn[] = [
    { key: 'partner', label: 'Partner' },
    { key: 'template', label: 'Template' },
    { key: 'uploaded', label: 'Uploaded' },
    { key: 'file', label: 'File' },
];

const dialog = ref<InstanceType<typeof FormDialog>>();
const forPartner = ref(false);
const upload = useForm({ partnership: '', file: null as File | null });
const partnerOptions = computed(() => props.partners.map((p) => ({ value: p.partnership_id, label: p.partner_name })));
function open(partner: boolean, event: Event): void {
    forPartner.value = partner;
    upload.reset();
    upload.clearErrors();
    dialog.value?.open(event.currentTarget as HTMLElement);
}
function submit(): void {
    if (upload.processing) return;
    if (forPartner.value && !upload.partnership) {
        upload.setError('partnership', 'Choose a Partner.');
        return;
    }
    if (!upload.file) {
        upload.setError('file', 'Choose a PDF to upload.');
        return;
    }
    upload
        .transform((data) => ({ partnership: forPartner.value ? data.partnership : null, file: data.file }))
        .post('/brand/enablement/templates', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => dialog.value?.close(),
        });
}
</script>

<template>
    <ContentSection title="Default template" heading-id="default-template-heading">
        <template #header>
            <header class="cp-section-head">
                <div>
                    <h2 id="default-template-heading">Default template</h2>
                    <p class="cp-owner">Sent to every Partner without a specific template.</p>
                </div>
                <Button v-if="canManage" type="button" class="wd-button wd-button-primary" @click="open(false, $event)"
                    ><Upload :size="16" aria-hidden="true" />{{
                        latest ? 'Upload new version…' : 'Upload template…'
                    }}</Button
                >
            </header>
        </template>
        <ul v-if="latest" class="ps-files">
            <li class="ps-file">
                <FileText :size="20" aria-hidden="true" />
                <span class="ps-file-body"
                    ><strong>{{ latest.name }} · v{{ latest.version }}</strong
                    ><span class="wd-hint"
                        >Uploaded {{ dateOnly(latest.created_at) }} · {{ fileSize(latest.size) }} ·
                        {{ latest.signed }} signed against it</span
                    ><StatusBadge
                        v-if="latest.scan_state === 'unscanned'"
                        label="Unscanned (staging only)"
                        tone="neutral"
                /></span>
                <DownloadLink
                    :href="fileHref('template', latest.id)"
                    :file-name="`${latest.name} v${latest.version}`"
                />
            </li>
        </ul>
        <EmptyState
            v-else
            title="No contract template yet"
            description="Upload the agreement Partners sign. They download it, sign it outside WeavDash and upload the signed PDF for you to review."
        />
        <details v-if="earlier.length" class="ps-earlier">
            <summary>Earlier versions ({{ earlier.length }})</summary>
            <ul class="ps-files">
                <li v-for="item in earlier" :key="item.id" class="ps-file">
                    <FileText :size="20" aria-hidden="true" />
                    <span class="ps-file-body"
                        ><strong>{{ item.name }} · v{{ item.version }}</strong
                        ><span class="wd-hint"
                            >Uploaded {{ dateOnly(item.created_at) }} · {{ item.signed }} signed against it</span
                        ></span
                    >
                    <DownloadLink :href="fileHref('template', item.id)" :file-name="`${item.name} v${item.version}`" />
                </li>
            </ul>
        </details>
    </ContentSection>

    <ContentSection title="Partner-specific templates" heading-id="partner-templates-heading">
        <template #header>
            <header class="cp-section-head">
                <div>
                    <h2 id="partner-templates-heading">Partner-specific templates</h2>
                    <p class="cp-owner">For Partners on different terms. It replaces the default for that Partner.</p>
                </div>
                <Button
                    v-if="canManage && partners.length"
                    type="button"
                    class="wd-button wd-button-secondary"
                    @click="open(true, $event)"
                    >Add for a Partner…</Button
                >
            </header>
        </template>
        <DataTable
            v-if="templates.partners.length"
            caption="Partner-specific templates"
            :columns="columns"
            :rows="templates.partners"
            :row-key="(row: Templates['partners'][number]) => row.id"
        >
            <template #cell-partner="{ row }">
                <span class="ps-who">
                    <PartnerAvatar :name="row.partner_name ?? 'Partner'" :seed="row.partnership_id" :size="28" />{{
                        row.partner_name
                    }}
                </span>
            </template>
            <template #cell-template="{ row }">{{ row.name }} · v{{ row.version }}</template>
            <template #cell-uploaded="{ row }">{{ dateOnly(row.created_at) }}</template>
            <template #cell-file="{ row }"
                ><DownloadLink :href="fileHref('template', row.id)" :file-name="`${row.name} v${row.version}`"
            /></template>
        </DataTable>
        <EmptyState v-else title="None yet" description="Every Partner signs the default template." />
    </ContentSection>

    <FormDialog
        v-if="canManage"
        id="upload-template"
        ref="dialog"
        :title="forPartner ? 'Template for a Partner' : latest ? 'Upload a new version' : 'Upload contract template'"
        description="PDF only, up to 10 MB. Contracts already accepted keep the version they were signed against."
        submit-label="Upload"
        :processing="upload.processing"
        :errors="upload.errors"
        @submit="submit"
    >
        <SelectField
            v-if="forPartner"
            id="template-partner"
            v-model="upload.partnership"
            label="Partner"
            placeholder="Choose a Partner"
            :options="partnerOptions"
            :searchable="partnerOptions.length > 8"
            search-placeholder="Search Partners"
            show-mark
            :error="upload.errors.partnership"
        />
        <FileDrop id="template-file" v-model="upload.file" label="Contract PDF" :error="upload.errors.file" />
    </FormDialog>
</template>
