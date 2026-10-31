import { useCallback, useState } from 'react';

const KEY = 'smart-bin-theme';

/**
 * Apply a theme choice: 'light' or 'dark' pin the palette, 'system' follows the OS setting.
 * The same logic runs inline in app.blade.php before first paint to avoid a flash.
 */
export function applyTheme(theme) {
    if (theme === 'light' || theme === 'dark') {
        document.documentElement.dataset.theme = theme;
    } else {
        delete document.documentElement.dataset.theme;
    }
}

function readTheme() {
    try {
        return localStorage.getItem(KEY) ?? 'system';
    } catch {
        return 'system';
    }
}

export function useTheme() {
    const [theme, setThemeState] = useState(readTheme);

    const setTheme = useCallback((value) => {
        try {
            localStorage.setItem(KEY, value);
        } catch {
            // Storage unavailable (private mode): the choice lasts for this page view only.
        }
        applyTheme(value);
        setThemeState(value);
    }, []);

    return [theme, setTheme];
}
