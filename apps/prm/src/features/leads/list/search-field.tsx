import { Button } from '@weavdash/ui/button';
import { Input } from '@weavdash/ui/input';
import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Words } from '../lib/words';

const PAUSE = 250;

/** Searches as one types. The address follows after a pause, without the spaces around the text. */
export function SearchField({
    words,
    value,
    onChange,
}: {
    words: Words;
    /** The text in the address. */
    value: string;
    onChange: (q: string) => void;
}) {
    const [text, setText] = useState(value);
    const [known, setKnown] = useState(value);
    /** Given to the address, but not back from it yet. */
    const [sent, setSent] = useState<string[]>([]);
    if (value !== known) {
        setKnown(value);
        const own = sent.indexOf(value);
        setSent(sent.slice(own + 1));
        // From elsewhere, such as "Clear" or Back. What comes from here must not undo what was typed since.
        if (own < 0) {
            setSent([]);
            setText(value);
        }
    }
    const latest = useRef(onChange);
    useEffect(() => {
        latest.current = onChange;
    });
    useEffect(() => {
        const q = text.trim();
        if (q === value) return;
        const timer = setTimeout(() => {
            setSent((before) => [...before, q]);
            latest.current(q);
        }, PAUSE);
        return () => clearTimeout(timer);
    }, [text, value]);
    return (
        <div className="relative min-w-[min(12rem,100%)] flex-1 basis-56 sm:max-w-72">
            <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-muted"
            />
            <Input
                type="search"
                aria-label={`Search ${words.many} by name`}
                placeholder="Search by name"
                maxLength={160}
                value={text}
                onChange={(event) => setText(event.target.value)}
                className="pr-11 pl-9 [&::-webkit-search-cancel-button]:hidden"
            />
            {text && (
                <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Clear the search"
                    onClick={(event) => {
                        event.currentTarget.parentElement?.querySelector('input')?.focus();
                        setText('');
                    }}
                    className="absolute top-0 right-0"
                >
                    <X aria-hidden="true" />
                </Button>
            )}
        </div>
    );
}
