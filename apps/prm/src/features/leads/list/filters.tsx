import { Button } from '@weavdash/ui/button';
import { CalendarClock } from 'lucide-react';
import type { LeadList } from '../api/schemas';
import { isFiltered, orderOf, orderSearch, type LeadSearch } from '../lib/search';
import type { Words } from '../lib/words';
import { OrderSelect } from './order-select';
import { SearchField } from './search-field';
import { StageFilter } from './stage-filter';

/** Filters and order. They stay in place while a list loads, so that the focus stays too. */
export function Filters({
    words,
    search,
    counts,
    wide,
    onChange,
    onClear,
}: {
    words: Words;
    search: LeadSearch;
    counts: LeadList['stageCounts'] | null;
    wide: boolean;
    onChange: (next: LeadSearch, options?: { replace: boolean }) => void;
    onClear: () => void;
}) {
    const order = <OrderSelect value={orderOf(search)} onChange={(next) => onChange(orderSearch(next))} />;
    return (
        <>
            <div className="mb-4 flex flex-wrap items-center gap-2">
                <SearchField
                    words={words}
                    value={search.q ?? ''}
                    // Starting a search is a step to go back from. Each further letter is not.
                    onChange={(q) => onChange({ q: q || undefined }, { replace: Boolean(search.q) })}
                />
                <Button
                    variant="secondary"
                    aria-pressed={search.due ?? false}
                    onClick={() => onChange({ due: search.due ? undefined : true })}
                    // Forced colours remove the background, so it is underlined there.
                    className="aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary forced-colors:aria-pressed:underline"
                >
                    <CalendarClock aria-hidden="true" />
                    Next action due
                </Button>
                {isFiltered(search) && (
                    <Button variant="ghost" onClick={onClear}>
                        Clear
                    </Button>
                )}
                {wide && <div className="ml-auto">{order}</div>}
            </div>
            <div className="mb-4 flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-1 basis-40">
                    <StageFilter
                        value={search.stage}
                        counts={counts}
                        wide={wide}
                        onChange={(stage) => onChange({ stage })}
                    />
                </div>
                {!wide && <div className="min-w-0 flex-1 basis-40">{order}</div>}
            </div>
        </>
    );
}
