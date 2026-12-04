import {gql, type TypedDocumentNode} from '@apollo/client';

// The documents of the webhooks pages on the SDK's webhooks GraphQL API (`routes/graphql/webhooks.graphql`), with types
// written by hand: the app's own codegen does not see the SDK.

export type EndpointStatus = 'ENABLED' | 'DISABLED';
export type DisabledReason = 'MANUAL' | 'FAILING';
export type DeliveryStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
export type AttemptError = 'TIMEOUT' | 'CONNECTION' | 'BLOCKED' | 'REDIRECT';
export type StatsRange = 'LAST_24_HOURS' | 'LAST_7_DAYS' | 'LAST_30_DAYS';

export type MutationStatus = {success: boolean; errors?: Array<{name: string; messages?: string[] | null}> | null};

/** A `JSON` field of the API, which arrives encoded, decoded; `null` when it is no valid JSON. */
export function decodeJson<T = unknown>(value: string | null | undefined): T | null {
    if (value === null || value === undefined) {
        return null;
    }

    try {
        return JSON.parse(value) as T;
    } catch {
        return null;
    }
}

export type EventType = {type: string; group: string; description: string};

export type Endpoint = {
    __typename?: 'WebhookEndpoint';
    id: string;
    url: string;
    description: string | null;
    events: string[];
    receivesAllEvents: boolean;
    status: EndpointStatus;
    disabledReason: DisabledReason | null;
    disabledAt: string | null;
    failingSince: string | null;
    previousSecretExpiresAt: string | null;
    createdAt: string;
};

export type StatsBucket = {startsAt: string; attempts: number; succeeded: number; failed: number; averageMs: number | null; maxMs: number | null};

export type Stats = {attempts: number; succeeded: number; failed: number; successRate: number | null; averageMs: number | null; buckets: StatsBucket[]};

export type PaginatorInfo = {currentPage: number; lastPage: number; total: number; firstItem: number | null; lastItem: number | null};

export type DeliveryRow = {
    id: string;
    status: DeliveryStatus;
    attempts: number;
    nextAttemptAt: string | null;
    lastResponseStatus: number | null;
    createdAt: string;
    event: {id: string; type: string};
};

export type Attempt = {
    number: number;
    manual: boolean;
    succeeded: boolean;
    attemptedAt: string;
    durationMs: number | null;
    error: AttemptError | null;
    errorMessage: string | null;
    /** JSON, encoded like every `JSON` field of the API. */
    requestHeaders: string;
    response: {status: number; headers: string; body: string | null; truncated: boolean} | null;
};

const ENDPOINT_FIELDS = gql`
    fragment ChiefWebhookEndpointFields on WebhookEndpoint {
        id
        url
        description
        events
        receivesAllEvents
        status
        disabledReason
        disabledAt
        failingSince
        previousSecretExpiresAt
        createdAt
    }
`;

const PAGINATOR_FIELDS = gql`
    fragment ChiefWebhookPaginatorFields on PaginatorInfo {
        currentPage
        lastPage
        total
        firstItem
        lastItem
    }
`;

export const ENDPOINTS: TypedDocumentNode<
    {
        team: {
            id: string;
            webhookEndpointsLimit: number;
            webhookEndpoints: Array<Endpoint & {stats: Pick<Stats, 'attempts' | 'successRate'> & {buckets: Array<Pick<StatsBucket, 'startsAt' | 'succeeded' | 'failed'>>}}>;
        } | null;
        webhookEventTypes: EventType[];
    },
    Record<string, never>
> = gql`
    query chiefWebhookEndpoints {
        team {
            id
            webhookEndpointsLimit
            webhookEndpoints {
                ...ChiefWebhookEndpointFields
                stats(range: LAST_24_HOURS) {
                    attempts
                    successRate
                    buckets {
                        startsAt
                        succeeded
                        failed
                    }
                }
            }
        }
        webhookEventTypes {
            type
            group
            description
        }
    }
    ${ENDPOINT_FIELDS}
`;

export const ENDPOINT: TypedDocumentNode<
    {
        team: {
            id: string;
            webhookEndpoint:
                | (Endpoint & {
                      stats: Stats;
                      deliveries: {data: DeliveryRow[]; paginatorInfo: PaginatorInfo};
                  })
                | null;
        } | null;
        webhookEventTypes: EventType[];
        webhookRetentionDays: number;
    },
    {id: string; range: StatsRange; status: DeliveryStatus | null; eventType: string | null; page: number}
