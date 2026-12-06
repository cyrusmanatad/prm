<script setup lang="ts">
import { computed } from 'vue';
import { useForm } from '@inertiajs/vue3';
import { FileText, TriangleAlert } from '@lucide/vue';
import Breadcrumbs from '../../components/Breadcrumbs.vue';
import ContentSection from '../../components/ContentSection.vue';
import DownloadLink from '../../components/DownloadLink.vue';
import StatusBadge from '../../components/StatusBadge.vue';
import { Button } from '../../components/ui/button';
import { dateOnly } from '../admin/format';
import FileDrop from './FileDrop.vue';
import { contractStatuses, fileHref, fileSize } from './format';
import type { PartnerContract } from './types';

/** Download the Brand's contract, sign it outside WeavDash, and upload the signed PDF for the Brand to review. */
const props = defineProps<{ contract: PartnerContract; canManage: boolean }>();
const canUpload = () =>
    props.canManage && !!props.contract.template && ['awaiting', 'changes_requested'].includes(props.contract.contract);

const upload = useForm({ template: props.contract.template?.id ?? '', file: null as File | null });
// Server errors can carry keys that are not form fields.
const uploadErrors = computed(() => upload.errors as Record<string, string>);
function submit(): void {
    if (upload.processing) return;
    if (!upload.file) {
        upload.setError('file', 'Choose the signed PDF.');
        return;
    }
    upload.post(`/partner/enablement/contracts/${props.contract.partnership_id}`, {
        forceFormData: true,
        preserveScroll: true,
        onSuccess: () => upload.reset('file'),
    });
}
const stateLabel: Record<string, string> = {
    submitted: 'Waiting for review',
    changes_requested: 'New copy requested',
    accepted: 'Accepted',
    superseded: 'Replaced',
};
</script>

<template>
    <Breadcrumbs :items="[{ label: 'Enablement', href: '/partner/enablement' }, { label: contract.brand_name }]" />
    <header class="cp-head">
        <div>
            <h1>Contract with {{ contract.brand_name }}</h1>
            <p class="wd-description">
                <StatusBadge
                    :label="contractStatuses[contract.contract].label"
                    :tone="contractStatuses[contract.contract].tone"
                />
            </p>
        </div>
    </header>
    <ContentSection title="Signing steps" heading-id="contract-heading">
        <div v-if="contract.contract === 'changes_requested'" class="ps-warning" role="status">
            <TriangleAlert :size="16" aria-hidden="true" />
            <div>
                <strong>{{ contract.brand_name }} asked for a new signed copy.</strong>
                <p>“{{ contract.submission?.reason }}”</p>
            </div>
        </div>
        <p v-else-if="contract.contract === 'submitted'" class="wd-hint">
            {{ contract.brand_name }} is reviewing your signed copy.
        </p>
        <p v-else-if="contract.contract === 'accepted'" class="wd-hint">
            Accepted {{ contract.submission?.decided_at ? dateOnly(contract.submission.decided_at) : '' }}. Both files
            stay available to you and {{ contract.brand_name }}.
        </p>

        <h3 class="ps-step-title">1. Download the contract</h3>
        <ul v-if="contract.template" class="ps-files">
            <li class="ps-file">
                <FileText :size="20" aria-hidden="true" />
                <span class="ps-file-body"
                    ><strong>{{ contract.template.name }} · v{{ contract.template.version }}</strong
                    ><span class="wd-hint"
                        >From {{ contract.brand_name }} · {{ fileSize(contract.template.size) }}</span
                    ></span
                >
                <DownloadLink
                    :href="fileHref('template', contract.template.id)"
                    :file-name="`${contract.template.name} v${contract.template.version}`"
                />
            </li>
        </ul>
        <p v-else class="wd-hint">{{ contract.brand_name }} has not provided a contract yet.</p>

        <template v-if="canUpload()">
            <h3 class="ps-step-title">2. Sign it outside WeavDash</h3>
            <p class="wd-hint">Print and sign, or sign the PDF with your own tool.</p>
            <h3 class="ps-step-title">3. Upload the signed PDF</h3>
            <form novalidate @submit.prevent="submit">
                <FileDrop
                    id="signed-file"
                    v-model="upload.file"
                    label="Signed contract"
                    :hint="`${contract.brand_name} reviews it.`"
                    :error="upload.errors.file"
                />
                <p v-if="uploadErrors.version" class="wd-field-error" role="alert">{{ uploadErrors.version }}</p>
                <div class="cp-actions">
                    <Button type="submit" class="wd-button wd-button-primary" :disabled="upload.processing"
                        >Send signed copy</Button
                    >
                </div>
            </form>
        </template>

        <template v-if="contract.history.length">
            <h3 class="ps-step-title">Your copies</h3>
            <ul class="ps-files">
                <li v-for="item in contract.history" :key="item.id" class="ps-file">
                    <FileText :size="20" aria-hidden="true" />
                    <span class="ps-file-body"
                        ><strong>{{ item.name }}</strong
                        ><span class="wd-hint"
                            >Uploaded {{ dateOnly(item.created_at) }} · {{ stateLabel[item.state] }}</span
                        ></span
                    >
                    <DownloadLink :href="fileHref('submission', item.id)" :file-name="item.name" />
                </li>
            </ul>
        </template>
    </ContentSection>
</template>
