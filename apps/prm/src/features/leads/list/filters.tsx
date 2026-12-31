import { Button } from '@weavdash/ui/button';
import { CalendarClock } from 'lucide-react';
import type { LeadList, LeadStage } from '../api/schemas';
import { isFiltered, orderOf, orderSearch, viewOf, type LeadSearch } from '../lib/search';
import type { Words } from '../lib/words';
import { OrderSelect } from './order-select';
import { SearchField } from './search-field';
import { StageFilter } from './stage-filter';
import { StageSteps } from './stage-steps';
import { ViewSwitch } from './view-switch';

/** Filters, view and order. They stay in place while a list loads, so that the focus stays too. */
export function Filters({
    words,
    workspaceId,
    search,
    counts,
    wide,
    orderFirst,
    single,
    onChange,
    onClear,
}: {
    words: Words;
    workspaceId: string;
    search: LeadSearch;
    counts: LeadList['stageCounts'] | null;
    /** The table has room for the stages in a row, or the board for all its columns. */
    wide: boolean;
    /** The order has room beside the views. Otherwise it stands beside the stages. */
    orderFirst: boolean;
    /** The one stage that the board shows, or null if it shows all of them. Undefined until it is known. */
    single: LeadStage | null | undefined;
    onChange: (next: LeadSearch) => void;
    onClear: () => void;
}) {
    const isTable = viewOf(search) === 'table';
    const order = <OrderSelect value={orderOf(search)} onChange={(next) => onChange(orderSearch(next))} />;
    // The steps of the board have their own way back to all stages.
    const isClearable = isFiltered(isTable ? search : { ...search, stage: undefined });
    return (
        <>
            {/* The rows can always wrap: a screen that becomes narrow is drawn before it is measured. */}
            <div className="mb-4 flex flex-wrap items-center gap-2">
                <SearchField words={words} value={search.q ?? ''} onChange={(q) => onChange({ q: q || undefined })} />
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
                {isClearable && (
                    <Button variant="ghost" onClick={onClear}>
                        Clear
                    </Button>
                )}
                <div className="ml-auto flex flex-wrap justify-end gap-2">
                    {isTable && orderFirst && <div className="w-52">{order}</div>}
                    <ViewSwitch workspaceId={workspaceId} search={search} />
                </div>
            </div>
            {isTable && (
                <div className="mb-4 flex flex-wrap items-start gap-2">
                    <div className="min-w-0 flex-1 basis-40">
                        <StageFilter
                            value={search.stage}
                            counts={counts}
                            wide={wide}
                            onChange={(stage) => onChange({ stage })}
                        />
                    </div>
                    {!orderFirst && <div className={wide ? 'w-52 shrink-0' : 'min-w-0 flex-1 basis-40'}>{order}</div>}
                </div>
            )}
            {single !== null && !isTable && (
                <div className="mb-4 min-h-control">
                    {single && (
                        <StageSteps
                            value={single}
                            counts={counts}
                            onChange={(stage) => onChange({ stage })}
                            {...(wide && { onAll: () => onChange({ stage: undefined }) })}
                        />
                    )}
                </div>
            )}
        </>
    );
}
