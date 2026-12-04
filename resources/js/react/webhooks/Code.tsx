import {toast} from '@fluxui-dev/react';
import type {ReactNode} from 'react';

import {decodeJson} from './graphql';

/** A body as people read it: JSON indented, anything else as it came. */
export function prettyBody(body: unknown): string {
    if (typeof body !== 'string') {
        return JSON.stringify(body, null, 2);
    }

    try {
        return JSON.stringify(JSON.parse(body), null, 2);
    } catch {
        return body;
    }
}

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;

/** Colors the keys, strings, numbers and literals of indented JSON, like the SDK's `BodyFormatter` does on the server. */
function highlight(text: string): ReactNode[] {
    const parts: ReactNode[] = [];
    let last = 0;

    for (const match of text.matchAll(TOKEN)) {
        const index = match.index ?? 0;

        parts.push(text.slice(last, index));

        const [token, string, colon, literal, number] = match;
        const className = string
            ? colon
                ? 'text-sky-700 dark:text-sky-300'
                : 'text-emerald-700 dark:text-emerald-300'
            : literal
              ? 'text-amber-700 dark:text-amber-300'
              : number
                ? 'text-purple-700 dark:text-purple-300'
                : '';

        parts.push(
            <span key={index} className={className}>
                {string ?? token}
            </span>
        );

        if (colon) {
            parts.push(colon);
        }

        last = index + token.length;
    }

    parts.push(text.slice(last));

    return parts;
}

/** A request or response body with a copy button, JSON indented and colored. */
export function CodeBlock({body, label, note, empty = 'Empty'}: {body: unknown; label?: string; note?: ReactNode; empty?: string}) {
    const missing = body === null || body === undefined || body === '';
    const text = missing ? '' : prettyBody(body);
    const json = !missing && (typeof body !== 'string' || text !== body || /^\s*[[{]/.test(body));

    return (
        <div className="border-line border-t bg-zinc-50 dark:bg-black/20">
            <div className="text-fg-subtle flex items-center gap-2 px-5 py-1.5 text-xs">
                {label && <span className="text-fg font-medium">{label}</span>}
                {note}
                {!missing && (
                    <button
                        type="button"
                        className="hover:text-fg ms-auto inline-flex cursor-pointer items-center gap-1"
                        onClick={() =>
                            void navigator.clipboard.writeText(text).then(
                                () => toast({variant: 'success', text: 'Copied to the clipboard.', duration: 2000}),
                                () => toast({variant: 'danger', text: 'Could not copy, select the text instead.'})
                            )
                        }
                    >
                        <i className="fal fa-fw fa-copy" aria-hidden="true" />
                        Copy
                    </button>
                )}
            </div>
            <pre className="border-line text-fg max-h-96 overflow-auto border-t px-5 py-3 font-mono text-xs/5 whitespace-pre">
                {missing ? <span className="text-fg-subtle italic">{empty}</span> : json ? highlight(text) : text}
            </pre>
        </div>
    );
}

/** Request or response headers as a list, optionally folded away behind a summary. */
export function Headers({
    headers,
    collapsible = false,
    className = '',
}: {
    headers: string | Record<string, string> | null | undefined;
    collapsible?: boolean;
    className?: string;
}) {
    const decoded = typeof headers === 'string' ? decodeJson<Record<string, string>>(headers) : headers;
    const entries = Object.entries(decoded ?? {});

    if (entries.length === 0) {
        return <p className={`text-fg-subtle px-5 py-3 text-xs italic ${className}`}>No headers</p>;
    }

    const list = (
        <dl className="grid gap-x-6 gap-y-1 px-5 py-3 font-mono text-xs sm:grid-cols-[auto_minmax(0,1fr)]">
            {entries.map(([name, value]) => (
                <div key={name} className="contents">
                    <dt className="text-fg-subtle">{name}</dt>
                    <dd className="text-fg break-all max-sm:mb-1">{String(value)}</dd>
                </div>
            ))}
        </dl>
    );

    if (!collapsible) {
        return <div className={className}>{list}</div>;
    }

    return (
        <details className={`group ${className}`}>
            <summary className="text-fg-subtle hover:text-fg flex cursor-pointer list-none items-center gap-1.5 px-5 py-1.5 text-xs select-none [&::-webkit-details-marker]:hidden">
                <i className="fas fa-fw fa-chevron-right text-[0.625rem] transition-transform group-open:rotate-90" aria-hidden="true" />
                <span className="text-fg font-medium">Headers</span>
                <span>({entries.length})</span>
            </summary>
            <div className="border-line border-t">{list}</div>
        </details>
    );
}
