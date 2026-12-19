import type { ComponentProps } from 'react';
import { cn } from './cn';
import { textClasses, valueClasses } from './control';

/** A text field. Put it in a `Field`, which adds the label, the hint and the error. */
export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
    return <input type={type} className={cn(valueClasses, textClasses, 'h-control', className)} {...props} />;
}
