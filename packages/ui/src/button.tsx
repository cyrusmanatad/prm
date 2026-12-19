import type { ComponentProps } from 'react';

/**
 * Sample component that proves both apps can use this package. It has no styling yet;
 * the design system replaces it in Phase 3.
 */
export function Button({ type = 'button', ...props }: ComponentProps<'button'>) {
    return <button type={type} {...props} />;
}
