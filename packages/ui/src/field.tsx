import * as Primitive from '@radix-ui/react-label';
import { CircleAlert } from 'lucide-react';
import { cloneElement, useId, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { cn } from './cn';

/** The name of a control. `Field` and `CheckboxField` bring their own. */
export function Label({ className, ...props }: ComponentProps<typeof Primitive.Root>) {
    return <Primitive.Root className={cn('text-sm font-semibold wrap-anywhere', className)} {...props} />;
}

/** What a field sets on its control. */
type ControlProps = {
    id?: string;
    'aria-describedby'?: string;
    'aria-invalid'?: boolean;
    'aria-required'?: boolean;
};

type FieldProps = {
    label: ReactNode;
    /** One `Input`, `Textarea` or `Select`; for `CheckboxField`, one `Checkbox`. */
    children: ReactElement<ControlProps>;
    /** Help that is there before anything goes wrong. */
    hint?: ReactNode;
    /** Why the value was refused and what to do about it. Screen readers announce it when it appears. */
    error?: ReactNode;
    /** Says so in words, and to screen readers. It does not check anything. */
    required?: boolean;
    /** The id of the control, to move the focus to it. */
    id?: string;
    className?: string;
};

function useParts({ id: given, children, hint, error, required }: FieldProps) {
    const generated = useId();
    const id = given ?? generated;
    const ids = { control: id, hint: `${id}-hint`, error: `${id}-error` };
    const describedBy = [error && ids.error, hint && ids.hint].filter(Boolean).join(' ');
    const control = cloneElement(children, {
        id,
        ...(describedBy && { 'aria-describedby': describedBy }),
        ...(error && { 'aria-invalid': true }),
        ...(required && { 'aria-required': true }),
    });
    return { ids, control };
}

/** Screen readers hear of it from `aria-required`, so it is hidden from them here. */
function Required() {
    return (
        <span aria-hidden="true" className="text-xs wrap-anywhere text-foreground-muted">
            Required
        </span>
    );
}

/** The live region is always there, because one that arrives together with its text is often not read out. */
function FieldError({ id, children }: { id: string; children: ReactNode }) {
    return (
        <div id={id} aria-live="polite">
            {children && (
                <p className="flex items-start gap-1.5 pt-1.5 text-sm text-danger">
                    <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    <span className="min-w-0 wrap-anywhere">{children}</span>
                </p>
            )}
        </div>
    );
}

/**
 * A control with its label above it. The field gives the control its id and links the hint and the error to it, so set
 * none of these on the control. After a refused form, move the focus to the first field with an error.
 */
export function Field(props: FieldProps) {
    const { label, hint, error, required, className } = props;
    const { ids, control } = useParts(props);
    return (
        <div className={cn('min-w-0', className)}>
            <div className="flex flex-wrap items-baseline gap-x-2">
                <Label htmlFor={ids.control}>{label}</Label>
                {required && <Required />}
            </div>
            {hint && (
                <p id={ids.hint} className="text-sm wrap-anywhere text-foreground-muted">
                    {hint}
                </p>
            )}
            <div className="pt-1.5">{control}</div>
            <FieldError id={ids.error}>{error}</FieldError>
        </div>
    );
}

/** A checkbox with its label beside it. Otherwise like `Field`. */
export function CheckboxField(props: FieldProps) {
    const { label, hint, error, required, className } = props;
    const { ids, control } = useParts(props);
    return (
        // The target of the checkbox is wider than its box, so it is moved to put the box on the edge.
        <div className={cn('-ml-[calc((var(--wd-control)-1.25rem)/2)] flex min-w-0 items-start', className)}>
            {control}
            <div className="min-w-0 flex-1 py-[calc((var(--wd-control)-1.25rem)/2)]">
                <div className="flex flex-wrap items-baseline gap-x-2">
                    <Label htmlFor={ids.control} className="font-medium">
                        {label}
                    </Label>
                    {required && <Required />}
                </div>
                {hint && (
                    <p id={ids.hint} className="text-sm wrap-anywhere text-foreground-muted">
                        {hint}
                    </p>
                )}
                <FieldError id={ids.error}>{error}</FieldError>
            </div>
        </div>
    );
}
