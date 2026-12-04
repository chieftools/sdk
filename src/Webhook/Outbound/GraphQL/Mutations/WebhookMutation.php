<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Mutations;

use ChiefTools\SDK\GraphQL\Mutations\Mutation;
use Illuminate\Validation\ValidationException;
use ChiefTools\SDK\Webhook\Outbound\Models\Event;
use ChiefTools\SDK\Webhook\Outbound\Models\Delivery;
use ChiefTools\SDK\Webhook\Outbound\Models\Endpoint;
use ChiefTools\SDK\Webhook\Outbound\GraphQL\Concerns\ResolvesWebhookTeam;

/**
 * A mutation of the webhooks GraphQL API on the SDK's webhook actions: their validation errors become the mutation's
 * `status.errors`, keyed by the input fields.
 */
abstract class WebhookMutation extends Mutation
{
    use ResolvesWebhookTeam;

    /** @return array<string, mixed> */
    abstract protected function handle(): array;

    public function mutate(): array
    {
        try {
            return $this->handle();
        } catch (ValidationException $exception) {
            return $this->errorResponse($exception->errors());
        }
    }

    protected function endpointOrFail(string $field = 'id'): Endpoint
    {
        return self::findEndpoint($this->context, (string)$this->nestedInput($field))
            ?? $this->errorResponse([$field => 'The webhook endpoint does not exist.']);
    }

    protected function deliveryOrFail(): Delivery
    {
        return self::findDelivery($this->context, (string)$this->nestedInput('id'))
            ?? $this->errorResponse(['id' => 'The webhook delivery does not exist.']);
    }

    protected function eventOrFail(): Event
    {
        return self::findEvent($this->context, (string)$this->nestedInput('id'))
            ?? $this->errorResponse(['id' => 'The webhook event does not exist.']);
    }

    /** @return array{url: mixed, description: mixed, events: mixed} */
    protected function endpointInput(): array
    {
        return [
            'url'         => $this->nestedInput('url'),
            'description' => $this->nestedInput('description'),
            'events'      => $this->nestedInput('events'),
        ];
    }
}
