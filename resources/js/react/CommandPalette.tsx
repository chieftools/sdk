import {Input, Modal, modal} from '@fluxui-dev/react';
import {useEffect, useMemo, useRef, useState, type KeyboardEvent} from 'react';

import {useChiefShell} from './context.js';
import {FontAwesomeIcon} from './icon.js';

export const COMMAND_PALETTE = 'chief-command-palette';

type Entry = {key: string; label: string; href: string; icon: string | null; category: string; description: string; keywords: string; target: string | null};

type RemoteResult = {id: string; title: string; url: string; category: string; subtitle?: string | null; icon?: string | null; target?: string | null};

const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, ' ').trim();

/** Opens the command palette from anywhere, such as a search button in the app. */
export function openCommandPalette() {
    modal(COMMAND_PALETTE).open();
}

/**
 * The command palette: the menu, the app's commands and those about the current page, plus results from the app's
 * command palette providers. Opens with Cmd/Ctrl+K.
 */
export function CommandPalette({navigate}: {navigate: (href: string, target: string | null) => void}) {
    const {data} = useChiefShell();
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const [remote, setRemote] = useState<RemoteResult[]>([]);
    const requestRef = useRef<AbortController | null>(null);

    const entries = useMemo<Entry[]>(() => {
        const fromMenu = data.palette.menu.map((item, index) => ({
            key: `menu-${index}`,
            label: String(item.text ?? item.label ?? ''),
            href: item.href ?? '#',
            icon: item.icon ?? null,
            category: item.parent ? `${data.tool.name} > ${String(item.parent)}` : data.tool.name,
            description: '',
            keywords: '',
            target: item.target ?? null,
        }));
        const toEntry = (prefix: string) => (command: (typeof data.palette.commands)[number], index: number) => ({key: `${prefix}-${index}`, ...command});

        return [...data.palette.context.commands.map(toEntry('context')), ...fromMenu, ...data.palette.commands.map(toEntry('command'))].filter(entry => entry.label !== '');
    }, [data]);

    const matches = useMemo(() => {
        const term = normalize(query);
        const local = term === '' ? entries : entries.filter(entry => normalize(`${entry.category} ${entry.label} ${entry.description} ${entry.keywords}`).includes(term));
        const fromRemote: Entry[] = remote.map(result => ({
            key: `remote-${result.id}`,
            label: result.title,
            href: result.url,
            icon: result.icon ?? null,
            category: result.category,
            description: result.subtitle ?? '',
            keywords: '',
            target: result.target ?? null,
        }));

        return [...local, ...fromRemote].slice(0, 50);
    }, [entries, query, remote]);

    // Results from the app's providers, such as apps and scripts by name
    useEffect(() => {
        requestRef.current?.abort();

        if (!data.palette.searchUrl || normalize(query).length < 2) {
            setRemote([]);

            return;
        }

        const controller = new AbortController();
        requestRef.current = controller;

        const timer = window.setTimeout(() => {
            const url = new URL(data.palette.searchUrl!, window.location.origin);
            url.searchParams.set('q', query);

            fetch(url, {
                signal: controller.signal,
                credentials: 'same-origin',
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(data.palette.teamSlug ? {'X-Chief-Team': data.palette.teamSlug} : {}),
                },
            })
                .then(response => (response.ok ? response.json() : {data: []}))
                .then(json => setRemote(json.data ?? []))
                .catch(() => {});
        }, 150);

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [query, data.palette.searchUrl, data.palette.teamSlug]);

    useEffect(() => setActive(0), [query, remote]);

    const choose = (entry: Entry | undefined) => {
        if (!entry) {
            return;
        }

        modal(COMMAND_PALETTE).close();
        setQuery('');
        navigate(entry.href, entry.target);
    };

    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActive(index => Math.min(index + 1, matches.length - 1));
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActive(index => Math.max(index - 1, 0));
        } else if (event.key === 'Enter') {
            event.preventDefault();
            choose(matches[active]);
        }
    };

    if (!data.palette.enabled) {
        return null;
    }

    return (
        <>
            <Modal.Trigger name={COMMAND_PALETTE} shortcut="mod.k">
                <span hidden />
            </Modal.Trigger>
            <Modal name={COMMAND_PALETTE} variant="bare" className="w-full max-w-xl" onOpenChange={open => !open && setQuery('')}>
                <div className="rounded-xl bg-white p-2 shadow-xl dark:bg-zinc-800">
                    <Input
                        autoFocus
                        value={query}
                        onChange={event => setQuery(event.target.value)}
                        onKeyDown={onKeyDown}
                        placeholder="Search or jump to..."
                        role="combobox"
                        aria-expanded="true"
                        aria-controls="chief-command-palette-results"
                        aria-activedescendant={matches[active] ? `chief-command-${matches[active].key}` : undefined}
                    />
                    <ul id="chief-command-palette-results" role="listbox" className="mt-2 max-h-96 overflow-y-auto">
                        {matches.map((entry, index) => (
                            <li
                                key={entry.key}
                                id={`chief-command-${entry.key}`}
                                role="option"
                                aria-selected={index === active}
                                onMouseEnter={() => setActive(index)}
                                onClick={() => choose(entry)}
                                className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm ${index === active ? 'bg-zinc-100 dark:bg-zinc-700' : ''}`}
                            >
                                <FontAwesomeIcon icon={entry.icon} className="text-zinc-400" />
                                <span className="min-w-0 flex-1 truncate font-medium text-zinc-800 dark:text-white">{entry.label}</span>
                                <span className="truncate text-xs text-zinc-500 dark:text-zinc-400">{entry.description || entry.category}</span>
                            </li>
                        ))}
                        {matches.length === 0 && <li className="px-3 py-6 text-center text-sm text-zinc-500">No results found.</li>}
                    </ul>
                </div>
            </Modal>
        </>
    );
}
