import {useApolloClient, useMutation, useQuery} from '@apollo/client/react';
import {Badge, Button, Callout, Card, Dropdown, Input, Pagination, Radio, Select, Table, Text, toast} from '@fluxui-dev/react';
import {format, formatDistanceToNowStrict, parseISO} from 'date-fns';
import {useState, type ReactNode} from 'react';

import {confirmAction, escapeHtml} from '../ui/confirm';
import {FieldsPlaceholder, RowsPlaceholder, TitlePlaceholder} from '../ui/Loading';
import {ModalCard, ModalCloseButton} from '../ui/ModalCard';
import {PageHeader} from '../ui/PageHeader';
import {FooterActions, Section} from '../ui/Section';
import {Timestamp} from '../ui/Timestamp';
import {Unavailable} from '../ui/Unavailable';

import {BarChart} from './Charts';
import {useWebhooks, useWebhooksTitle} from './context';
import {DeliveryDetails} from './DeliveryDetails';
import {EndpointForm} from './EndpointForm';
import {
    CACHED_SECRET,
    DELETE_ENDPOINT,
    DISABLE_ENDPOINT,
    ENABLE_ENDPOINT,
    ENDPOINT,
    ENDPOINT_SECRET,
    ROTATE_SECRET,
    SEND_TEST,
    TEST_EVENT_TYPE,
    type DeliveryStatus,
    type Endpoint,
    type StatsRange,
} from './graphql';
import {StandardWebhooksNote} from './WebhookEndpoints';
import {deliveryStatuses, disabledReasons, endpointHost, endpointStatuses, plural} from './labels';

const icon = (name: string) => <i className={`fal fa-fw ${name}`} aria-hidden="true" />;

const RANGES: Array<{value: StatsRange; label: string}> = [
    {value: 'LAST_24_HOURS', label: '24 hours'},
    {value: 'LAST_7_DAYS', label: '7 days'},
    {value: 'LAST_30_DAYS', label: '30 days'},
];

/** Whether the secret from before the last rotation still signs, so rotating again would stop it right away. */
const hasActivePreviousSecret = (endpoint: Endpoint) => endpoint.previousSecretExpiresAt !== null && parseISO(endpoint.previousSecretExpiresAt) > new Date();

/** The signing secret: hidden until someone reveals it, shown right after adding the endpoint or rotating its secret. */
function SigningSecret({endpoint}: {endpoint: Endpoint}) {
    const client = useApolloClient();
    // A secret Apollo has, from adding the endpoint or rotating its secret, shows right away
    const cached = client.readFragment({id: client.cache.identify({__typename: 'WebhookEndpoint', id: endpoint.id}), fragment: CACHED_SECRET})?.secret ?? null;
    const [revealing, setRevealing] = useState(false);

    const reveal = async () => {
        setRevealing(true);

        try {
            const {data} = await client.query({query: ENDPOINT_SECRET, variables: {id: endpoint.id}, fetchPolicy: 'network-only'});

            if (!data?.team?.webhookEndpoint?.secret) {
                throw new Error();
            }
        } catch {
            toast({variant: 'danger', text: 'The secret could not be revealed, please try again.'});
        } finally {
            setRevealing(false);
        }
    };

    return (
        <Section heading="Signing secret" className="flex h-full flex-col" bodyClassName="flex-1">
            <Text size="sm">
                Verify that a request came from us by checking its <span className="font-mono text-xs">webhook-signature</span> header with this secret.
            </Text>
            <div className="mt-3">
                {cached ? (
                    <Input className="font-mono" value={cached} readOnly variant="filled" copyable aria-label="Signing secret" />
                ) : (
                    <div className="flex gap-2">
                        <Input className="font-mono" value="whsec_••••••••••••••••••••••••••••••••" readOnly variant="filled" aria-label="Signing secret, hidden" />
                        <Button onClick={() => void reveal()} loading={revealing}>
                            Reveal
                        </Button>
                    </div>
                )}
            </div>
            {hasActivePreviousSecret(endpoint) && (
                <Text size="sm" className="mt-2">
                    The previous secret also signs deliveries until {format(parseISO(endpoint.previousSecretExpiresAt!), 'MMM d, HH:mm')}.
                </Text>
            )}
        </Section>
    );
}

