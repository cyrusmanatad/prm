import { useState } from 'react';

/**
 * While a menu is open or a card is dragged, nothing may move under it, so rows and numbers stay as they are. What
 * holds the list on one page or in one view does not hold the next one.
 */
export function useHold(list: string) {
    const [held, setHeld] = useState<{ list: string; by: string[] }>({ list, by: [] });
    if (held.list !== list) setHeld({ list, by: [] });
    return {
        isHeld: held.list === list && held.by.length > 0,
        /** One menu can open before the last one says that it is closed. */
        hold: (by: string, isOn: boolean) =>
            setHeld((now) => {
                if (now.list !== list) return now;
                const others = now.by.filter((other) => other !== by);
                return { list, by: isOn ? [...others, by] : others };
            }),
    };
}
