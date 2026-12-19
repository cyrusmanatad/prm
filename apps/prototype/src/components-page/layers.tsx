import { Button } from '@weavdash/ui/button';
import {
    Dialog,
    DialogBody,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@weavdash/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@weavdash/ui/dropdown-menu';
import { Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import {
    Sheet,
    SheetBody,
    SheetClose,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from '@weavdash/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '@weavdash/ui/tooltip';
import { Archive, Bell, ChevronDown, Copy, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Group, Section } from './section';

export function Layers() {
    return (
        <Section
            id="layers"
            title="Menus, dialogs and sheets"
            text="These float above the page, so they are the only parts with a shadow. Escape closes each one and returns you to where you were."
        >
            <Group title="Menu" note="Actions, or one choice from a few.">
                <div className="flex flex-wrap gap-3">
                    <ActionsMenu />
                    <SortMenu />
                </div>
            </Group>
            <Group title="Dialog" note="For a decision. The title and the actions stay in place when the text is long.">
                <div className="flex flex-wrap gap-3">
                    <RemoveDialog />
                    <TermsDialog />
                </div>
            </Group>
            <Group
                title="Sheet"
                note="For a short edit beside the page. On a phone it fills the screen or rises from below."
            >
                <div className="flex flex-wrap gap-3">
                    <ReminderSheet />
                    <ShareSheet />
                </div>
            </Group>
            <Group title="Tooltip" note="Names an icon for a mouse or keyboard. Touch screens do not show it.">
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button variant="secondary" size="icon" aria-label="Remind me">
                            <Bell aria-hidden="true" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Remind me</TooltipContent>
                </Tooltip>
            </Group>
        </Section>
    );
}

/** Two of the items open a layer, which then has no trigger of its own: the focus goes back to the menu's button. */
function ActionsMenu() {
    const [layer, setLayer] = useState<'remove' | 'remind' | null>(null);
    const close = () => setLayer(null);
    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="secondary">
                        Lead actions
                        <ChevronDown aria-hidden="true" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                    <DropdownMenuItem>
                        <Pencil aria-hidden="true" />
                        Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                        <Copy aria-hidden="true" />
                        Copy link
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setLayer('remind')}>
                        <Bell aria-hidden="true" />
                        Set a reminder
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled>
                        <Archive aria-hidden="true" />
                        Archive
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="danger" onSelect={() => setLayer('remove')}>
                        <Trash2 aria-hidden="true" />
                        Remove lead
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <Dialog open={layer === 'remove'} onOpenChange={close}>
                <RemoveContent />
            </Dialog>
            <Sheet open={layer === 'remind'} onOpenChange={close}>
                <ReminderContent />
            </Sheet>
        </>
    );
}

const ORDERS = { due: 'Next step due', recent: 'Last message', name: 'Name' };

function SortMenu() {
    const [order, setOrder] = useState('due');
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost">
                    Sort: {ORDERS[order as keyof typeof ORDERS]}
                    <ChevronDown aria-hidden="true" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
                <DropdownMenuLabel>Sort leads by</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={order} onValueChange={setOrder}>
                    {Object.entries(ORDERS).map(([value, label]) => (
                        <DropdownMenuRadioItem key={value} value={value}>
                            {label}
                        </DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function RemoveDialog() {
    return (
        <Dialog>
            <DialogTrigger asChild>
                <Button variant="secondary">Remove lead</Button>
            </DialogTrigger>
            <RemoveContent />
        </Dialog>
    );
}

function RemoveContent() {
    return (
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Remove Fern & Field?</DialogTitle>
                <DialogDescription>
                    The lead, its 4 notes and its reminder are deleted. This cannot be undone.
                </DialogDescription>
            </DialogHeader>
            <DialogFooter>
                <DialogClose asChild>
                    <Button variant="secondary">Cancel</Button>
                </DialogClose>
                <DialogClose asChild>
                    <Button variant="danger">Remove lead</Button>
                </DialogClose>
            </DialogFooter>
        </DialogContent>
    );
}

const TERMS = [
    ['What you make', 'Three recipe videos of 60 to 90 seconds, and six photographs for the Harbour Lane shop.'],
    ['When', 'The first video by 12 March. The others follow two and four weeks later.'],
    ['Review', 'Harbour Lane answers within five working days and may ask for one round of changes to each video.'],
    ['Where it is shown', 'On your channels, and in the Harbour Lane shop and newsletter for twelve months.'],
    ['Payment', '€3,200.00 in two parts: half when both sides agree, half when the last video is online.'],
    ['Other coffee brands', 'You show no other coffee brand from the first video until 30 days after the last one.'],
    ['Labels', 'Each video and each post says that it was paid for, in words and at the start.'],
    ['If plans change', 'Either side may end this in writing. Work that is finished by then is paid.'],
] as const;

/** Text only, so the part that scrolls takes the focus itself. */
function TermsDialog() {
    return (
        <Dialog>
            <DialogTrigger asChild>
                <Button variant="secondary">Read the agreement</Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Agreement with Harbour Lane Coffee</DialogTitle>
                    <DialogDescription>Draft 2, sent by Tomas on 18 February.</DialogDescription>
                </DialogHeader>
                <DialogBody tabIndex={0} role="region" aria-label="Text of the agreement">
                    <dl className="flex flex-col gap-4 text-sm">
                        {TERMS.map(([name, text]) => (
                            <div key={name}>
                                <dt className="font-semibold">{name}</dt>
                                <dd className="mt-0.5 text-foreground-soft">{text}</dd>
                            </div>
                        ))}
                    </dl>
                </DialogBody>
                <DialogFooter>
                    <DialogClose asChild>
                        <Button variant="secondary">Ask for a change</Button>
                    </DialogClose>
                    <DialogClose asChild>
                        <Button>Accept the draft</Button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function ReminderSheet() {
    return (
        <Sheet>
            <SheetTrigger asChild>
                <Button variant="secondary">Set a reminder</Button>
            </SheetTrigger>
            <ReminderContent />
        </Sheet>
    );
}

function ReminderContent() {
    return (
        <SheetContent>
            <SheetHeader>
                <SheetTitle>Set a reminder</SheetTitle>
                <SheetDescription>Fern & Field</SheetDescription>
            </SheetHeader>
            <SheetBody className="flex flex-col gap-5">
                <Field label="What to do">
                    <Input defaultValue="Send dates for March" autoComplete="off" />
                </Field>
                <Field label="On">
                    <Input type="date" defaultValue="2027-03-04" />
                </Field>
            </SheetBody>
            <SheetFooter>
                <SheetClose asChild>
                    <Button variant="secondary">Cancel</Button>
                </SheetClose>
                <SheetClose asChild>
                    <Button>Save reminder</Button>
                </SheetClose>
            </SheetFooter>
        </SheetContent>
    );
}

function ShareSheet() {
    return (
        <Sheet>
            <SheetTrigger asChild>
                <Button variant="secondary">Open from below</Button>
            </SheetTrigger>
            <SheetContent side="bottom">
                <SheetHeader className="border-b-0">
                    <SheetTitle>Share your media kit</SheetTitle>
                    <SheetDescription>Anyone with the link can read it.</SheetDescription>
                </SheetHeader>
                <SheetBody className="pt-0">
                    <SheetClose asChild>
                        <Button className="w-full">
                            <Copy aria-hidden="true" />
                            Copy link
                        </Button>
                    </SheetClose>
                </SheetBody>
            </SheetContent>
        </Sheet>
    );
}