/** Asks to rotate the secret, warning when that would stop the previous secret right away. */
function RotateSecretModal({endpoint, open, onClose}: {endpoint: Endpoint; open: boolean; onClose: () => void}) {
    const [rotate] = useMutation(ROTATE_SECRET);
    const [busy, setBusy] = useState(false);
    // The server refuses to stop a previous secret that still signs unless asked to, which shows the warning here too
    const [refused, setRefused] = useState<string | null>(null);
    const replacePrevious = hasActivePreviousSecret(endpoint) || refused !== null;

    const close = () => {
        setRefused(null);
        onClose();
    };

    const submit = async () => {
        setBusy(true);

        try {
            const status = (await rotate({variables: {id: endpoint.id, replacePrevious}})).data?.response?.status;

            if (!status?.success) {
                const secretError = status?.errors?.find(error => error.name === 'secret');

                if (secretError && !replacePrevious) {
                    setRefused(secretError.messages?.[0] ?? '');

                    return;
                }

                toast({variant: 'danger', text: status?.errors?.[0]?.messages?.[0] ?? 'The secret could not be rotated, please try again.'});

                return;
            }

            toast({variant: 'success', heading: 'Secret rotated', text: 'Deliveries are signed with both secrets for 24 hours, update your receiver before then.'});
            close();
        } catch {
            toast({variant: 'danger', text: 'The secret could not be rotated, please try again.'});
        } finally {
            setBusy(false);
        }
    };

    return (
        <ModalCard open={open} onOpenChange={next => !next && close()}>
            <Section
                heading="Rotate the signing secret?"
                actions={<ModalCloseButton onClick={close} />}
                footer={
                    <FooterActions>
                        <Button variant="ghost" onClick={close}>
                            Cancel
                        </Button>
                        <Button variant={replacePrevious ? 'danger' : 'primary'} onClick={() => void submit()} loading={busy}>
                            {replacePrevious ? 'Rotate anyway' : 'Rotate secret'}
                        </Button>
                    </FooterActions>
                }
            >
                <div className="space-y-4">
                    <Text>
                        The endpoint gets a new secret. Deliveries are signed with both the current and the new secret for 24 hours, so you can update your receiver without it
                        rejecting any.
                    </Text>
                    {replacePrevious && (
                        <Callout
                            variant="warning"
                            icon={icon('fa-triangle-exclamation')}
                            heading="This stops the previous secret right away"
                            text={
                                endpoint.previousSecretExpiresAt
                                    ? `The secret from before the last rotation still signs deliveries until ${format(parseISO(endpoint.previousSecretExpiresAt), 'MMM d, HH:mm')}. Only two secrets sign at a time, so rotating again stops that one now. Receivers that still use it will reject every delivery.`
                                    : refused ||
                                      'Only two secrets sign at a time, so rotating again stops the previous one now. Receivers that still use it will reject every delivery.'
                            }
                        />
                    )}
                </div>
            </Section>
        </ModalCard>
    );
}

/**
 * One endpoint: its settings and signing secret, how its deliveries went over time, and the log of its deliveries with
 * the request and response of every attempt. Mount it at `{basePath}/{endpointId}`.
 */
