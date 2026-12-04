<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Mutations;

use ChiefTools\SDK\Webhook\Outbound\Actions\ResendEvent as ResendEventAction;

/**
 * Sends an event to one of the team's endpoints.
 */
final class ResendEvent extends WebhookMutation
{
    public function __construct(
        private readonly ResendEventAction $resendEvent,
    ) {}

    protected function handle(): array
    {
        return ['delivery' => $this->resendEvent->handle($this->eventOrFail(), $this->endpointOrFail('endpointId'))];
    }
}
