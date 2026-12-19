/** Class names that several controls share. Not exported from the package. */

/** The box of a control that holds a value: a text field, a text area and a select. */
export const valueClasses = [
    // 16px on touch screens, because iOS zooms into smaller fields.
    'block w-full min-w-0 rounded-md border border-border-field bg-surface px-3 text-base text-foreground pointer-fine:text-sm',
    'transition-[border-color,box-shadow] hover:border-foreground-muted',
    'focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary-soft focus-visible:outline-1 focus-visible:-outline-offset-2 focus-visible:outline-primary',
    'aria-invalid:border-danger-border aria-invalid:focus-visible:ring-danger-soft aria-invalid:focus-visible:outline-danger-border',
    'disabled:cursor-not-allowed disabled:border-border-control disabled:bg-sunken disabled:text-foreground-muted',
];

/** Only for a field with text of its own. A button, such as that of a select, counts as read-only in CSS. */
export const textClasses = [
    'placeholder:text-foreground-muted',
    'read-only:border-border-control read-only:bg-background',
];

/** One line of a menu or of the list of a select. */
export const itemClasses = [
    'relative flex min-h-control cursor-pointer items-center gap-2.5 rounded-sm px-3 py-1.5 text-sm font-medium -outline-offset-2 select-none',
    'data-disabled:cursor-not-allowed data-disabled:text-foreground-muted',
    '[&_svg]:shrink-0',
];
