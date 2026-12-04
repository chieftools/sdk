<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Resolvers;

use ChiefTools\SDK\Webhook\Outbound\Webhooks;
use ChiefTools\SDK\Webhook\Outbound\Contracts\WebhookEventType;
use ChiefTools\SDK\Webhook\Outbound\Contracts\GraphQLWebhookEventType;

/**
 * The events endpoints can subscribe to, with the GraphQL type and fragment their payload's `data` is built with.
 */
final class EventTypes
{
    public function __construct(
        private readonly Webhooks $webhooks,
    ) {}

    /** @return list<array{type: string, group: string, description: string, payloadType: string|null, document: string|null}> */
    public function __invoke(): array
    {
        return array_map(static fn (WebhookEventType $type): array => [
            'type'        => (string)$type->value,
            'group'       => $type->group(),
            'description' => $type->description(),
            'payloadType' => $type instanceof GraphQLWebhookEventType ? $type->payloadType() : null,
            'document'    => $type instanceof GraphQLWebhookEventType ? trim($type->payloadDocument()) : null,
        ], $this->webhooks->eventTypes());
    }
}
