<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useForm } from '@inertiajs/vue3';
import { Eye, EyeOff, FileText, TriangleAlert } from '@lucide/vue';
import DialogClose from '../../components/DialogClose.vue';
import DownloadLink from '../../components/DownloadLink.vue';
import FieldGroup from '../../components/FieldGroup.vue';
import FormField from '../../components/FormField.vue';
import StatusBadge from '../../components/StatusBadge.vue';
import { Button } from '../../components/ui/button';
import { confirmAction } from '../../composables/useConfirmation';
import { containDialogFocus } from '../../composables/useDialogFocus';
import { dateOnly, dateTime } from '../admin/format';
import FormDialog from '../admin/FormDialog.vue';
import { contractStatuses, fileHref, fileSize, payoutKinds, postJson } from './format';
import type { BrandPanel, RevealedPayout, Submission } from './types';

/**
 * Review one Partner's setup: shared details, the contract to accept or send back, and the payout method. The full
 * payout value is fetched on request after a password check, kept only in this panel and never in page props.
 */
const props = defineProps<{ panel: BrandPanel; canManage: boolean; payoutAvailable: boolean }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
onMounted(async () => {
    dialog.value?.showModal();
    await nextTick();
    dialog.value?.querySelector<HTMLElement>('#setup-panel-title')?.focus();
});

const current = (): Submission | undefined => props.panel.submissions.find((s) => s.state !== 'superseded');
const base = `/brand/enablement/submissions`;

const decision = useForm({ version: 0, reason: '' });
// Server errors can carry keys that are not form fields.
const decisionErrors = computed(() => decision.errors as Record<string, string>);
function accept(event: Event): void {
    const submission = current();
    if (!submission || decision.processing) return;
    confirmAction(
        'Accept contract',
        `Accept the signed copy from ${props.panel.partner_name}? It becomes the agreed contract for this relationship, and both sides can download it.`,
        () => {
            decision.version = submission.version;
            decision.reason = '';
            decision.post(`${base}/${submission.id}/accept`, { preserveScroll: true });
        },
        event,
    );
}
const requestDialog = ref<InstanceType<typeof FormDialog>>();
function openRequest(event: Event): void {
    decision.clearErrors();
    decision.reason = '';
    requestDialog.value?.open(event.currentTarget as HTMLElement);
}
function sendRequest(): void {
    const submission = current();
    if (!submission || decision.processing) return;
    if (!decision.reason.trim()) {
        decision.setError('reason', 'Give a reason. It is shown to the Partner.');
        return;
    }
    decision.version = submission.version;
    decision.post(`${base}/${submission.id}/changes`, {
        preserveScroll: true,
        onSuccess: () => requestDialog.value?.close(),
    });
}

// Reveal: password-checked JSON request; the value lives only in this component.
const revealed = ref<RevealedPayout | null>(null);
const revealDialog = ref<InstanceType<typeof FormDialog>>();
const reveal = ref({ password: '', processing: false, errors: {} as Record<string, string> });
function openReveal(event: Event): void {
    reveal.value = { password: '', processing: false, errors: {} };
    revealDialog.value?.open(event.currentTarget as HTMLElement);
}
async function sendReveal(): Promise<void> {
    if (reveal.value.processing) return;
    if (!reveal.value.password) {
        reveal.value.errors = { password: 'Enter your password to confirm.' };
        return;
    }
    reveal.value.processing = true;
    const result = await postJson<RevealedPayout>(`/brand/enablement/partners/${props.panel.partnership_id}/reveal`, {
        password: reveal.value.password,
    });
    reveal.value.processing = false;
    reveal.value.password = '';
    if (result.ok) {
        revealed.value = result.data;
        revealDialog.value?.close();
    } else {
        reveal.value.errors = result.errors.password
            ? { password: result.errors.password }
            : { password: Object.values(result.errors)[0] ?? '' };
    }
}

const acknowledging = useForm({});
function acknowledge(event: Event): void {
    if (acknowledging.processing) return;
    confirmAction(
        'Confirm payout change',
        `Confirm you checked the new payout method with ${props.panel.partner_name}, for example by phone or in person? The warning is removed for everyone in your workspace.`,
        () =>
            acknowledging.post(`/brand/enablement/partners/${props.panel.partnership_id}/acknowledge`, {
                preserveScroll: true,
            }),
        event,
    );
}
</script>

