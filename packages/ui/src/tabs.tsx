'use client';

import * as Primitive from '@radix-ui/react-tabs';
import { useLayoutEffect, useRef, type ComponentProps } from 'react';
import { cn } from './cn';

/** Views of one thing, on one page. If each view has its own address, use links in a `<nav>` instead. */
export const Tabs = Primitive.Root;

/** Needs an `aria-label`. If the tabs do not fit, they scroll sideways, and the current one starts in view. */
export function TabsList({ className, ...props }: ComponentProps<typeof Primitive.List>) {
    const list = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const current = list.current?.querySelector<HTMLElement>('[data-state="active"]');
        if (!list.current || !current) return;
        // Not scrollIntoView, which would move the page as well.
        const hidden = current.offsetLeft + current.offsetWidth - list.current.clientWidth;
        if (hidden > 0) list.current.scrollLeft = hidden;
    }, []);
    return (
        <Primitive.List
            ref={list}
            className={cn(
                'relative flex gap-5 overflow-x-auto border-b border-border [scrollbar-width:thin]',
                className,
            )}
            {...props}
        />
    );
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof Primitive.Trigger>) {
    return (
        <Primitive.Trigger
            className={cn(
                'inline-flex min-h-control min-w-control shrink-0 items-center justify-center gap-2 px-0.5 text-sm font-semibold whitespace-nowrap text-foreground-soft -outline-offset-2 transition-colors',
                'hover:text-primary disabled:cursor-not-allowed disabled:text-foreground-muted',
                // Padding, not a transparent border: forced colours would draw that under every tab.
                'data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-primary data-[state=inactive]:pb-0.5',
                className,
            )}
            {...props}
        />
    );
}

export function TabsContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
    return <Primitive.Content className={cn('pt-5', className)} {...props} />;
}
