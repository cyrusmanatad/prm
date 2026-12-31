import { useQuery } from '@tanstack/react-query';
import type { Ref } from 'react';
import { stopCreating } from '../../../components/shell/creating';
import { useServices, useWorkspace } from '../../../lib/session/context';
import type { Words } from '../lib/words';
import type { Unclear } from './drafts';
import { FormProblem } from './form-problem';
import { SameNames, sameNamesQuery } from './same-names';

/** A lead that may have been added, with those of this name. */
export function UnclearLead({
    result: { name, problem },
    words,
    pending,
    ref,
}: {
    result: Unclear;
    words: Words;
    /** Not during a save: the list then has the new lead itself. */
    pending: boolean;
    ref?: Ref<HTMLDivElement>;
}) {
    const { scope } = useWorkspace();
    const { api } = useServices();
    const sameNames = useQuery({ ...sameNamesQuery(api, scope, name), enabled: !pending });
    return (
        <div className="flex flex-col gap-5">
            <FormProblem problem={problem} ref={ref} />
            <SameNames query={sameNames} words={words} onOpen={stopCreating} />
        </div>
    );
}
