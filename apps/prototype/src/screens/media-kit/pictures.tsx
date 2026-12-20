import { Button } from '@weavdash/ui/button';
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
import { Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Notice } from '@weavdash/ui/notice';
import { Status } from '@weavdash/ui/status';
import { Ellipsis, ImagePlus } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { showMessage } from '../../app/messages';
import { afterDraw } from '../../app/save';
import { notDone } from '../../app/use-areas';
import type { Outcome } from '../leads/types';
import { checkImage, type KitWords } from './model';
import { Picture } from './scenes';
import { IMAGE_LIMIT, type KitDesk, type KitImage } from './types';

export type ImageDesk = Pick<KitDesk, 'addImage' | 'updateImage' | 'moveImage' | 'removeImage'>;

const NO_ANSWER = { title: 'Not changed', text: 'WeavDash did not answer. Try again.' };

/** The pictures of the kit. Each change is saved at once, apart from the rest of the form. */
export function Pictures({
    images,
    saved,
    onPage,
    words,
    desk,
}: {
    images: KitImage[];
    /** Pictures need a kit that was saved once. */
    saved: boolean;
    /** Visitors see them now. */
    onPage: boolean;
    words: KitWords;
    desk: ImageDesk;
}) {
    const [editing, setEditing] = useState<KitImage | 'new' | null>(null);
    const [removing, setRemoving] = useState<KitImage | null>(null);
    const removed = useRef(false);
    if (!saved)
        return <p className="text-sm text-foreground-muted">Save your {words.one} once. Then you can add pictures.</p>;
    const latest = (image: KitImage) => images.find(({ id }) => id === image.id)?.version ?? 0;
    const move = async (image: KitImage, by: -1 | 1) => {
        const outcome = await desk.moveImage(image.id, image.version, by);
        afterDraw(() => document.querySelector<HTMLElement>(`[data-picture="${image.id}"] button`)?.focus());
        if (outcome.ok)
            showMessage({ kind: 'done', title: by < 0 ? 'Moved one place forward.' : 'Moved one place back.' });
        else if (outcome.problem === 'conflict')
            showMessage({
                kind: 'conflict',
                title: 'Not moved',
                text: 'Someone else changed this picture first. You see the latest now.',
            });
        else
            showMessage({
                kind: 'error',
                ...NO_ANSWER,
                action: { label: 'Try again', run: () => void move(image, by) },
            });
    };
    return (
        <>
            <p className="mb-4 text-sm text-foreground-muted">
                Pictures are saved at once, without the button below.{' '}
                {onPage ? 'Visitors see each change straight away.' : 'Nobody sees them until the page is public.'}
            </p>
            <ul className="mb-3 grid grid-cols-2 gap-x-3 gap-y-4 @md:grid-cols-3">
                {images.map((image, index) => (
                    <li key={image.id} data-picture={image.id} className="relative min-w-0">
                        <Picture
                            source={image.source}
                            alt={image.alt}
                            className="aspect-4/3 w-full rounded-md object-cover"
                        />
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="secondary"
                                    size="icon"
                                    aria-label={`Change picture ${index + 1}: ${image.alt}`}
                                    className="absolute top-1.5 right-1.5"
                                >
                                    <Ellipsis aria-hidden="true" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onSelect={() => setEditing(image)}>Edit the text</DropdownMenuItem>
                                {index > 0 && (
                                    <DropdownMenuItem onSelect={() => void move(image, -1)}>
                                        Move forward
                                    </DropdownMenuItem>
                                )}
                                {index < images.length - 1 && (
                                    <DropdownMenuItem onSelect={() => void move(image, 1)}>Move back</DropdownMenuItem>
                                )}
                                <DropdownMenuItem variant="danger" onSelect={() => setRemoving(image)}>
                                    Remove
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <p className="mt-1.5 text-sm wrap-anywhere text-foreground-soft">
                            {image.scan_state === 'pending'
                                ? 'Being checked. Not public yet.'
                                : image.caption || 'No caption'}
                        </p>
                    </li>
                ))}
            </ul>
            {images.length < IMAGE_LIMIT ? (
                <Button variant="ghost" data-add-picture="" className="-ml-4" onClick={() => setEditing('new')}>
                    <ImagePlus aria-hidden="true" />
                    Add a picture
                </Button>
            ) : (
                <p className="text-sm text-foreground-muted">There is room for {IMAGE_LIMIT} pictures.</p>
            )}
            <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
                <DialogContent
                    onInteractOutside={(event) => event.preventDefault()}
                    onCloseAutoFocus={(event) => {
                        // It was opened from a menu that is gone.
                        event.preventDefault();
                        const back = editing && editing !== 'new' ? `[data-picture="${editing.id}"] button` : null;
                        document.querySelector<HTMLElement>(back ?? '[data-add-picture]')?.focus();
                    }}
                >
                    {editing && (
                        <PictureForm
                            image={editing === 'new' ? null : (images.find(({ id }) => id === editing.id) ?? editing)}
                            present={images.length}
                            onSave={(input, version) =>
                                editing === 'new' ? desk.addImage(input) : desk.updateImage(editing.id, version, input)
                            }
                            onClose={() => setEditing(null)}
                        />
                    )}
                </DialogContent>
            </Dialog>
            <ConfirmDialog
                open={removing !== null}
                onOpenChange={(open) => !open && setRemoving(null)}
                title="Remove this picture?"
                description={`“${removing?.alt ?? ''}” is deleted from WeavDash.${onPage ? ' It disappears from the public page straight away.' : ''} This cannot be undone.`}
                action="Remove picture"
                onConfirm={async () => {
                    const outcome = await desk.removeImage(removing!.id, latest(removing!));
                    if (!outcome.ok) return notDone('The picture was not removed.', outcome);
                    removed.current = true;
                    showMessage({ kind: 'done', title: 'The picture is removed.' });
                    return undefined;
                }}
                onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    const back = removed.current ? null : `[data-picture="${removing?.id}"] button`;
                    removed.current = false;
                    document.querySelector<HTMLElement>(back ?? '[data-add-picture]')?.focus();
                }}
            />
        </>
    );
}