<template>
    <dialog
        ref="dialog"
        class="wd-dialog wd-side-panel"
        aria-labelledby="setup-panel-title"
        @cancel.prevent="emit('close')"
        @keydown="containDialogFocus($event, dialog)"
    >
        <header class="wd-side-panel-head">
            <div>
                <p class="wd-side-panel-meta">Partner setup</p>
                <h2 id="setup-panel-title" tabindex="-1">{{ panel.partner_name }}</h2>
            </div>
            <DialogClose label="Close Partner setup" @click="emit('close')" />
        </header>
        <div class="wd-side-panel-body">
            <section class="ic-panel-section" aria-labelledby="setup-details-heading">
                <h3 id="setup-details-heading" class="ps-panel-head">
                    Details
                    <span v-if="panel.profile_shared_at" class="wd-hint"
                        >Shared {{ dateOnly(panel.profile_shared_at) }}</span
                    >
                </h3>
                <dl v-if="panel.profile" class="ic-facts">
                    <div>
                        <dt>Business name</dt>
                        <dd>{{ panel.profile.business_name }}</dd>
                    </div>
                    <div v-if="panel.profile.contact_name">
                        <dt>Contact person</dt>
                        <dd>{{ panel.profile.contact_name }}</dd>
                    </div>
                    <div v-if="panel.profile.phone">
                        <dt>Phone</dt>
                        <dd>{{ panel.profile.phone }}</dd>
                    </div>
                    <div v-if="panel.profile.email">
                        <dt>Email</dt>
                        <dd>{{ panel.profile.email }}</dd>
                    </div>
                    <div v-if="panel.profile.street || panel.profile.city">
                        <dt>Mailing address</dt>
                        <dd>
                            {{
                                [
                                    panel.profile.street,
                                    panel.profile.city,
                                    [panel.profile.region, panel.profile.postal_code].filter(Boolean).join(' '),
                                    panel.profile.country,
                                ]
                                    .filter(Boolean)
                                    .join(', ')
                            }}
                        </dd>
                    </div>
                </dl>
                <p v-else class="wd-hint">{{ panel.partner_name }} has not shared their details yet.</p>
            </section>

            <section class="ic-panel-section" aria-labelledby="setup-contract-heading">
                <h3 id="setup-contract-heading" class="ps-panel-head">
                    Contract
                    <StatusBadge
                        :label="contractStatuses[panel.contract].label"
                        :tone="contractStatuses[panel.contract].tone"
                    />
                </h3>
                <ul class="ps-files">
                    <li v-if="panel.template" class="ps-file">
                        <FileText :size="20" aria-hidden="true" />
                        <span class="ps-file-body"
                            ><strong>{{ panel.template.name }} · v{{ panel.template.version }}</strong
                            ><span class="wd-hint">Your template · {{ fileSize(panel.template.size) }}</span></span
                        >
                        <DownloadLink
                            :href="fileHref('template', panel.template.id)"
                            :file-name="`${panel.template.name} v${panel.template.version}`"
                        />
                    </li>
                    <li
                        v-for="submission in panel.submissions.filter((s) => s.state !== 'superseded').slice(0, 1)"
                        :key="submission.id"
                        class="ps-file"
                    >
                        <FileText :size="20" aria-hidden="true" />
                        <span class="ps-file-body"
                            ><strong>{{ submission.name }}</strong
                            ><span class="wd-hint"
                                >Signed copy · {{ fileSize(submission.size) }} · uploaded
                                {{ dateOnly(submission.created_at) }}</span
                            ><StatusBadge
                                v-if="submission.scan_state === 'unscanned'"
                                label="Unscanned (staging only)"
                                tone="neutral" /><StatusBadge
                                v-else-if="submission.scan_state === 'pending'"
                                label="Waiting for security scan"
                                tone="warning"
                        /></span>
                        <DownloadLink :href="fileHref('submission', submission.id)" :file-name="submission.name" />
                    </li>
                </ul>
                <p v-if="!panel.template" class="wd-hint">
                    Upload a contract template so {{ panel.partner_name }} can sign it.
                </p>
                <p v-else-if="panel.contract === 'awaiting'" class="wd-hint">
                    Waiting for {{ panel.partner_name }} to upload a signed copy.
                </p>
                <p v-else-if="panel.contract === 'changes_requested'" class="wd-hint">
                    You asked for a new copy: “{{ current()?.reason }}”
                </p>
                <p v-if="decision.errors.version" class="wd-field-error" role="alert">{{ decision.errors.version }}</p>
                <p v-if="decisionErrors.decision" class="wd-field-error" role="alert">
                    {{ decisionErrors.decision }}
                </p>
                <div v-if="canManage && panel.contract === 'submitted' && panel.active" class="ps-actions">
                    <Button
                        type="button"
                        class="wd-button wd-button-primary"
                        :disabled="decision.processing"
                        @click="accept"
                        >Accept contract…</Button
                    >
                    <Button
                        type="button"
                        class="wd-button wd-button-secondary"
                        :disabled="decision.processing"
                        @click="openRequest"
                        >Request a new copy…</Button
                    >
                </div>
            </section>

            <section class="ic-panel-section" aria-labelledby="setup-payout-heading">
                <h3 id="setup-payout-heading" class="ps-panel-head">
                    Payout method
                    <StatusBadge v-if="panel.payout?.preferred" label="Preferred" tone="neutral" />
                </h3>
                <template v-if="panel.payout">
                    <dl class="ic-facts">
                        <div>
                            <dt>Method</dt>
                            <dd>{{ payoutKinds[panel.payout.kind] }}</dd>
                        </div>
                        <div v-if="panel.payout.kind === 'bank'">
                            <dt>Bank</dt>
                            <dd>{{ [panel.payout.bank_name, panel.payout.branch].filter(Boolean).join(' · ') }}</dd>
                        </div>
                        <div>
                            <dt>
                                {{
                                    panel.payout.kind === 'gcash' || panel.payout.kind === 'maya'
                                        ? 'Registered name'
                                        : 'Account name'
                                }}
                            </dt>
                            <dd>{{ panel.payout.holder_name }}</dd>
                        </div>
                        <div>
                            <dt>
                                {{
                                    panel.payout.kind === 'bank'
                                        ? 'Account number'
                                        : panel.payout.kind === 'paypal'
                                          ? 'PayPal email'
                                          : 'Mobile number'
                                }}
                            </dt>
                            <dd>
                                <span class="ps-masked">{{ revealed ? revealed.value : panel.payout.masked }}</span>
                                <button
                                    v-if="canManage && payoutAvailable && !revealed"
                                    type="button"
                                    class="wd-link ps-inline"
                                    @click="openReveal"
                                >
                                    <Eye :size="14" aria-hidden="true" />Reveal…
                                </button>
                                <button
                                    v-else-if="revealed"
                                    type="button"
                                    class="wd-link ps-inline"
                                    @click="revealed = null"
                                >
                                    <EyeOff :size="14" aria-hidden="true" />Hide
                                </button>
                            </dd>
                        </div>
                    </dl>
                    <p v-if="revealed" class="wd-hint" role="status">
                        Shown to you until you close this panel. This view is logged.
                    </p>
                    <div v-if="panel.payout.changed_at && !panel.payout.acknowledged" class="ps-warning" role="status">
                        <TriangleAlert :size="16" aria-hidden="true" />
                        <div>
                            <strong
                                >Changed on {{ dateOnly(panel.payout.changed_at) }} — confirm with
                                {{ panel.partner_name }} before paying.</strong
                            >
                            <p>
                                Previously {{ panel.payout.previous_masked }}. Confirm the change by phone or in person.
                            </p>
                            <button
                                v-if="canManage"
                                type="button"
                                class="wd-link ps-inline"
                                :disabled="acknowledging.processing"
                                @click="acknowledge"
                            >
                                I confirmed this change…
                            </button>
                        </div>
                    </div>
                </template>
                <p v-else class="wd-hint">
                    {{
                        panel.active
                            ? `${panel.partner_name} has not shared a payout method yet.`
                            : 'Payout details are not available after the relationship ends.'
                    }}
                </p>
            </section>

            <section v-if="panel.history.length" class="ic-panel-section" aria-labelledby="setup-history-heading">
                <h3 id="setup-history-heading">History</h3>
                <ul class="ic-timeline">
                    <li v-for="item in panel.history" :key="item.at + item.text">
                        <span
                            >{{ item.text }}
                            <time :datetime="item.at" :title="dateTime(item.at)">{{ dateOnly(item.at) }}</time></span
                        >
                    </li>
                </ul>
            </section>
        </div>
    </dialog>

    <FormDialog
        v-if="canManage"
        id="request-copy"
        ref="requestDialog"
        title="Request a new signed copy?"
        :description="`${panel.partner_name} · ${panel.template?.name ?? 'contract'}`"
        submit-label="Request new copy"
        :processing="decision.processing"
        :errors="decision.errors"
        @submit="sendRequest"
    >
        <p class="wd-hint">
            {{ panel.partner_name }} sees your reason and uploads a new signed PDF. The current copy stays in the
            history.
        </p>
        <FieldGroup
            id="request-reason"
            label="Reason"
            :error="decision.errors.reason"
            v-slot="{ id, describedby, invalid }"
        >
            <textarea
                :id="id"
                v-model="decision.reason"
                rows="3"
                maxlength="500"
                :aria-describedby="describedby"
                :aria-invalid="invalid"
            ></textarea>
        </FieldGroup>
    </FormDialog>
    <FormDialog
        v-if="canManage && panel.payout"
        id="reveal-payout"
        ref="revealDialog"
        title="Reveal payout method?"
        :description="`${panel.partner_name} · ${panel.payout.masked}`"
        submit-label="Reveal"
        :processing="reveal.processing"
        :errors="reveal.errors"
        @submit="sendReveal"
    >
        <p class="wd-hint">
            The full value is shown to you until you close the panel. This view is logged with your name and the time.
        </p>
        <FormField
            id="reveal-password"
            v-model="reveal.password"
            type="password"
            label="Confirm your password"
            autocomplete="current-password"
            :error="reveal.errors.password"
        />
    </FormDialog>
</template>
