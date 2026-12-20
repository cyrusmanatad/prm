import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { Checkbox } from '@weavdash/ui/checkbox';
import { cn } from '@weavdash/ui/cn';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@weavdash/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@weavdash/ui/dropdown-menu';
import { CheckboxField } from '@weavdash/ui/field';
import { Notice } from '@weavdash/ui/notice';
import { Status } from '@weavdash/ui/status';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@weavdash/ui/tabs';
import { Copy, Ellipsis, Eye, Monitor, Smartphone } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { AppLink } from '../../app/app-link';
import { showMessage } from '../../app/messages';
import { afterDraw } from '../../app/save';
import { notDone } from '../../app/use-areas';
import { useWide } from '../leads/use-wide';
import { count } from '../shared/format';
import { KitFields } from './fields';
import { ScaledKit } from './frame';
import { kitOf, starterLeft, visibleParts, type KitWords } from './model';
import { Pictures, type ImageDesk } from './pictures';
import type { Kit, KitContent, Presence } from './types';
import { useKitForm } from './use-kit-form';

const focusHeading = () => document.querySelector<HTMLElement>('#main h1')?.focus();
const list = (parts: string[]) => new Intl.ListFormat('en-GB').format(parts);

async function copyAddress(href: string) {
    const address = new URL(href, window.location.origin).href;
    try {
        await navigator.clipboard.writeText(address);
        showMessage({ kind: 'done', title: 'Link copied.' });
    } catch {
        showMessage({ kind: 'error', title: 'The browser did not copy it', text: `The address is ${address}` });
    }
}

/** The name of the page, whether it is public, and what came of it. */
export function KitHeader({
    words,
    kit,
    views,
    received,
    paused,
    publicHref,
    children,
}: {
    words: KitWords;
    kit: Kit | null;
    views: number;
    received: number;
    /** 20 enquiries arrived in 24 hours. */
    paused: boolean;
    publicHref: string;
    children?: ReactNode;
}) {
    return (
        <header className="mb-5">
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h1 tabIndex={-1} className="outline-none">
                            {words.One}
                        </h1>
                        {kit && (
                            <Badge variant={kit.published ? 'success' : 'neutral'}>
                                {kit.published ? 'Public' : 'Not public'}
                            </Badge>
                        )}
                    </div>
                    <p className="mt-1 max-w-prose text-foreground-soft">
                        {kit?.published
                            ? 'Anyone with the address can open it.'
                            : 'One page about your work. Only this workspace sees it until you publish it.'}
                        {views > 0 && ` Opened ${count(views, 'time')}.`}
                        {received > 0 && ` ${count(received, words.lead)} came in through the page and your links.`}
                    </p>
                    {paused && (
                        <p className="mt-1 text-sm text-warning">
                            The contact form is paused: 20 enquiries arrived in 24 hours.
                        </p>
                    )}
                </div>
                {kit?.published && (
                    <div className="flex flex-wrap items-center gap-2">
                        <Button asChild variant="secondary">
                            <AppLink href={publicHref}>
                                <Eye aria-hidden="true" />
                                Open the public page
                            </AppLink>
                        </Button>
                        <Button variant="secondary" onClick={() => void copyAddress(publicHref)}>
                            <Copy aria-hidden="true" />
                            Copy public link
                        </Button>
                        {children}
                    </div>
                )}
            </div>
        </header>
    );
}