const read = (file: File) =>
    new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error('The file could not be read.'));
        reader.readAsDataURL(file);
    });

function PictureForm({
    image,
    present,
    onSave,
    onClose,
}: {
    image: KitImage | null;
    present: number;
    onSave: (input: Pick<KitImage, 'alt' | 'caption' | 'source'>, version: number) => Promise<Outcome>;
    onClose: () => void;
}) {
    const id = useId();
    const [source, setSource] = useState(image?.source ?? '');
    const [alt, setAlt] = useState(image?.alt ?? '');
    const [caption, setCaption] = useState(image?.caption ?? '');
    const [version, setVersion] = useState(image?.version ?? 0);
    const [errors, setErrors] = useState<{ file?: string; alt?: string; caption?: string }>({});
    const [problem, setProblem] = useState<{ kind: 'error' | 'conflict'; text: string }>();
    const [pending, setPending] = useState(false);
    const busy = useRef(false);

    async function choose(file?: File) {
        if (!file) return;
        const wrong = checkImage(file, present);
        const content = wrong ? '' : await read(file).catch(() => '');
        setSource(content);
        setErrors((now) => ({
            ...now,
            file: wrong ?? (content ? undefined : 'The browser could not read this file.'),
        }));
    }
    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy.current) return;
        const found = {
            file: source ? undefined : (errors.file ?? 'Choose a picture.'),
            alt: !alt.trim()
                ? 'Describe the picture for people who cannot see it.'
                : alt.length > 160
                  ? 'Use 160 characters or fewer.'
                  : undefined,
            caption: caption.length > 200 ? 'Use 200 characters or fewer.' : undefined,
        };
        setErrors(found);
        const first = (['file', 'alt', 'caption'] as const).find((key) => found[key]);
        if (first) {
            document.getElementById(`${id}-${first}`)?.focus();
            return;
        }
        busy.current = true;
        setPending(true);
        setProblem(undefined);
        const outcome = await onSave({ source, alt: alt.trim(), caption: caption.trim() }, version);
        busy.current = false;
        setPending(false);
        if (outcome.ok) {
            showMessage({
                kind: 'done',
                title: image ? 'The text is changed.' : 'The picture is added.',
                text: image ? undefined : 'It is being checked, which takes a moment.',
            });
            onClose();
        } else if (outcome.problem === 'conflict') setProblem({ kind: 'conflict', text: '' });
        else
            setProblem({
                kind: 'error',
                text:
                    outcome.problem === 'refused'
                        ? outcome.message
                        : 'WeavDash did not answer. What you typed is still here; try again.',
            });
    }
    // Saving again then replaces the version that the notice shows.
    if (problem?.kind === 'conflict' && image && image.version !== version) setVersion(image.version);

    return (
        <form noValidate onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-col gap-6">
            <DialogHeader>
                <DialogTitle>{image ? 'Edit the text of this picture' : 'Add a picture'}</DialogTitle>
                <DialogDescription>
                    {image
                        ? 'To show another picture, add that one and remove this.'
                        : 'WeavDash makes it smaller and removes the place where it was taken. Here it stays in your browser.'}
                </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
                {problem && (
                    <Notice kind={problem.kind} title="Not saved">
                        <p>
                            {problem.kind === 'conflict' && image
                                ? `Someone else saved first: “${image.alt}”, with the caption “${image.caption}”. Saving again replaces that.`
                                : problem.text}
                        </p>
                    </Notice>
                )}
                {source && <Picture source={source} alt="" className="max-h-52 w-full rounded-md object-contain" />}
                {!image && (
                    <Field id={`${id}-file`} label="File" required hint="JPEG or PNG, up to 5 MB." error={errors.file}>
                        <Input
                            type="file"
                            accept="image/jpeg,image/png"
                            onChange={(event) => void choose(event.target.files?.[0])}
                        />
                    </Field>
                )}
                <Field
                    id={`${id}-alt`}
                    label="What it shows"
                    required
                    hint="Read aloud to people who cannot see it."
                    error={errors.alt}
                >
                    <Input value={alt} onChange={(event) => setAlt(event.target.value)} />
                </Field>
                <Field id={`${id}-caption`} label="Caption" hint="Stands below the picture." error={errors.caption}>
                    <Input value={caption} onChange={(event) => setCaption(event.target.value)} />
                </Field>
                <Status>{pending ? 'Saving…' : ''}</Status>
            </DialogBody>
            <DialogFooter>
                <Button variant="secondary" disabled={pending} onClick={onClose}>
                    Cancel
                </Button>
                <Button type="submit" pending={pending}>
                    {image ? 'Save text' : 'Add picture'}
                </Button>
            </DialogFooter>
        </form>
    );
}
