import {useMutation, useQuery} from '@apollo/client/react';
import {Badge, Button, Heading, Modal, Radio, Skeleton, toast} from '@fluxui-dev/react';
import {format, formatDistanceToNowStrict, parseISO} from 'date-fns';
import {useState} from 'react';

import {confirmAction, escapeHtml} from '../ui/confirm';
import {Unavailable} from '../ui/Unavailable';

import {CodeBlock, Headers} from './Code';
import {DELIVERY, RESEND_DELIVERY, type Attempt} from './graphql';
import {attemptErrors, deliveryStatuses} from './labels';

const stamp = (value: string) => format(parseISO(value), 'MMM d, yyyy HH:mm:ss');

/** One attempt in the list of a delivery's attempts. */
function AttemptItem({attempt, selected, onSelect}: {attempt: Attempt; selected: boolean; onSelect: () => void}) {
    return (
        <li>
            <button
                type="button"
                onClick={onSelect}
                aria-current={selected}
                className={`flex w-full cursor-pointer items-start gap-2 px-4 py-2.5 text-start text-xs hover:bg-zinc-900/3 dark:hover:bg-white/3 ${selected ? 'bg-zinc-900/5 dark:bg-white/8' : ''}`}
            >
                <span className={`mt-1 size-2 shrink-0 rounded-full ${attempt.succeeded ? 'bg-green-500' : 'bg-red-500'}`} aria-hidden="true" />
                <span className="min-w-0">
                    <span className="text-fg block font-medium">
                        Attempt {attempt.number}
                        {attempt.manual && <span className="text-fg-subtle font-normal"> (resent)</span>} ·{' '}
                        {attempt.response ? <span className="font-mono">{attempt.response.status}</span> : attempt.error ? attemptErrors[attempt.error] : 'Failed'}
                    </span>
                    <span className="text-fg-subtle block">
                        {format(parseISO(attempt.attemptedAt), 'MMM d, HH:mm:ss')}
                        {attempt.durationMs !== null && ` · ${attempt.durationMs.toLocaleString()} ms`}
                    </span>
                </span>
            </button>
        </li>
    );
}