> = gql`
    query chiefWebhookEndpoint($id: ID!, $range: WebhookStatsRange!, $status: WebhookDeliveryStatus, $eventType: String, $page: Int!) {
        team {
            id
            webhookEndpoint(id: $id) {
                ...ChiefWebhookEndpointFields
                stats(range: $range) {
                    attempts
                    succeeded
                    failed
                    successRate
                    averageMs
                    buckets {
                        startsAt
                        attempts
                        succeeded
                        failed
                        averageMs
                        maxMs
                    }
                }
                deliveries(first: 25, page: $page, status: $status, eventType: $eventType) {
                    data {
                        id
                        status
                        attempts
                        nextAttemptAt
                        lastResponseStatus
                        createdAt
                        event {
                            id
                            type
                        }
                    }
                    paginatorInfo {
                        ...ChiefWebhookPaginatorFields
                    }
                }
            }
        }
        webhookEventTypes {
            type
            group
            description
        }
        webhookRetentionDays
    }
    ${ENDPOINT_FIELDS}
    ${PAGINATOR_FIELDS}
`;

/** The signing secret, only asked for when someone reveals it (it needs the write scope). */
export const ENDPOINT_SECRET: TypedDocumentNode<{team: {id: string; webhookEndpoint: {id: string; secret: string} | null} | null}, {id: string}> = gql`
    query chiefWebhookEndpointSecret($id: ID!) {
        team {
            id
            webhookEndpoint(id: $id) {
                id
                secret
            }
        }
    }
`;

/** Reads a secret Apollo already has, such as the one the mutation that added the endpoint returned. */
export const CACHED_SECRET: TypedDocumentNode<{secret?: string | null}> = gql`
    fragment ChiefWebhookEndpointCachedSecret on WebhookEndpoint {
        secret
    }
`;

export const DELIVERY: TypedDocumentNode<
    {
        team: {
            id: string;
            webhookDelivery: {
                id: string;
                status: DeliveryStatus;
                attempts: number;
                nextAttemptAt: string | null;
                createdAt: string;
                endpoint: {id: string; url: string; status: EndpointStatus};
                event: {id: string; type: string; payload: string; createdAt: string};
                attemptLog: Attempt[];
            } | null;
        } | null;
    },
    {id: string}
> = gql`
    query chiefWebhookDelivery($id: ID!) {
        team {
            id
            webhookDelivery(id: $id) {
                id
                status
                attempts
                nextAttemptAt
                createdAt
                endpoint {
                    id
                    url
                    status
                }
                event {
                    id
                    type
                    payload
                    createdAt
                }
                attemptLog {
                    number
                    manual
                    succeeded
                    attemptedAt
                    durationMs
                    error
                    errorMessage
                    requestHeaders
                    response {
                        status
                        headers
                        body
                        truncated
                    }
                }
            }
        }
    }
`;

export type EventRow = {id: string; type: string; createdAt: string; deliveries: Array<{id: string; status: DeliveryStatus}>};

export const EVENTS: TypedDocumentNode<
    {
        team: {
            id: string;
            webhookEvents: {data: EventRow[]; paginatorInfo: PaginatorInfo};
        } | null;
        webhookEventTypes: EventType[];
        webhookRetentionDays: number;
    },
    {type: string | null; page: number}
> = gql`
    query chiefWebhookEvents($type: String, $page: Int!) {
        team {
            id
            webhookEvents(first: 25, page: $page, type: $type) {
                data {
                    id
                    type
                    createdAt
                    deliveries {
                        id
                        status
                    }
                }
                paginatorInfo {
                    ...ChiefWebhookPaginatorFields
                }
            }
        }
        webhookEventTypes {
            type
            group
            description
        }
        webhookRetentionDays
    }
    ${PAGINATOR_FIELDS}
`;

export const EVENT: TypedDocumentNode<
    {
        team: {
            id: string;
            webhookEvent: {
                id: string;
                type: string;
                createdAt: string;
                payload: string;
                deliveries: Array<{id: string; status: DeliveryStatus; endpoint: {id: string}}>;
            } | null;
            webhookEndpoints: Array<Pick<Endpoint, 'id' | 'url' | 'status'>>;
        } | null;
    },
    {id: string}
> = gql`
    query chiefWebhookEvent($id: ID!) {
        team {
            id
            webhookEvent(id: $id) {
                id
                type
                createdAt
                payload
                deliveries {
                    id
                    status
                    endpoint {
                        id
                    }
                }
            }
            webhookEndpoints {
                id
                url
                status
            }
        }
    }
`;

