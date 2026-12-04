<?php

namespace ChiefTools\SDK\Webhook\Outbound\Actions;

use ChiefTools\SDK\ServiceProvider;
use ChiefTools\SDK\Webhook\Outbound\Webhooks;
use Illuminate\Validation\ValidationException;
use ChiefTools\SDK\Webhook\Outbound\WebhookConfig;
use ChiefTools\SDK\Webhook\Outbound\Models\Delivery;
use ChiefTools\SDK\Webhook\Outbound\Models\Endpoint;
use ChiefTools\SDK\Webhook\Outbound\Enums\BuiltInEvent;

/**
 * Sends a `webhook_endpoint.test` event to one endpoint, to check it receives and verifies deliveries.
 */
class SendTestEvent
{
    public function __construct(
        private readonly Webhooks $webhooks,
    ) {}

    /** The type in the webhooks GraphQL schema whose result is the test event's `data`, in apps with GraphQL payloads. */
    public const string GRAPHQL_PAYLOAD_TYPE = 'WebhookTestEvent';

    /** The fragment on `WebhookTestEvent` whose result is the test event's `data`, in apps with GraphQL payloads. */
    public static function graphqlDocument(): string
    {
        return (string)file_get_contents(ServiceProvider::basePath('resources/graphql/webhooks/webhook_endpoint.test.graphql'));
    }

    /** @throws \Illuminate\Validation\ValidationException */
    public function handle(Endpoint $endpoint): Delivery
    {
        if (!$endpoint->isEnabled()) {
            throw ValidationException::withMessages([
                'endpoint' => 'Enable the endpoint to send it a test event.',
            ]);
        }

        // Apps whose payloads are built with GraphQL send the result of the SDK's fragment on `WebhookTestEvent`
        if (WebhookConfig::graphqlPayloads()) {
            return $this->webhooks->sendGraphQLTo($endpoint, BuiltInEvent::TEST, self::GRAPHQL_PAYLOAD_TYPE, self::graphqlDocument(), ['endpoint' => $endpoint]);
        }

        return $this->webhooks->sendTo($endpoint, BuiltInEvent::TEST, [
            'id'          => $endpoint->formatted_id,
            'url'         => $endpoint->url,
            'description' => $endpoint->description,
        ]);
    }
}
