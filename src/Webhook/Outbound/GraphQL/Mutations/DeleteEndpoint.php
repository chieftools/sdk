<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Mutations;

use ChiefTools\SDK\Webhook\Outbound\Actions\DeleteEndpoint as DeleteEndpointAction;

/**
 * Deletes an endpoint and its deliveries.
 */
final class DeleteEndpoint extends WebhookMutation
{
    public function __construct(
        private readonly DeleteEndpointAction $deleteEndpoint,
    ) {}

    protected function handle(): array
    {
        $this->deleteEndpoint->handle($this->endpointOrFail());

        return ['endpoint' => null];
    }
}