type EndpointPayload = {response: {endpoint: (Endpoint & {secret?: string}) | null; status: MutationStatus} | null};
type DeliveryPayload = {response: {delivery: {id: string} | null; status: MutationStatus} | null};

const STATUS_FIELDS = gql`
    fragment ChiefWebhookMutationStatus on MutationStatus {
        success
        errors {
            name
            messages
        }
    }
`;

export const CREATE_ENDPOINT: TypedDocumentNode<EndpointPayload, {input: {url: string; description: string | null; events: string[]}}> = gql`
    mutation chiefWebhookEndpointCreate($input: WebhookEndpointCreateInput!) {
        response: webhookEndpointCreate(input: $input) {
            endpoint {
                ...ChiefWebhookEndpointFields
                secret
            }
            status {
                ...ChiefWebhookMutationStatus
            }
        }
    }
    ${ENDPOINT_FIELDS}
    ${STATUS_FIELDS}
`;

export const UPDATE_ENDPOINT: TypedDocumentNode<EndpointPayload, {input: {id: string; url: string; description: string | null; events: string[]}}> = gql`
    mutation chiefWebhookEndpointUpdate($input: WebhookEndpointUpdateInput!) {
        response: webhookEndpointUpdate(input: $input) {
            endpoint {
                ...ChiefWebhookEndpointFields
            }
            status {
                ...ChiefWebhookMutationStatus
            }
        }
    }
    ${ENDPOINT_FIELDS}
    ${STATUS_FIELDS}
`;

/** One document per endpoint action that takes only the ID, by the name of its mutation field. */
function endpointAction(field: 'webhookEndpointDelete' | 'webhookEndpointEnable' | 'webhookEndpointDisable'): TypedDocumentNode<EndpointPayload, {id: string}> {
    return gql`
        mutation chiefWebhook_${field}($id: ID!) {
            response: ${field}(input: {id: $id}) {
                endpoint {
                    ...ChiefWebhookEndpointFields
                }
                status {
                    ...ChiefWebhookMutationStatus
                }
            }
        }
        ${ENDPOINT_FIELDS}
        ${STATUS_FIELDS}
    `;
}

export const DELETE_ENDPOINT = endpointAction('webhookEndpointDelete');
export const ENABLE_ENDPOINT = endpointAction('webhookEndpointEnable');
export const DISABLE_ENDPOINT = endpointAction('webhookEndpointDisable');

export const ROTATE_SECRET: TypedDocumentNode<EndpointPayload, {id: string; replacePrevious: boolean}> = gql`
    mutation chiefWebhookEndpointRotateSecret($id: ID!, $replacePrevious: Boolean!) {
        response: webhookEndpointRotateSecret(input: {id: $id, replacePrevious: $replacePrevious}) {
            endpoint {
                ...ChiefWebhookEndpointFields
                secret
            }
            status {
                ...ChiefWebhookMutationStatus
            }
        }
    }
    ${ENDPOINT_FIELDS}
    ${STATUS_FIELDS}
`;

export const SEND_TEST: TypedDocumentNode<DeliveryPayload, {id: string}> = gql`
    mutation chiefWebhookEndpointSendTest($id: ID!) {
        response: webhookEndpointSendTest(input: {id: $id}) {
            delivery {
                id
            }
            status {
                ...ChiefWebhookMutationStatus
            }
        }
    }
    ${STATUS_FIELDS}
`;

export const RESEND_DELIVERY: TypedDocumentNode<DeliveryPayload, {id: string}> = gql`
    mutation chiefWebhookDeliveryResend($id: ID!) {
        response: webhookDeliveryResend(input: {id: $id}) {
            delivery {
                id
            }
            status {
                ...ChiefWebhookMutationStatus
            }
        }
    }
    ${STATUS_FIELDS}
`;

export const RESEND_EVENT: TypedDocumentNode<DeliveryPayload, {id: string; endpointId: string}> = gql`
    mutation chiefWebhookEventResend($id: ID!, $endpointId: ID!) {
        response: webhookEventResend(input: {id: $id, endpointId: $endpointId}) {
            delivery {
                id
            }
            status {
                ...ChiefWebhookMutationStatus
            }
        }
    }
    ${STATUS_FIELDS}
`;

/** The test event every app sends, which endpoints never subscribe to but deliveries and events can be of. */
export const TEST_EVENT_TYPE = 'webhook_endpoint.test';
