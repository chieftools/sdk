<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Mutations;

use ChiefTools\SDK\Webhook\Outbound\Actions\DisableEndpoint as DisableEndpointAction;

/**
 * Disables an endpoint and cancels its pending deliveries.
 */
final class DisableEndpoint extends WebhookMutation
{
    public function __construct(
        private readonly DisableEndpointAction $disableEndpoint,
    ) {}

    protected function handle(): array
    {
        return ['endpoint' => $this->disableEndpoint->handle($this->endpointOrFail())];
    }
}