export function WebhookEndpoint({endpointId, icon: pageIcon = 'fa-satellite-dish'}: {endpointId: string; icon?: string}) {
    const {crumbs, basePath, eventsPath, navigate} = useWebhooks();
    const [range, setRange] = useState<StatsRange>('LAST_24_HOURS');
    const [status, setStatus] = useState<DeliveryStatus | ''>('');
    const [eventType, setEventType] = useState('');
    const [page, setPage] = useState(1);
    const [editing, setEditing] = useState(false);
    const [rotating, setRotating] = useState(false);
    const [testing, setTesting] = useState(false);
    const [shownDelivery, setShownDelivery] = useState<string | null>(null);

    const {data, previousData, loading, error, refetch} = useQuery(ENDPOINT, {
        variables: {id: endpointId, range, status: status || null, eventType: eventType || null, page},
        fetchPolicy: 'cache-and-network',
        pollInterval: 10_000,
    });
    const current = data ?? previousData;
    const endpoint = current?.team?.webhookEndpoint ?? null;
    const host = endpoint ? endpointHost(endpoint.url) : null;
    const filtered = status !== '' || eventType !== '';

    useWebhooksTitle(host ? `${host} · Webhooks` : 'Webhooks');

    const [enable] = useMutation(ENABLE_ENDPOINT);
    const [disable] = useMutation(DISABLE_ENDPOINT);
    const [remove] = useMutation(DELETE_ENDPOINT);
    const [sendTest] = useMutation(SEND_TEST);

    const resetFilters = () => {
        setStatus('');
        setEventType('');
        setPage(1);
    };

    const enableNow = async () => {
        const result = (await enable({variables: {id: endpointId}}).catch(() => null))?.data?.response?.status;

        if (result?.success) {
            toast({
                variant: 'success',
                heading: 'Endpoint enabled',
                text: 'Events are sent to the endpoint again. Deliveries cancelled when it was disabled can be resent from its log.',
            });
        } else {
            toast({variant: 'danger', text: result?.errors?.[0]?.messages?.[0] ?? 'The endpoint could not be enabled, please try again.'});
        }
    };

    const disableNow = () =>
        confirmAction({
            title: 'Disable this endpoint?',
            text: 'It receives no events until you enable it again, and its pending deliveries are cancelled. You can resend those from its delivery log.',
            confirm: 'Disable',
            color: 'warning',
            icon: 'fa-circle-pause',
            failure: 'The endpoint could not be disabled, please try again.',
            run: async () => {
                const result = (await disable({variables: {id: endpointId}})).data?.response?.status;

                if (!result?.success) {
                    return result?.errors?.[0]?.messages?.[0] ?? false;
                }

                toast({variant: 'success', heading: 'Endpoint disabled', text: 'No events are sent to the endpoint until you enable it again.'});
                void refetch();

                return true;
            },
        });

    const deleteNow = () =>
        endpoint &&
        confirmAction({
            title: `Delete ${escapeHtml(host ?? 'this endpoint')}?`,
            text: 'The endpoint and its delivery log are removed, and it stops receiving events right away.',
            confirm: 'Delete',
            color: 'danger',
            icon: 'fa-trash-can',
            failure: 'The endpoint could not be deleted, please try again.',
            run: async () => {
                const result = (await remove({variables: {id: endpointId}, refetchQueries: ['chiefWebhookEndpoints']})).data?.response?.status;

                if (!result?.success) {
                    return result?.errors?.[0]?.messages?.[0] ?? false;
                }

                toast({variant: 'success', heading: 'Endpoint deleted', text: 'The endpoint and its deliveries were removed.'});
                navigate(basePath);

                return true;
            },
        });

    const sendTestEvent = async () => {
        setTesting(true);

        try {
            const response = (await sendTest({variables: {id: endpointId}})).data?.response;

            if (!response?.status.success || !response.delivery) {
                toast({variant: 'danger', text: response?.status.errors?.[0]?.messages?.[0] ?? 'The test event could not be sent, please try again.'});

                return;
            }

            resetFilters();
            toast({variant: 'success', heading: 'Test event sent', text: 'It shows up in the deliveries below in a moment.'});
            setShownDelivery(response.delivery.id);
            void refetch();
        } catch {
            toast({variant: 'danger', text: 'The test event could not be sent, please try again.'});
        } finally {
            setTesting(false);
        }
    };

    const stats = endpoint?.stats;
    const deliveries = endpoint?.deliveries;
    const days = range !== 'LAST_24_HOURS';

    const deliveryFilters = (
        <>
            <Select
                size="sm"
                aria-label="Status"
                value={status}
                onChange={event => {
                    setStatus(event.target.value as DeliveryStatus | '');
                    setPage(1);
                }}
                className="w-auto! min-w-36"
            >
                <Select.Option value="">Any status</Select.Option>
                {Object.entries(deliveryStatuses).map(([value, option]) => (
                    <Select.Option key={value} value={value}>
                        {option.label}
                    </Select.Option>
                ))}
            </Select>
            <Select
                size="sm"
                aria-label="Event"
                value={eventType}
                onChange={event => {
                    setEventType(event.target.value);
                    setPage(1);
                }}
                className="w-auto! min-w-48"
            >
                <Select.Option value="">Any event</Select.Option>
                {current?.webhookEventTypes.map(type => (
                    <Select.Option key={type.type} value={type.type}>
                        {type.type}
                    </Select.Option>
                ))}
                <Select.Option value={TEST_EVENT_TYPE}>{TEST_EVENT_TYPE}</Select.Option>
            </Select>
        </>
    );

    return (
        <div className="space-y-4">
            <PageHeader
                title={host ? <span className="font-mono">{host}</span> : <TitlePlaceholder />}
                icon={pageIcon}
                crumbs={crumbs({label: host ?? 'Endpoint'})}
                actions={
                    endpoint && (
                        <>
                            {endpoint.status === 'ENABLED' && (
                                <Button size="sm" variant="primary" onClick={() => void sendTestEvent()} loading={testing} icon={icon('fa-paper-plane')}>
                                    Send test event
                                </Button>
                            )}
                            <Button size="sm" onClick={() => setEditing(true)} icon={icon('fa-pen-to-square')}>
                                Edit
                            </Button>
                            <Dropdown position="bottom" align="end">
                                <Dropdown.Trigger>
                                    <Button size="sm" square icon={icon('fa-ellipsis')} aria-label="More actions" />
                                </Dropdown.Trigger>
                                <Dropdown.Menu>
                                    {endpoint.status === 'ENABLED' ? (
                                        <Dropdown.Item onClick={disableNow} icon={icon('fa-circle-pause')}>
                                            Disable
                                        </Dropdown.Item>
                                    ) : (
                                        <Dropdown.Item onClick={() => void enableNow()} icon={icon('fa-circle-play')}>
                                            Enable
                                        </Dropdown.Item>
                                    )}
                                    <Dropdown.Item onClick={() => setRotating(true)} icon={icon('fa-arrows-rotate')}>
                                        Rotate secret
                                    </Dropdown.Item>
                                    <Dropdown.Separator />
                                    <Dropdown.Item variant="danger" onClick={deleteNow} icon={icon('fa-trash-can')}>
                                        Delete
                                    </Dropdown.Item>
                                </Dropdown.Menu>
                            </Dropdown>
                        </>
                    )
                }
            />

            {!endpoint ? (
                <Section heading="Endpoint">
                    <Unavailable error={!loading ? error : null} missing={Boolean(current) && !endpoint} what="endpoint">
                        <FieldsPlaceholder count={3} />
                    </Unavailable>
                </Section>
            ) : (
                <>
                    {endpoint.status === 'DISABLED' ? (
                        <Callout
                            variant="secondary"
                            icon={icon('fa-circle-pause')}
                            heading={
                                <>
                                    {endpoint.disabledReason ? disabledReasons[endpoint.disabledReason] : 'Disabled'}
                                    {endpoint.disabledAt && (
                                        <span className="text-fg-subtle font-normal"> · {formatDistanceToNowStrict(parseISO(endpoint.disabledAt), {addSuffix: true})}</span>
                                    )}
                                </>
                            }
                            text={
                                <>
                                    {endpoint.disabledReason === 'FAILING' && 'Every delivery failed for days, so it stopped receiving events. '}
                                    It receives no events until you enable it, and events that happen meanwhile are not sent to it later. Deliveries that were pending when it
                                    was disabled are cancelled, resend those from the log below. An event the team&apos;s other endpoints received can be sent to it from the{' '}
                                    <a href="#" onClick={event => (event.preventDefault(), navigate(eventsPath))} className="font-medium underline">
                                        events page
                                    </a>
                                    .
                                </>
                            }
                            actions={
                                <Button size="sm" onClick={() => void enableNow()}>
                                    Enable
                                </Button>
                            }
                        />
                    ) : (
                        endpoint.failingSince && (
                            <Callout
                                variant="danger"
                                icon={icon('fa-triangle-exclamation')}
                                heading={`Failing since ${formatDistanceToNowStrict(parseISO(endpoint.failingSince), {addSuffix: true})}`}
                                text="Deliveries keep failing and are retried for about three days. If every delivery fails for days, the endpoint is disabled."
                            />
                        )
                    )}

                    <div className="grid gap-4 lg:grid-cols-3">
                        <Section heading="Endpoint" className="flex flex-col lg:col-span-2" bodyClassName="flex-1">
                            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
                                <dt className="text-fg-subtle">URL</dt>
                                <dd className="text-fg font-mono break-all">{endpoint.url}</dd>
                                <dt className="text-fg-subtle">Description</dt>
                                <dd className="text-fg">{endpoint.description ?? '—'}</dd>
                                <dt className="text-fg-subtle">Status</dt>
                                <dd>
                                    <Badge size="sm" color={endpointStatuses[endpoint.status].color}>
                                        {endpointStatuses[endpoint.status].label}
                                    </Badge>
                                </dd>
                                <dt className="text-fg-subtle">Events</dt>
                                <dd className="flex flex-wrap gap-1">
                                    {endpoint.receivesAllEvents ? (
                                        <span className="text-fg">All events</span>
                                    ) : (
                                        endpoint.events.map(type => (
                                            <Badge key={type} size="sm" className="font-mono">
                                                {type}
                                            </Badge>
                                        ))
                                    )}
                                </dd>
                                <dt className="text-fg-subtle">ID</dt>
                                <dd className="text-fg-subtle font-mono text-xs/5">{endpoint.id}</dd>
                            </dl>
                        </Section>
                        <SigningSecret endpoint={endpoint} />
                    </div>

                    <Section
                        heading="Activity"
                        actions={
                            <Radio.Group variant="segmented" size="sm" aria-label="Time range" value={range} onValueChange={value => setRange(value as StatsRange)}>
                                {RANGES.map(option => (
                                    <Radio key={option.value} value={option.value} label={option.label} />
                                ))}
                            </Radio.Group>
                        }
                        panels
                    >
                        <div className="grid gap-1 lg:grid-cols-2">
                            <ChartPanel
                                heading="Delivery attempts"
                                value={stats?.successRate == null ? '—' : `${stats.successRate}%`}
                                note={stats ? `succeeded of ${plural(stats.attempts, 'attempt')}` : ''}
                            >
                                {stats && (
                                    <BarChart
                                        label="Delivery attempts per period, succeeded and failed"
                                        buckets={stats.buckets}
                                        stacked
                                        days={days}
                                        series={[
                                            {
                                                label: 'Succeeded',
                                                value: bucket => bucket.succeeded,
                                                fill: 'fill-green-500 dark:fill-green-400',
                                                swatch: 'bg-green-500 dark:bg-green-400',
                                            },
                                            {label: 'Failed', value: bucket => bucket.failed, fill: 'fill-red-500 dark:fill-red-400', swatch: 'bg-red-500 dark:bg-red-400'},
                                        ]}
                                    />
                                )}
                            </ChartPanel>
                            <ChartPanel heading="Response time" value={stats?.averageMs == null ? '—' : `${stats.averageMs.toLocaleString()} ms`} note="on average">
                                {stats && (
                                    <BarChart
                                        label="Response time per period, average and slowest"
                                        buckets={stats.buckets}
                                        days={days}
                                        unit=" ms"
                                        series={[
                                            {
                                                label: 'Average',
                                                value: bucket => bucket.averageMs ?? 0,
                                                fill: 'fill-blue-600 dark:fill-blue-400',
                                                swatch: 'bg-blue-600 dark:bg-blue-400',
                                            },
                                            {
                                                label: 'Slowest',
                                                value: bucket => bucket.maxMs ?? 0,
                                                fill: 'fill-blue-300 dark:fill-sky-200',
                                                swatch: 'bg-blue-300 dark:bg-sky-200',
                                            },
                                        ]}
                                    />
                                )}
                            </ChartPanel>
                        </div>
                    </Section>

                    <Section
                        heading="Deliveries"
                        actions={<div className="flex gap-2 max-sm:hidden">{deliveryFilters}</div>}
                        subheading={
                            filtered && deliveries ? (
                                <>
                                    {deliveries.paginatorInfo.total.toLocaleString()} {deliveries.paginatorInfo.total === 1 ? 'delivery matches' : 'deliveries match'}.{' '}
                                    <button type="button" onClick={resetFilters} className="text-brand-600 cursor-pointer font-medium hover:underline">
                                        Show all
                                    </button>
                                </>
                            ) : undefined
                        }
                        footer={
                            deliveries &&
                            deliveries.paginatorInfo.lastPage > 1 && (
                                <Pagination
                                    paginator={{
                                        current_page: deliveries.paginatorInfo.currentPage,
                                        last_page: deliveries.paginatorInfo.lastPage,
                                        total: deliveries.paginatorInfo.total,
                                        from: deliveries.paginatorInfo.firstItem ?? null,
                                        to: deliveries.paginatorInfo.lastItem ?? null,
                                    }}
                                    onPageChange={setPage}
                                />
                            )
                        }
                    >
                        {/* In the header from small screens up, above the table on phones where they would run into the heading */}
                        <div className="mb-3 flex flex-wrap gap-2 sm:hidden">{deliveryFilters}</div>
                        {!deliveries ? (
                            <RowsPlaceholder count={3} actions={false} />
                        ) : deliveries.data.length === 0 ? (
                            <Text className="py-2">{filtered ? 'No deliveries match.' : 'No deliveries yet. Send a test event to check the endpoint receives them.'}</Text>
                        ) : (
                            <Table bleed className={!data && previousData ? 'opacity-60 transition-opacity' : ''}>
                                <Table.Columns>
                                    <Table.Column className="w-28">Status</Table.Column>
                                    <Table.Column>Event</Table.Column>
                                    <Table.Column className="max-sm:hidden">Response</Table.Column>
                                    <Table.Column className="max-md:hidden">Attempts</Table.Column>
                                    <Table.Column>Created</Table.Column>
                                </Table.Columns>
                                <Table.Rows>
                                    {deliveries.data.map(delivery => (
                                        <Table.Row
                                            key={delivery.id}
                                            className="cursor-pointer hover:bg-zinc-900/3 dark:hover:bg-white/3"
                                            onClick={() => setShownDelivery(delivery.id)}
                                        >
                                            <Table.Cell>
                                                <Badge size="sm" color={deliveryStatuses[delivery.status].color}>
                                                    {deliveryStatuses[delivery.status].label}
                                                </Badge>
                                            </Table.Cell>
                                            <Table.Cell className="whitespace-normal">
                                                <button
                                                    type="button"
                                                    className="text-fg hover:text-brand-500 cursor-pointer text-start font-mono text-sm"
                                                    onClick={event => (event.stopPropagation(), setShownDelivery(delivery.id))}
                                                >
                                                    {delivery.event.type}
                                                </button>
                                                <div className="text-fg-subtle font-mono text-xs">{delivery.event.id}</div>
                                            </Table.Cell>
                                            <Table.Cell className="max-sm:hidden">
                                                {delivery.lastResponseStatus !== null ? (
                                                    <span
                                                        className={`font-mono tabular-nums ${delivery.lastResponseStatus < 300 ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`}
                                                    >
                                                        {delivery.lastResponseStatus}
                                                    </span>
                                                ) : delivery.attempts > 0 ? (
                                                    <span className="text-red-700 dark:text-red-400">No response</span>
                                                ) : (
                                                    <span className="text-fg-subtle">—</span>
                                                )}
                                            </Table.Cell>
                                            <Table.Cell className="whitespace-nowrap max-md:hidden">
                                                <span className="tabular-nums">{delivery.attempts}</span>
                                                {delivery.status === 'PENDING' && delivery.attempts > 0 && delivery.nextAttemptAt && (
                                                    <div className="text-fg-subtle text-xs">
                                                        next {formatDistanceToNowStrict(parseISO(delivery.nextAttemptAt), {addSuffix: true})}
                                                    </div>
                                                )}
                                            </Table.Cell>
                                            <Table.Cell className="whitespace-nowrap">
                                                <Timestamp value={delivery.createdAt} />
                                                <div className="text-fg-subtle text-xs">{format(parseISO(delivery.createdAt), 'MMM d, HH:mm:ss')}</div>
                                            </Table.Cell>
                                        </Table.Row>
                                    ))}
                                </Table.Rows>
                            </Table>
                        )}
                    </Section>

                    <StandardWebhooksNote>Deliveries and their attempts are kept for {current?.webhookRetentionDays ?? 30} days.</StandardWebhooksNote>

                    <EndpointForm
                        open={editing}
                        onClose={() => setEditing(false)}
                        eventTypes={current?.webhookEventTypes ?? []}
                        endpoint={endpoint}
                        onSaved={() => {
                            setEditing(false);
                            toast({variant: 'success', heading: 'Endpoint saved', text: 'The endpoint receives its events at the new settings.'});
                        }}
                    />
                    <RotateSecretModal endpoint={endpoint} open={rotating} onClose={() => setRotating(false)} />
                </>
            )}

            <DeliveryDetails deliveryId={shownDelivery} onClose={() => setShownDelivery(null)} onResent={() => void refetch()} />
        </div>
    );
}

/** One chart of the activity section, with its headline number, on an inset panel of the section like a tile. */
function ChartPanel({heading, value, note, children}: {heading: string; value: string; note: string; children: ReactNode}) {
    return (
        <Card.Body className="min-w-0">
            <div className="text-fg text-sm font-medium">{heading}</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <span className="text-fg text-2xl font-semibold tabular-nums">{value}</span>
                <Text size="sm">{note}</Text>
            </div>
            <div className="mt-3">{children}</div>
        </Card.Body>
    );
}
