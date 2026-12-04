<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Mutations;

use ChiefTools\SDK\Webhook\Outbound\Actions\UpdateEndpoint as UpdateEndpointAction;

/**
 * Changes the URL, description or events of an endpoint.
 */
final class UpdateEndpoint extends WebhookMutation
{
    public function __construct(
        private readonly UpdateEndpointAction $updateEndpoint,
    ) {}

    protected function handle(): array
    {
        return ['endpoint' => $this->updateEndpoint->handle($this->endpointOrFail(), $this->endpointInput())];
    }
}
