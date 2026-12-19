'use client';

import * as Primitive from '@radix-ui/react-tooltip';
import type { ComponentProps } from 'react';
import { cn } from './cn';

/** Put one around the app. */
export const TooltipProvider = Primitive.Provider;
export const Tooltip = Primitive.Root;
export const TooltipTrigger = Primitive.Trigger;

/** A short hint on hover and focus. Touch screens never show it, so it must not be the only place for a fact. */
export function TooltipContent({ className, sideOffset = 6, ...props }: ComponentProps<typeof Primitive.Content>) {
    return (
        <Primitive.Portal>
            <Primitive.Content
                sideOffset={sideOffset}
                collisionPadding={16}
                className={cn(
                    // The border shows only in forced colours, which remove the background.
                    'z-50 max-w-64 rounded-sm border border-transparent bg-foreground px-2.5 py-1.5 text-xs font-medium text-background shadow-float',
                    'animate-fade-in',
                    className,
                )}
                {...props}
            />
        </Primitive.Portal>
    );
}
