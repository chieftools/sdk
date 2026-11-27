import {useCallback, useEffect, useState} from 'react';

import type {ShellTheme} from '../shell-data.js';

const systemDark = () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;

function resolve(preference: ShellTheme): 'light' | 'dark' {
    return preference === 'dark' || (preference === 'system' && systemDark()) ? 'dark' : 'light';
}

// The same attributes the Blade shell sets, so the SDK's tokens and the `dark:` variant follow either shell
function apply(preference: ShellTheme) {
    const theme = resolve(preference);
    const root = document.documentElement;

    root.dataset.theme = theme;
    root.dataset.themePreference = preference;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
}

/**
 * The light, dark or system theme of the shell. Choosing one applies it to `<html>` like the Blade shell and saves it
 * in the `chief_shell_theme` cookie through `updateUrl`, so every Chief Tool and the next page load use it too.
 */
export function useChiefTheme(initial: ShellTheme, updateUrl: string | null) {
    const [preference, setPreference] = useState<ShellTheme>(initial);

    useEffect(() => {
        apply(preference);

        if (preference !== 'system') {
            return;
        }

        const query = window.matchMedia('(prefers-color-scheme: dark)');
        const follow = () => apply('system');

        query.addEventListener('change', follow);

        return () => query.removeEventListener('change', follow);
    }, [preference]);

    const setTheme = useCallback(
        (theme: ShellTheme) => {
            setPreference(theme);

            if (updateUrl) {
                fetch(updateUrl.replace('__theme__', encodeURIComponent(theme)), {
                    headers: {Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest'},
                    credentials: 'same-origin',
                }).catch(() => {});
            }
        },
        [updateUrl]
    );

    return {theme: preference, resolvedTheme: resolve(preference), setTheme};
}
