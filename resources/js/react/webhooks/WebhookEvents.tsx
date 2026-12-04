import {useMutation, useQuery} from '@apollo/client/react';
import {Badge, Button, Callout, Heading, Modal, Pagination, Select, Skeleton, Table, Text, toast} from '@fluxui-dev/react';
import {format, parseISO} from 'date-fns';
import {useState} from 'react';

import {ChiefLink} from '../link';
import {confirmAction, escapeHtml} from '../ui/confirm';
import {RowsPlaceholder} from '../ui/Loading';
import {PageHeader} from '../ui/PageHeader';
import {Section} from '../ui/Section';
import {Timestamp} from '../ui/Timestamp';
import {Unavailable} from '../ui/Unavailable';

import {CodeBlock} from './Code';
import {useWebhooks, useWebhooksTitle} from './context';
import {EVENT, EVENTS, RESEND_EVENT, TEST_EVENT_TYPE, type DeliveryStatus, type EventRow} from './graphql';
import {deliveryStatuses} from './labels';

/** How the deliveries of an event went, as badges: succeeded, failed and pending. */
function DeliveryCounts({deliveries}: {deliveries: EventRow['deliveries']}) {
    const count = (status: DeliveryStatus) => deliveries.filter(delivery => delivery.status === status).length;
    const shown: Array<[DeliveryStatus, string]> = [
        ['SUCCEEDED', 'succeeded'],
        ['FAILED', 'failed'],
        ['PENDING', 'pending'],
        ['CANCELLED', 'cancelled'],
    ];

    if (deliveries.length === 0) {
        return <span className="text-fg-subtle text-xs">None</span>;
    }

    return (
        <div className="flex flex-wrap gap-1">
            {shown.map(([status, label]) =>
                count(status) > 0 ? (
                    <Badge key={status} size="sm" color={deliveryStatuses[status].color}>
                        {count(status)} {label}
                    </Badge>
                ) : null
            )}
        </div>
    );
}

