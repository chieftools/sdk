<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Mutations;

use ChiefTools\SDK\Webhook\Outbound\Actions\ResendDelivery as ResendDeliveryAction;

/**
 * Sends a delivery again right away.
 */
final class ResendDelivery extends WebhookMutation
{
    public function __construct(
        private readonly ResendDeliveryAction $resendDelivery,
    ) {}

    protected function handle(): array
    {
        return ['delivery' => $this->resendDelivery->handle($this->deliveryOrFail())];
    }
}
