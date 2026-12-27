import { Notice } from '@weavdash/ui/notice';
import type { ReactNode } from 'react';
import { failureOf } from '../lib/failure';

export function FailureNotice({ error, title, actions }: { error: unknown; title?: string; actions?: ReactNode }) {
    const failure = failureOf(error);
    const text = title ? [failure.title, failure.text].filter(Boolean).join('. ') : failure.text;
    return (
        <Notice kind="error" title={title ?? failure.title} actions={actions}>
            {text && <p>{text}</p>}
        </Notice>
    );
}
