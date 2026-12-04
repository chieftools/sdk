<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Mutations;

use ChiefTools\SDK\Webhook\Outbound\Actions\EnableEndpoint as EnableEndpointAction;

/**
 * Enables a disabled endpoint.
 */
final class EnableEndpoint extends WebhookMutation
{
    public function __construct(
        private readonly EnableEndpointAction $enableEndpoint,
    ) {}

    protected function handle(): array
    {
        return ['endpoint' => $this->enableEndpoint->handle($this->endpointOrFail())];
    }
}
