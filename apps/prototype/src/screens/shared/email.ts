/** Why an email address would be refused, and what to do about it. */
export function emailError(value: string): string | undefined {
    const email = value.trim();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return undefined;
    return email.includes('@')
        ? 'Add an ending, such as name@studio.com.'
        : 'Enter a full address, such as name@studio.com.';
}
