/** What onboarding, money and the media kit keep in the address beside the search: a part of the area and a filter. */
export interface AreaSearch {
    part?: string;
    show?: string;
}

const word = (value: unknown) => (typeof value === 'string' && /^[a-z-]{1,24}$/.test(value) ? value : undefined);

export function areaSearch({ part, show }: Record<string, unknown>): AreaSearch {
    return { ...(word(part) && { part: word(part) }), ...(word(show) && { show: word(show) }) };
}
