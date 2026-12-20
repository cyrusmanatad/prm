/** What onboarding, money and the media kit keep in the address beside the search: a part of the area and a filter. */
export interface AreaSearch {
    part?: string;
    show?: string;
}

const word = (value: unknown) => (typeof value === 'string' && /^[a-z-]{1,24}$/.test(value) ? value : undefined);

export function areaSearch({ part, show }: Record<string, unknown>): AreaSearch {
    return { ...(word(part) && { part: word(part) }), ...(word(show) && { show: word(show) }) };
}

/** The lead that a page was opened for, such as to start its onboarding. */
export const aboutLead = ({ lead }: Record<string, unknown>): { lead?: string } =>
    typeof lead === 'string' && lead ? { lead } : {};
