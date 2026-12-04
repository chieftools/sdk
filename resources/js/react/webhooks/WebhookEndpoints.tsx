import {useQuery} from '@apollo/client/react';
import {Badge, Button, Callout, Text, toast} from '@fluxui-dev/react';
import {useState, type ReactNode} from 'react';

import {ChiefLink} from '../link';
import {RowsPlaceholder} from '../ui/Loading';
import {PageHeader} from '../ui/PageHeader';
import {Rows, Section} from '../ui/Section';

import {Sparkline} from './Charts';
import {useWebhooks, useWebhooksTitle} from './context';
import {EndpointForm} from './EndpointForm';
import {ENDPOINTS} from './graphql';
import {endpointStatuses, plural} from './labels';

const icon = (name: string) => <i className={`fal fa-fw ${name}`} aria-hidden="true" />;

/** The note below the webhooks pages, about verifying deliveries. */
export function StandardWebhooksNote({children}: {children?: ReactNode}) {
    return (
        <Text size="sm">
            Every request is signed following the{' '}
            <a href="https://www.standardwebhooks.com" target="_blank" rel="noopener" className="text-brand-600 hover:text-brand-500 font-medium hover:underline">
                Standard Webhooks
            </a>{' '}
            specification, so you can verify it with one of its libraries.{children && <> {children}</>}
        </Text>
    );
}

/**
 * The team's webhook endpoints: each with its URL, events and how its last day of deliveries went, and adding one. Mount
 * it in the app's router at the `basePath` of the `WebhooksProvider` around it.
 */
export function WebhookEndpoints({icon: pageIcon = 'fa-satellite-dish'}: {icon?: string}) {
    useWebhooksTitle('Webhooks');

    const {crumbs, endpointPath, eventsPath, navigate} = useWebhooks();
    const [adding, setAdding] = useState(false);
    const {data, loading, error} = useQuery(ENDPOINTS, {fetchPolicy: 'cache-and-network', pollInterval: 60_000});
    const team = data?.team ?? null;
    const limit = team?.webhookEndpointsLimit ?? -1;
    const endpoints = team?.webhookEndpoints ?? [];

    return (
        <div className="space-y-4">
            <PageHeader
                title="Webhooks"
                icon={pageIcon}
                crumbs={crumbs()}
                actions={
                    <>
                        <Button size="sm" variant="subtle" href={eventsPath} icon={icon('fa-list')}>
                            Events
                        </Button>
                        {team && limit !== 0 && (
                            <Button size="sm" onClick={() => setAdding(true)} icon={icon('fa-plus')}>
                                Add endpoint
                            </Button>
                        )}
                    </>
                }
            />

            {error && !data && <Callout variant="danger" heading="The webhook endpoints could not be loaded" text={error.message} />}

            <Section
                heading="Endpoints"
                subheading={
                    <>
                        URLs that receive a signed POST request when something happens. Failed deliveries are retried for about three days.
                        {limit > 0 && ` Your plan includes ${plural(limit, 'endpoint')}.`}
                    </>
                }
            >
                {!team ? (
                    loading || !error ? (
                        <RowsPlaceholder count={2} actions={false} />
                    ) : (
                        <Text className="py-2">The endpoints could not be loaded, reload the page to try again.</Text>
                    )
                ) : limit === 0 ? (
                    <Text className="py-2">Webhooks are not included in your plan.</Text>
                ) : endpoints.length === 0 ? (
                    <div className="space-y-3 py-2 text-center">
                        <Text>No endpoints yet. Add one to receive events as they happen, then send it a test event to check it verifies them.</Text>
                        <Button size="sm" variant="primary" onClick={() => setAdding(true)}>
                            Add an endpoint
                        </Button>
                    </div>
                ) : (
                    <Rows>
                        {endpoints.map(endpoint => {
                            const enabled = endpoint.status === 'ENABLED';
                            const stats = endpoint.stats;

                            return (
                                <ChiefLink
                                    key={endpoint.id}
                                    href={endpointPath(endpoint.id)}
                                    className="flex flex-col gap-2 px-(--flux-bleed-x) py-3 hover:bg-zinc-900/3 sm:flex-row sm:items-center sm:gap-4 dark:hover:bg-white/3"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="text-fg truncate font-mono text-sm font-medium">{endpoint.url}</div>
                                        <div className="text-fg-subtle text-xs">
                                            {endpoint.description && <>{endpoint.description} · </>}
                                            {endpoint.receivesAllEvents ? 'All events' : plural(endpoint.events.length, 'event')}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3 text-xs">
                                        {enabled && (
                                            <>
                                                <Sparkline buckets={stats.buckets} className="max-sm:hidden" />
                                                {stats.attempts > 0 ? (
                                                    <span
                                                        title="In the last 24 hours"
                                                        className={`tabular-nums ${(stats.successRate ?? 100) < 90 ? 'text-red-600 dark:text-red-400' : 'text-fg-subtle'}`}
                                                    >
                                                        <span className="font-medium">{stats.successRate}%</span> of {plural(stats.attempts, 'attempt')} succeeded
                                                    </span>
                                                ) : (
                                                    <span className="text-fg-subtle" title="In the last 24 hours">
                                                        No attempts
                                                    </span>
                                                )}
                                            </>
                                        )}
                                        {enabled && endpoint.failingSince ? (
                                            <Badge size="sm" color="red">
                                                Failing
                                            </Badge>
                                        ) : (
                                            <Badge size="sm" color={endpointStatuses[endpoint.status].color}>
                                                {endpointStatuses[endpoint.status].label}
                                            </Badge>
                                        )}
                                    </div>
                                </ChiefLink>
                            );
                        })}
                    </Rows>
                )}
            </Section>

            <StandardWebhooksNote />

            <EndpointForm
                open={adding}
                onClose={() => setAdding(false)}
                eventTypes={data?.webhookEventTypes ?? []}
                onSaved={endpoint => {
                    setAdding(false);
                    toast({variant: 'success', heading: 'Endpoint added', text: 'Copy its signing secret now, then send it a test event.'});
                    navigate(endpointPath(endpoint.id));
                }}
            />
        </div>
    );
}