/** Writes the page, with the page beside it as a visitor gets it. */
export function KitEditor({
    draftKey,
    presence: { kit, images, ...presence },
    words,
    start,
    publicHref,
    navigation,
    latest,
    onSave,
    imageDesk,
    paused,
}: {
    draftKey: string;
    presence: Presence;
    words: KitWords;
    /** What a first kit starts with. */
    start: KitContent;
    publicHref: string;
    navigation: ReactNode;
    /** What is saved at this moment, also straight after a refused save. */
    latest: () => Kit | null;
    onSave: Parameters<typeof useKitForm>[0]['onSave'];
    imageDesk: ImageDesk;
    paused: boolean;
}) {
    const state = useKitForm({ draftKey, kit, start, onSave });
    const { form, trouble, pending, dirty, check, save, takeIn } = state;
    const [publishing, setPublishing] = useState(false);
    /** The contact form was off when the question came up, so it offers to turn it on (D50). */
    const [offered, setOffered] = useState(false);
    const [unpublishing, setUnpublishing] = useState(false);
    const [left, setLeft] = useState<string[]>([]);
    const [phone, setPhone] = useState(false);
    const ended = useRef(false);
    const [ref, wide] = useWide(58);
    const published = kit?.published ?? false;
    const content = kitOf(form);

    /** Where the focus goes once the dialog is gone: its button can be gone as well. */
    const goTo = useRef<string>(undefined);
    const settle = () => {
        if (goTo.current) document.querySelector<HTMLElement>(goTo.current)?.focus();
        goTo.current = undefined;
    };

    async function run(publish: boolean) {
        const outcome = await save(publish);
        goTo.current = outcome.ok ? '#main h1' : '[data-kit-trouble]';
        if (outcome.ok) {
            showMessage({
                kind: 'done',
                title: !publish ? 'Saved.' : published ? 'The changes are public.' : `Your ${words.one} is public.`,
                text: publish ? undefined : 'The page is not public.',
            });
        } else {
            const now = latest();
            if (outcome.problem === 'conflict' && now) takeIn(now);
        }
        if (publish) setPublishing(false);
        else afterDraw(settle);
    }
    const ask = () => {
        if (!check()) return;
        const starter = starterLeft(content, words);
        setLeft(starter);
        if (starter.length) afterDraw(() => document.querySelector<HTMLElement>('[data-kit-trouble]')?.focus());
        else {
            setOffered(!published && !form.enquiries);
            setPublishing(true);
        }
    };
    const acceptEnquiries = (enquiries: boolean) => state.change((now) => ({ ...now, enquiries }));
    const cancel = () => {
        if (offered) acceptEnquiries(false);
        setPublishing(false);
    };
    const waiting = content.sections.portfolio.visible
        ? images.filter(({ scan_state }) => scan_state === 'pending').length
        : 0;
    const stillLeft = left.length > 0 ? starterLeft(content, words) : [];

    const fields = (
        <KitFields
            state={state}
            words={words}
            images={images}
            pictures={
                <Pictures
                    images={images}
                    saved={kit !== null}
                    onPage={published && kit!.sections.portfolio.visible}
                    words={words}
                    desk={imageDesk}
                />
            }
        />
    );
    const preview = (
        <Preview phone={phone} onPhone={setPhone} wide={wide}>
            <ScaledKit kit={content} images={images} words={words} width={phone || !wide ? 390 : 1120} />
        </Preview>
    );

    const bar = (
        <div
            data-save-bar=""
            className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-surface px-4 py-2.5 sm:mx-0 sm:rounded-lg sm:border sm:shadow-float md:bottom-4"
        >
            <p className="mr-auto text-sm text-foreground-soft">{dirty ? 'Not saved yet' : 'Saved'}</p>
            <Status>{pending ? 'Saving…' : ''}</Status>
            {dirty && kit && (
                <Button variant="ghost" disabled={pending} onClick={() => (state.reset(), setLeft([]), focusHeading())}>
                    Discard
                </Button>
            )}
            {published ? (
                <Button disabled={!dirty} onClick={ask}>
                    Publish changes
                </Button>
            ) : (
                <>
                    {dirty && (
                        <Button
                            variant="secondary"
                            pending={pending && !publishing}
                            onClick={() => check() && void run(false)}
                        >
                            Save
                        </Button>
                    )}
                    <Button onClick={ask}>Publish</Button>
                </>
            )}
        </div>
    );

    return (
        <div ref={ref}>
            <KitHeader words={words} kit={kit} {...presence} paused={paused} publicHref={publicHref}>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={`More for your ${words.one}`}>
                            <Ellipsis aria-hidden="true" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem variant="danger" onSelect={() => setUnpublishing(true)}>
                            Unpublish
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </KitHeader>
            {navigation}
            <div data-kit-trouble="" tabIndex={-1} className="outline-none">
                {trouble ? (
                    <Notice
                        kind={trouble.kind === 'conflict' ? 'conflict' : 'error'}
                        title={trouble.kind === 'conflict' ? 'Not saved: someone else changed it first' : 'Not saved'}
                        className="mb-5"
                    >
                        <p>
                            {trouble.kind === 'refused'
                                ? trouble.text
                                : trouble.kind === 'failed'
                                  ? 'WeavDash did not answer. What you typed is still here; try again.'
                                  : trouble.clashes.length
                                    ? `Their version is in the form now, but you both changed ${list(trouble.clashes)}. There you see yours, and saving again replaces theirs.`
                                    : 'Their changes and yours are both in the form now. Look them over and save again.'}
                        </p>
                    </Notice>
                ) : (
                    stillLeft.length > 0 && (
                        <Notice kind="error" title="Not ready to publish" className="mb-5">
                            <p>Replace the text in brackets first: {list(stillLeft)}.</p>
                        </Notice>
                    )
                )}
            </div>

            {wide ? (
                <div className="grid grid-cols-[minmax(0,26rem)_minmax(0,1fr)] items-start gap-6">
                    <div className="min-w-0">
                        {fields}
                        {bar}
                    </div>
                    {preview}
                </div>
            ) : (
                <Tabs defaultValue="edit">
                    <TabsList aria-label={words.One}>
                        <TabsTrigger value="edit">Edit</TabsTrigger>
                        <TabsTrigger value="preview">Preview</TabsTrigger>
                    </TabsList>
                    <TabsContent value="edit">{fields}</TabsContent>
                    <TabsContent value="preview">{preview}</TabsContent>
                    {bar}
                </Tabs>
            )}

            <Dialog open={publishing} onOpenChange={(open) => !open && !pending && cancel()}>
                <DialogContent
                    onCloseAutoFocus={(event) => {
                        if (!goTo.current) return;
                        event.preventDefault();
                        settle();
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>{published ? 'Publish your changes?' : `Publish your ${words.one}?`}</DialogTitle>
                        <DialogDescription>
                            {published
                                ? 'Visitors see them straight away. Anyone with the address can then read:'
                                : 'Anyone with the address can then read this, without an account:'}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody>
                        <ul className="list-disc pl-5">
                            {visibleParts(content, images, words).map((part) => (
                                <li key={part} className="py-0.5">
                                    {part}
                                </li>
                            ))}
                        </ul>
                        {waiting > 0 && (
                            <p className="mt-3 text-sm text-foreground-soft">
                                {count(waiting, 'picture')} {waiting === 1 ? 'is' : 'are'} still being checked and not
                                public yet. {waiting === 1 ? 'It appears' : 'They appear'} on the page after the check.
                            </p>
                        )}
                        {offered && (
                            <CheckboxField
                                label="Let visitors write to you"
                                hint={`Adds a contact form. What arrives becomes a ${words.lead} at once, and your email address stays private.`}
                                className="mt-5"
                            >
                                <Checkbox
                                    checked={form.enquiries}
                                    disabled={pending}
                                    onCheckedChange={(on) => acceptEnquiries(on === true)}
                                />
                            </CheckboxField>
                        )}
                        <p className="mt-5 border-t border-border pt-4">
                            By publishing, you agree that anyone with the address can see this. You can unpublish it at
                            any time.
                        </p>
                    </DialogBody>
                    <DialogFooter>
                        <Button variant="secondary" disabled={pending} onClick={cancel}>
                            Cancel
                        </Button>
                        <Button pending={pending} onClick={() => void run(true)}>
                            {published ? 'Publish changes' : 'Publish'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <ConfirmDialog
                open={unpublishing}
                onOpenChange={setUnpublishing}
                title={`Unpublish your ${words.one}?`}
                description={`Everyone with the address loses the page straight away${kit?.enquiries ? ', and its contact form closes' : ''}. Your text and pictures stay here, and you can publish it again at the same address. Your lead links keep working.`}
                action="Unpublish"
                onConfirm={async () => {
                    const outcome = await save(false, { saved: true });
                    if (!outcome.ok) {
                        const now = latest();
                        if (outcome.problem === 'conflict' && now) takeIn(now);
                        return notDone('It is still public.', outcome);
                    }
                    ended.current = true;
                    showMessage({ kind: 'done', title: `Your ${words.one} is no longer public.` });
                    return undefined;
                }}
                onCloseAutoFocus={(event) => {
                    if (!ended.current) return;
                    ended.current = false;
                    event.preventDefault();
                    focusHeading();
                }}
            />
        </div>
    );
}

/** The page as a visitor gets it, on a computer or on a phone. */
export function Preview({
    phone,
    wide,
    onPhone,
    children,
}: {
    phone: boolean;
    /** There is room to choose. On a phone the page is as wide as the phone. */
    wide: boolean;
    onPhone: (phone: boolean) => void;
    children: ReactNode;
}) {
    return (
        <section
            aria-label="Preview"
            className={cn(
                'flex min-w-0 flex-col overflow-hidden rounded-lg border border-border-control bg-sunken',
                wide && 'sticky top-[calc(var(--shell-top,0px)+4.5rem)] max-h-[calc(100dvh-var(--shell-top,0px)-6rem)]',
            )}
        >
            {wide && (
                <div className="flex items-center justify-between gap-3 border-b border-border bg-surface pr-1.5 pl-4">
                    <p className="text-sm text-foreground-soft">What a visitor sees</p>
                    <div role="group" aria-label="Screen" className="flex py-1">
                        {[
                            { label: 'Computer', on: !phone, Icon: Monitor },
                            { label: 'Phone', on: phone, Icon: Smartphone },
                        ].map(({ label, on, Icon }) => (
                            <button
                                key={label}
                                type="button"
                                aria-pressed={on}
                                onClick={() => onPhone(label === 'Phone')}
                                className={cn(
                                    'flex min-h-control items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-foreground-soft hover:bg-primary-wash',
                                    on && 'bg-primary-soft text-primary forced-colors:underline',
                                )}
                            >
                                <Icon aria-hidden="true" className="size-4" />
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <div
                tabIndex={0}
                role="region"
                aria-label="The page"
                className={cn(
                    'min-h-0 overflow-y-auto -outline-offset-2',
                    wide && phone && 'mx-auto w-[24.375rem] max-w-full',
                )}
            >
                {children}
            </div>
        </section>
    );
}
