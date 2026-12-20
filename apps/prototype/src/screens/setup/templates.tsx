import { Field } from '@weavdash/ui/field';
import { Select, SelectItem } from '@weavdash/ui/select';
import { useState } from 'react';
import type { Desk } from '../programme/desk';
import { onDay } from '../programme/model';
import { AskDialog, EmptyRow, focusOn, notDone, PageHead, PickFile, Quiet, Section } from '../programme/parts';
import type { ContractTemplate, Partnership } from '../programme/types';
import { count } from '../shared/format';
import { FileRow } from './brand-setup';

interface Upload {
    partner: Partnership | null;
    file: { name: string; size: number };
}

/** The agreements that partners sign: one for everyone, and others for partners on different terms. */
export function ContractTemplates({ desk, brand }: { desk: Desk; brand: string }) {
    const { programme, act, now } = desk;
    const [upload, setUpload] = useState<Upload | null>(null);
    const [asking, setAsking] = useState(false);
    const [chosen, setChosen] = useState('');
    const all = programme.templates.filter((row) => row.brand_id === brand);
    const [latest, ...earlier] = all.filter((row) => !row.partnership_id);
    const special = all.filter(
        (row, index) =>
            row.partnership_id &&
            all.findIndex(({ partnership_id }) => partnership_id === row.partnership_id) === index,
    );
    const partners = programme.partnerships
        .filter((row) => row.brand_id === brand)
        .sort((a, b) => a.creator_name.localeCompare(b.creator_name));
    const partner = partners.find(({ id }) => id === chosen) ?? null;
    const nameOf = (id: string | null) =>
        [...programme.partnerships, ...programme.former].find((row) => row.id === id)?.creator_name ??
        'A former partner';
    const signed = ({ id }: ContractTemplate) =>
        programme.setups.flatMap(({ submissions }) => submissions).filter(({ template_id }) => template_id === id)
            .length;
    const about = (row: ContractTemplate) =>
        `Version ${row.version}, added ${onDay(row.created_at, now)}. ${count(signed(row), 'signed copy', 'signed copies')}.`;
    const ask = (next: Upload) => {
        setUpload(next);
        setAsking(true);
    };
    const title = upload?.partner ? 'templates-partner' : 'templates-default';
    const whose = upload?.partner ? upload.partner.creator_name : 'every partner without an agreement of their own';

    return (
        <>
            <PageHead title="Contract templates">
                Partners download the agreement, sign it outside WeavDash and upload the signed PDF for you to check.
            </PageHead>
            <div className="flex flex-col gap-10">
                <Section title="For every partner" id="templates-default">
                    <div className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-5 sm:p-6">
                        {latest ? (
                            <FileRow file={latest} desk={desk}>
                                {about(latest)}
                            </FileRow>
                        ) : (
                            <p className="text-sm">
                                No template yet. Until you add one, no partner can finish the setup.
                            </p>
                        )}
                        {act ? (
                            <PickFile
                                label={latest ? 'Upload a new version' : 'Upload a template'}
                                field="Template for every partner as a PDF"
                                hint="A PDF of at most 10 MB. You confirm it before partners get it."
                                variant={latest ? 'secondary' : 'primary'}
                                onPick={(file) => ask({ partner: null, file })}
                            />
                        ) : (
                            <Quiet>An owner or admin uploads templates.</Quiet>
                        )}
                        {earlier.length > 0 && (
                            <div className="border-t border-border pt-5">
                                <h3 className="mb-3 font-sans text-sm text-foreground-soft">Earlier versions</h3>
                                <div className="flex flex-col gap-4">
                                    {earlier.map((row) => (
                                        <FileRow key={row.id} file={row} desk={desk}>
                                            {about(row)}
                                        </FileRow>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </Section>
                <Section title="For one partner" id="templates-partner">
                    <p className="mb-3 max-w-2xl text-sm text-foreground-soft">
                        For a partner on different terms. It replaces the template for everyone.
                    </p>
                    {special.length ? (
                        <ul
                            aria-label="Templates for one partner"
                            className="divide-y divide-border rounded-lg border border-border bg-surface"
                        >
                            {special.map((row) => (
                                <li key={row.id} className="px-5 py-4 sm:px-6">
                                    <p className="mb-1 text-sm font-semibold">{nameOf(row.partnership_id)}</p>
                                    <FileRow file={row} desk={desk}>
                                        {about(row)}
                                    </FileRow>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyRow>Nobody has one. Every partner signs the template above.</EmptyRow>
                    )}
                    {act && partners.length > 0 && (
                        <div className="mt-4 flex flex-col gap-3">
                            <Field label="Partner" className="sm:max-w-80">
                                <Select placeholder="Choose a partner" value={chosen} onValueChange={setChosen}>
                                    {partners.map((row) => (
                                        <SelectItem key={row.id} value={row.id}>
                                            {row.creator_name}
                                        </SelectItem>
                                    ))}
                                </Select>
                            </Field>
                            {partner && (
                                <PickFile
                                    label={`Upload for ${partner.creator_name}`}
                                    field={`Template for ${partner.creator_name} as a PDF`}
                                    hint="A PDF of at most 10 MB. You confirm it before they get it."
                                    variant="secondary"
                                    onPick={(file) => ask({ partner, file })}
                                />
                            )}
                        </div>
                    )}
                </Section>
            </div>
            <AskDialog
                open={asking}
                onOpenChange={setAsking}
                title={`Use “${upload?.file.name ?? ''}” from now on?`}
                description={`It is the agreement for ${whose}. Contracts that are signed already keep the version they were signed against.`}
                action="Use this template"
                onConfirm={async () => {
                    const outcome = await act!.uploadTemplate(upload!.partner?.id ?? null, upload!.file);
                    if (outcome.ok) {
                        desk.say(`“${upload!.file.name}” is the agreement for ${whose}.`);
                        setChosen('');
                    }
                    return notDone(outcome, 'Not uploaded');
                }}
                onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    focusOn(title);
                }}
            />
        </>
    );
}
