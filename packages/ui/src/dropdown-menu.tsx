'use client';

import * as Primitive from '@radix-ui/react-dropdown-menu';
import { cva, type VariantProps } from 'class-variance-authority';
import { Check } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from './cn';

/** The page stays usable and readable behind a menu, unlike behind a dialog. */
export function DropdownMenu(props: ComponentProps<typeof Primitive.Root>) {
    return <Primitive.Root modal={false} {...props} />;
}
export const DropdownMenuTrigger = Primitive.Trigger;
export const DropdownMenuGroup = Primitive.Group;
export const DropdownMenuRadioGroup = Primitive.RadioGroup;

export function DropdownMenuContent({
    className,
    sideOffset = 6,
    align = 'start',
    ...props
}: ComponentProps<typeof Primitive.Content>) {
    return (
        <Primitive.Portal>
            <Primitive.Content
                sideOffset={sideOffset}
                align={align}
                collisionPadding={16}
                className={cn(
                    'z-50 max-h-(--radix-dropdown-menu-content-available-height) max-w-[calc(100vw-2rem)] min-w-52 overflow-y-auto',
                    'rounded-md border border-border bg-surface p-1 text-foreground shadow-float',
                    'data-[state=closed]:animate-fade-out data-[state=open]:animate-rise-in',
                    className,
                )}
                {...props}
            />
        </Primitive.Portal>
    );
}

const itemVariants = cva(
    [
        'relative flex min-h-control cursor-pointer items-center gap-2.5 rounded-sm px-3 py-1.5 text-sm font-medium -outline-offset-2 select-none',
        'data-disabled:cursor-not-allowed data-disabled:text-foreground-muted',
        '[&_svg]:size-4 [&_svg]:shrink-0',
    ],
    {
        variants: {
            variant: {
                default: 'data-highlighted:bg-primary-wash data-highlighted:text-primary',
                danger: 'text-danger data-highlighted:bg-danger-soft',
            },
        },
        defaultVariants: { variant: 'default' },
    },
);

/** One action. For a destination, use `asChild` with a link. */
export function DropdownMenuItem({
    variant,
    className,
    ...props
}: ComponentProps<typeof Primitive.Item> & VariantProps<typeof itemVariants>) {
    return <Primitive.Item className={cn(itemVariants({ variant }), className)} {...props} />;
}

/** One of several choices; the current one has a check mark. */
export function DropdownMenuRadioItem({ className, children, ...props }: ComponentProps<typeof Primitive.RadioItem>) {
    return (
        <Primitive.RadioItem className={cn(itemVariants(), 'pr-9', className)} {...props}>
            {children}
            <Primitive.ItemIndicator className="absolute right-3 text-primary">
                <Check aria-hidden="true" />
            </Primitive.ItemIndicator>
        </Primitive.RadioItem>
    );
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof Primitive.Label>) {
    return (
        <Primitive.Label
            className={cn('px-3 pt-2 pb-1 text-xs font-semibold text-foreground-muted', className)}
            {...props}
        />
    );
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof Primitive.Separator>) {
    return <Primitive.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />;
}
