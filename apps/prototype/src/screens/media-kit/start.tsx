import { Button } from '@weavdash/ui/button';
import { useState } from 'react';
import { LookChoice } from './fields';
import { formOfKit, starterKit, type KitWords } from './model';
import type { KitContent } from './types';

/** Before there is a kit: choose a look, and start with text that says what to write. */
export function KitStart({
    words,
    professional,
    onStart,
}: {
    words: KitWords;
    professional: boolean;
    onStart: (start: KitContent) => void;
}) {
    const [kit, setKit] = useState(() => starterKit(professional));
    return (
        <div className="max-w-3xl">
            <h1 tabIndex={-1} className="outline-none">
                {words.One}
            </h1>
            <p className="mt-1 mb-5 max-w-prose text-foreground-soft">
                One page that shows a {professional ? 'client' : 'brand'} who you are, what you make and what it costs.
                You write it here, and it is public only when you publish it.
            </p>
            <LookChoice
                form={formOfKit(kit)}
                images={[]}
                words={words}
                onChange={(template) => setKit({ ...kit, template })}
            />
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
                <Button onClick={() => onStart(kit)}>Start writing</Button>
                <p className="text-sm text-foreground-muted">The text in brackets says what to write where.</p>
            </div>
        </div>
    );
}
