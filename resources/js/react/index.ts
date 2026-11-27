// The Chief Tools shell for single page apps built with React and Flux UI. Apps compile this source with their own
// Vite and `@vitejs/plugin-react`; `react`, `react-dom`, `@base-ui/react` and `@fluxui-dev/react` come from the app

export {ChiefShell, type ChiefShellProps} from './ChiefShell.js';
export {CommandPalette, COMMAND_PALETTE, openCommandPalette} from './CommandPalette.js';
export {ChiefShellProvider, useChiefShell, useShellMenu, type ChiefShellProviderProps} from './context.js';
export {FontAwesomeIcon} from './icon.js';
export {useChiefTheme} from './theme.js';
export * from '../shell-data.js';