/** An event with its payload and its deliveries per endpoint, and sending it to an endpoint (again). */
function EventDetails({eventId, onClose}: {eventId: string; onClose: () => void}) {
    const {endpointPath} = useWebhooks();
    const {data, error, loading, refetch} = useQuery(EVENT, {variables: {id: eventId}, fetchPolicy: 'cache-and-network'});
    const event = data?.team?.webhookEvent ?? null;
    const endpoints = data?.team?.webhookEndpoints ?? [];
    const [resend] = useMutation(RESEND_EVENT);
    const [busy, setBusy] = useState<string | null>(null);

    const send = (endpoint: {id: string; url: string}, again: boolean) =>
        event &&
        confirmAction({
            title: `${again ? 'Resend' : 'Send'} this event?`,
            text: `It is sent to ${escapeHtml(endpoint.url)} right away.`,
            confirm: again ? 'Resend' : 'Send',
            icon: 'fa-paper-plane',
            failure: 'The event could not be sent, please try again.',
            onBusy: sending => setBusy(sending ? endpoint.id : null),
            run: async () => {
                const status = (await resend({variables: {id: event.id, endpointId: endpoint.id}})).data?.response?.status;

                if (!status?.success) {
                    return status?.errors?.[0]?.messages?.[0] ?? false;
                }

                toast({variant: 'success', text: `Sent to ${endpoint.url}, its delivery shows up on the endpoint's page.`});
                void refetch();

                return true;
            },
        });

    return (
        <div>
            <div className="border-line flex items-center gap-2 border-b py-2 ps-5 pe-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <Heading className="font-mono">{event?.type ?? 'Event'}</Heading>
                    {event && (
                        <>
                            <span className="text-fg-subtle font-mono text-xs">{event.id}</span>
                            <span className="text-fg-subtle text-xs">· {format(parseISO(event.createdAt), 'MMM d, yyyy HH:mm:ss')}</span>
                        </>
                    )}
                </div>
                <Button size="sm" variant="ghost" square onClick={onClose} aria-label="Close" icon={<i className="fal fa-fw fa-xmark" aria-hidden="true" />} />
            </div>

            {!event ? (
                <div className="p-5">
                    <Unavailable error={!loading ? error : null} missing={Boolean(data) && !event} what="event">
                        <Skeleton.Group animate="pulse" className="space-y-2">
                            <Skeleton.Line className="w-64" />
                            <Skeleton.Line className="w-48" />
                        </Skeleton.Group>
                    </Unavailable>
                </div>
            ) : (
                <>
                    <div className="text-fg bg-zinc-50 px-5 py-1.5 text-xs font-medium dark:bg-black/20">Deliveries</div>
                    <div className="divide-line border-line divide-y border-t">
                        {endpoints.length === 0 && <p className="text-fg-subtle px-5 py-2.5 text-xs">The team has no endpoints.</p>}
                        {endpoints.map(endpoint => {
                            const deliveries = event.deliveries.filter(delivery => delivery.endpoint.id === endpoint.id);

                            return (
                                <div key={endpoint.id} className="flex flex-col gap-2 px-5 py-2.5 text-xs sm:flex-row sm:items-center sm:gap-4">
                                    <div className="min-w-0 flex-1">
                                        <ChiefLink href={endpointPath(endpoint.id)} className="text-fg block truncate font-mono hover:underline">
                                            {endpoint.url}
                                        </ChiefLink>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {deliveries.length === 0 ? (
                                            <span className="text-fg-subtle">Not sent</span>
                                        ) : (
                                            deliveries.map(delivery => (
                                                <Badge key={delivery.id} size="sm" color={deliveryStatuses[delivery.status].color}>
                                                    {deliveryStatuses[delivery.status].label}
                                                </Badge>
                                            ))
                                        )}
                                        {endpoint.status === 'ENABLED' && (
                                            <Button
                                                size="xs"
                                                variant="subtle"
                                                loading={busy === endpoint.id}
                                                onClick={() => send(endpoint, deliveries.length > 0)}
                                                icon={<i className="fal fa-fw fa-paper-plane" aria-hidden="true" />}
                                            >
                                                {deliveries.length > 0 ? 'Resend' : 'Send'}
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    <CodeBlock label="Payload" body={event.payload} />
                </>
            )}
        </div>
    );
}

/** The team's events, newest first, with the payload and deliveries of each. Mount it at `{basePath}/events`. */
export function WebhookEvents({icon: pageIcon = 'fa-satellite-dish'}: {icon?: string}) {
    useWebhooksTitle('Events · Webhooks');

    const {crumbs} = useWebhooks();
    const [type, setType] = useState('');
    const [page, setPage] = useState(1);
    const [shown, setShown] = useState<string | null>(null);
    const {data, previousData, loading, error} = useQuery(EVENTS, {variables: {type: type || null, page}, fetchPolicy: 'cache-and-network', pollInterval: 30_000});
    const current = data ?? previousData;
    const events = current?.team?.webhookEvents ?? null;

    const typeFilter = (
        <>
            {type && (
                <button
                    type="button"
                    onClick={() => (setType(''), setPage(1))}
                    className="text-brand-600 cursor-pointer text-sm font-medium whitespace-nowrap hover:underline"
                >
                    Show all
                </button>
            )}
            <Select size="sm" aria-label="Event type" value={type} onChange={event => (setType(event.target.value), setPage(1))} className="w-auto! min-w-56">
                <Select.Option value="">Any event</Select.Option>
                {current?.webhookEventTypes.map(eventType => (
                    <Select.Option key={eventType.type} value={eventType.type}>
                        {eventType.type}
                    </Select.Option>
                ))}
                <Select.Option value={TEST_EVENT_TYPE}>{TEST_EVENT_TYPE}</Select.Option>
            </Select>
        </>
    );

    return (
        <div className="space-y-4">
            <PageHeader title="Events" icon={pageIcon} crumbs={crumbs({label: 'Events'})} />

            {error && !current && <Callout variant="danger" heading="The events could not be loaded" text={error.message} />}

            <Section
                heading="Events"
                actions={<div className="flex items-center gap-2 max-sm:hidden">{typeFilter}</div>}
                subheading={type ? undefined : 'Everything that happened that an endpoint received, with the payload it was sent.'}
                footer={
                    events &&
                    events.paginatorInfo.lastPage > 1 && (
                        <Pagination
                            paginator={{
                                current_page: events.paginatorInfo.currentPage,
                                last_page: events.paginatorInfo.lastPage,
                                total: events.paginatorInfo.total,
                                from: events.paginatorInfo.firstItem ?? null,
                                to: events.paginatorInfo.lastItem ?? null,
                            }}
                            onPageChange={setPage}
                        />
                    )
                }
            >
                {/* In the header from small screens up, above the table on phones where it would run into the heading */}
                <div className="mb-3 flex flex-wrap items-center gap-2 sm:hidden">{typeFilter}</div>
                {!events && loading ? (
                    <RowsPlaceholder count={3} actions={false} />
                ) : !events || events.data.length === 0 ? (
                    <Text className="py-2">{type ? 'No events of this type.' : 'No events yet. Events are only kept for teams with an endpoint that receives them.'}</Text>
                ) : (
                    <Table bleed className={!data && previousData ? 'opacity-60 transition-opacity' : ''}>
                        <Table.Columns>
                            <Table.Column>Event</Table.Column>
                            <Table.Column>Deliveries</Table.Column>
                            <Table.Column>Created</Table.Column>
                        </Table.Columns>
                        <Table.Rows>
                            {events.data.map(event => (
                                <Table.Row key={event.id} className="cursor-pointer hover:bg-zinc-900/3 dark:hover:bg-white/3" onClick={() => setShown(event.id)}>
                                    <Table.Cell className="whitespace-normal">
                                        <button
                                            type="button"
                                            className="text-fg hover:text-brand-500 cursor-pointer text-start font-mono text-sm"
                                            onClick={clicked => (clicked.stopPropagation(), setShown(event.id))}
                                        >
                                            {event.type}
                                        </button>
                                        <div className="text-fg-subtle font-mono text-xs">{event.id}</div>
                                    </Table.Cell>
                                    <Table.Cell>
                                        <DeliveryCounts deliveries={event.deliveries} />
                                    </Table.Cell>
                                    <Table.Cell className="whitespace-nowrap">
                                        <Timestamp value={event.createdAt} />
                                        <div className="text-fg-subtle text-xs">{format(parseISO(event.createdAt), 'MMM d, HH:mm:ss')}</div>
                                    </Table.Cell>
                                </Table.Row>
                            ))}
                        </Table.Rows>
                    </Table>
                )}
            </Section>

            <Text size="sm">Events are kept for {current?.webhookRetentionDays ?? 30} days.</Text>

            <Modal open={shown !== null} onOpenChange={open => !open && setShown(null)} closable={false} className="w-full max-w-3xl overflow-hidden p-0!">
                {shown && <EventDetails key={shown} eventId={shown} onClose={() => setShown(null)} />}
            </Modal>
        </div>
    );
}
