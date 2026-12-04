<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Mutations;

use ChiefTools\SDK\Webhook\Outbound\Actions\SendTestEvent as SendTestEventAction;

/**
 * Sends a test event to an enabled endpoint.
 */
final class SendTestEvent extends WebhookMutation
{
    public function __construct(
        private readonly SendTestEventAction $sendTestEvent,
    ) {}

    protected function handle(): array
    {
        return ['delivery' => $this->sendTestEvent->handle($this->endpointOrFail())];
    }
}
