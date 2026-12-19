import type { ComponentProps } from 'react';
import { cn } from './cn';
import { textClasses, valueClasses } from './control';

/** Text of several lines. It grows with the text, up to a limit, where the browser supports that. */
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
    return (
        <textarea
            className={cn(valueClasses, textClasses, 'field-sizing-content max-h-80 min-h-24 resize-y py-2', className)}
            {...props}
        />
    );
}