/** A delivery with every attempt: the request and the endpoint's response of each, and resending it. */
function Details({deliveryId, onClose, onResent}: {deliveryId: string; onClose: () => void; onResent?: () => void}) {
    const [chosen, setChosen] = useState<number | null>(null);
    const [tab, setTab] = useState<'response' | 'request'>('response');
    const [resending, setResending] = useState(false);
    const [polling, setPolling] = useState(false);
    // Until it is delivered the attempts come in while the details are open
    const {data, error, loading, refetch} = useQuery(DELIVERY, {variables: {id: deliveryId}, fetchPolicy: 'cache-and-network', pollInterval: polling ? 3000 : 0});
    const delivery = data?.team?.webhookDelivery ?? null;
    const pending = delivery?.status === 'PENDING';
    const [resend] = useMutation(RESEND_DELIVERY);

    if (polling !== pending) {
        setPolling(pending);
    }

    const attempts = [...(delivery?.attemptLog ?? [])].reverse();
    const attempt = attempts.find(item => item.number === chosen) ?? attempts[0] ?? null;

    const resendNow = () =>
        delivery &&
        confirmAction({
            title: 'Send this event again?',
            text: `It is sent to ${escapeHtml(delivery.endpoint.url)} right away, as the next attempt.`,
            confirm: 'Resend',
            icon: 'fa-arrows-rotate',
            failure: 'The delivery could not be resent, please try again.',
            onBusy: setResending,
            run: async () => {
                const status = (await resend({variables: {id: delivery.id}})).data?.response?.status;

                if (!status?.success) {
                    return status?.errors?.[0]?.messages?.[0] ?? false;
                }

                setChosen(null);
                toast({variant: 'success', text: 'Sent again, the attempt shows up here in a moment.'});
                void refetch();
                onResent?.();

                return true;
            },
        });

    return (
        <div>
            <div className="border-line flex items-center gap-2 border-b py-2 ps-5 pe-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <Heading className="font-mono">{delivery?.event.type ?? 'Delivery'}</Heading>
                    {delivery && (
                        <Badge size="sm" color={deliveryStatuses[delivery.status].color} inset="top bottom">
                            {deliveryStatuses[delivery.status].label}
                        </Badge>
                    )}
                </div>
                {delivery?.endpoint.status === 'ENABLED' && (
                    <Button size="sm" onClick={resendNow} loading={resending} icon={<i className="fal fa-fw fa-arrows-rotate" aria-hidden="true" />}>
                        Resend
                    </Button>
                )}
                <Button size="sm" variant="ghost" square onClick={onClose} aria-label="Close" icon={<i className="fal fa-fw fa-xmark" aria-hidden="true" />} />
            </div>

            {!delivery ? (
                <div className="p-5">
                    <Unavailable error={!loading ? error : null} missing={Boolean(data) && !delivery} what="delivery">
                        <Skeleton.Group animate="pulse" className="space-y-2">
                            <Skeleton.Line className="w-64" />
                            <Skeleton.Line className="w-48" />
                        </Skeleton.Group>
                    </Unavailable>
                </div>
            ) : (
                <>
                    <dl className="grid gap-x-6 gap-y-1.5 px-5 py-3 text-xs sm:grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
                        <dt className="text-fg-subtle">Event</dt>
                        <dd className="text-fg font-mono break-all max-sm:mb-1">{delivery.event.id}</dd>
                        <dt className="text-fg-subtle">Delivery</dt>
                        <dd className="text-fg font-mono break-all max-sm:mb-1">{delivery.id}</dd>
                        <dt className="text-fg-subtle">Created</dt>
                        <dd className="text-fg max-sm:mb-1">{stamp(delivery.createdAt)}</dd>
                        <dt className="text-fg-subtle">{pending && delivery.attempts > 0 && delivery.nextAttemptAt ? 'Next retry' : 'Attempts'}</dt>
                        <dd className="text-fg max-sm:mb-1">
                            {pending && delivery.attempts > 0 && delivery.nextAttemptAt
                                ? formatDistanceToNowStrict(parseISO(delivery.nextAttemptAt), {addSuffix: true})
                                : delivery.attempts}
                        </dd>
                    </dl>

                    {attempts.length === 0 ? (
                        <p className="border-line text-fg-subtle flex items-center gap-2 border-t px-5 py-3 text-xs">
                            {pending ? (
                                <>
                                    <i className="fal fa-fw fa-circle-notch fa-spin text-blue-600 dark:text-blue-400" aria-hidden="true" />
                                    Sending the first attempt…
                                </>
                            ) : (
                                'No attempts were made, the endpoint was disabled before it.'
                            )}
                        </p>
                    ) : (
                        <div className="border-line grid border-t md:grid-cols-[13rem_minmax(0,1fr)]">
                            <ol className="border-line max-h-[32rem] overflow-y-auto max-md:border-b md:border-e" aria-label="Attempts, newest first">
                                {attempts.map(item => (
                                    <AttemptItem key={item.number} attempt={item} selected={item === attempt} onSelect={() => setChosen(item.number)} />
                                ))}
                            </ol>

                            {attempt && (
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 text-xs">
                                        <span className="text-fg-subtle">
                                            POST <span className="text-fg font-mono break-all">{delivery.endpoint.url}</span>
                                        </span>
                                        {attempt.errorMessage && (
                                            <span className={`font-mono break-all ${attempt.succeeded ? 'text-fg-muted' : 'text-red-600 dark:text-red-400'}`}>
                                                {attempt.errorMessage}
                                            </span>
                                        )}
                                    </div>

                                    <div className="border-line border-t px-5 py-2">
                                        <Radio.Group
                                            variant="segmented"
                                            size="sm"
                                            aria-label="Show the response or the request"
                                            value={tab}
                                            onValueChange={value => setTab(value === 'request' ? 'request' : 'response')}
                                        >
                                            <Radio value="response" label="Response" />
                                            <Radio value="request" label="Request" />
                                        </Radio.Group>
                                    </div>

                                    {tab === 'request' ? (
                                        <>
                                            <Headers headers={attempt.requestHeaders} className="border-line border-t" />
                                            <CodeBlock label="Body" body={delivery.event.payload} />
                                        </>
                                    ) : (
                                        <>
                                            <div className="border-line flex items-center gap-3 border-t px-5 py-2.5 text-xs">
                                                {attempt.response ? (
                                                    <span
                                                        className={`font-mono font-medium ${attempt.succeeded ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`}
                                                    >
                                                        HTTP {attempt.response.status}
                                                    </span>
                                                ) : (
                                                    <span className="font-medium text-red-700 dark:text-red-400">No response</span>
                                                )}
                                                {attempt.durationMs !== null && <span className="text-fg-subtle">{attempt.durationMs.toLocaleString()} ms</span>}
                                            </div>
                                            {attempt.response && (
                                                <>
                                                    <CodeBlock
                                                        label="Body"
                                                        body={attempt.response.body}
                                                        note={attempt.response.truncated && <span>· cut off at the kept size</span>}
                                                    />
                                                    <Headers headers={attempt.response.headers} collapsible className="border-line border-t" />
                                                </>
                                            )}
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

/** The details of a delivery in a modal, open while `deliveryId` is set. */
export function DeliveryDetails({deliveryId, onClose, onResent}: {deliveryId: string | null; onClose: () => void; onResent?: () => void}) {
    return (
        <Modal open={deliveryId !== null} onOpenChange={open => !open && onClose()} closable={false} className="w-full max-w-4xl overflow-hidden p-0!">
            {deliveryId && <Details key={deliveryId} deliveryId={deliveryId} onClose={onClose} onResent={onResent} />}
        </Modal>
    );
}
