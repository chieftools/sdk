<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Mutations;

use ChiefTools\SDK\Webhook\Outbound\Actions\CreateEndpoint as CreateEndpointAction;

/**
 * Adds an endpoint for the team within its plan's limit, with a new signing secret.
 */
final class CreateEndpoint extends WebhookMutation
{
    public function __construct(
        private readonly CreateEndpointAction $createEndpoint,
    ) {}

    protected function handle(): array
    {
        return ['endpoint' => $this->createEndpoint->handle(self::webhookTeam($this->context), $this->endpointInput())];
    }
}
