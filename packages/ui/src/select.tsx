'use client';

import * as Primitive from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from './cn';
import { itemClasses, valueClasses } from './control';

type RootProps = ComponentProps<typeof Primitive.Root>;

const scrollButton = 'flex h-6 shrink-0 items-center justify-center text-foreground-muted';

/**
 * One choice from a list that is known in advance. Its children are `SelectItem`s. Typing goes to the next match. For
 * actions use `DropdownMenu`.
 *
 * `value`, `defaultValue`, `onValueChange`, `disabled` and `name` belong to the choice; everything else, such as `id`
 * and `className`, goes to the button that opens the list, so it can stand in a `Field`.
 */
export function Select({
    value,
    defaultValue,
    onValueChange,
    disabled,
    name,
    placeholder,
    className,
    children,
    ...props
}: Pick<RootProps, 'value' | 'defaultValue' | 'onValueChange' | 'disabled' | 'name' | 'children'> &
    Omit<
        ComponentProps<typeof Primitive.Trigger>,
        'value' | 'defaultValue' | 'disabled' | 'name' | 'children' | 'asChild'
    > & {
        /** Shown while nothing is chosen. */
        placeholder?: string;
    }) {
    return (
        <Primitive.Root {...{ value, defaultValue, onValueChange, disabled, name }}>
            <Primitive.Trigger
                className={cn(
                    valueClasses,
                    'flex min-h-control items-center justify-between gap-2 py-1.5 text-left wrap-anywhere data-placeholder:text-foreground-muted',
                    className,
                )}
                {...props}
            >
                <Primitive.Value placeholder={placeholder} />
                <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-foreground-muted" />
            </Primitive.Trigger>
            <Primitive.Portal>
                <Primitive.Content
                    position="popper"
                    sideOffset={6}
                    collisionPadding={16}
                    className={cn(
                        'z-50 max-h-[min(20rem,var(--radix-select-content-available-height))] max-w-[calc(100vw-2rem)] min-w-(--radix-select-trigger-width) overflow-hidden',
                        'rounded-md border border-border bg-surface text-foreground shadow-float',
                        'data-[state=closed]:animate-fade-out data-[state=open]:animate-rise-in',
                    )}
                >
                    {/* Radix hides the scrollbar, so these are the only sign that there is more. */}
                    <Primitive.ScrollUpButton className={scrollButton}>
                        <ChevronUp aria-hidden="true" className="size-4" />
                    </Primitive.ScrollUpButton>
                    <Primitive.Viewport className="p-1">{children}</Primitive.Viewport>
                    <Primitive.ScrollDownButton className={scrollButton}>
                        <ChevronDown aria-hidden="true" className="size-4" />
                    </Primitive.ScrollDownButton>
                </Primitive.Content>
            </Primitive.Portal>
        </Primitive.Root>
    );
}

/** One choice. The same content then stands in the button, so keep it to one line. */
export function SelectItem({ className, children, ...props }: ComponentProps<typeof Primitive.Item>) {
    return (
        <Primitive.Item
            className={cn(
                itemClasses,
                'pr-9 data-highlighted:bg-primary-wash data-highlighted:text-primary',
                className,
            )}
            {...props}
        >
            <Primitive.ItemText>{children}</Primitive.ItemText>
            <Primitive.ItemIndicator className="absolute right-3 text-primary">
                <Check aria-hidden="true" className="size-4" />
            </Primitive.ItemIndicator>
        </Primitive.Item>
    );
}
