import type {AttemptError, DeliveryStatus, DisabledReason, EndpointStatus} from './graphql';

type BadgeColor = 'green' | 'red' | 'amber' | 'zinc';

/** The labels and badge colors of the API's enums, the same as the SDK's PHP enums give the Livewire pages. */
export const deliveryStatuses: Record<DeliveryStatus, {label: string; color: BadgeColor}> = {
    PENDING: {label: 'Pending', color: 'amber'},
    SUCCEEDED: {label: 'Succeeded', color: 'green'},
    FAILED: {label: 'Failed', color: 'red'},
    CANCELLED: {label: 'Cancelled', color: 'zinc'},
};

export const endpointStatuses: Record<EndpointStatus, {label: string; color: BadgeColor}> = {
    ENABLED: {label: 'Enabled', color: 'green'},
    DISABLED: {label: 'Disabled', color: 'zinc'},
};

export const disabledReasons: Record<DisabledReason, string> = {
    MANUAL: 'Disabled by a team member',
    FAILING: 'Disabled after failing for days',
};

export const attemptErrors: Record<AttemptError, string> = {
    TIMEOUT: 'Timed out',
    CONNECTION: 'Connection failed',
    BLOCKED: 'Blocked address',
    REDIRECT: 'Redirected',
};

/** The host of an endpoint's URL, how pages name the endpoint. */
export function endpointHost(url: string): string {
    try {
        return new URL(url).host || url;
    } catch {
        return url;
    }
}

/** `1 event`, `3 events`. */
export function plural(count: number, word: string): string {
    return `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;
}
