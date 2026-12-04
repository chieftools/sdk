<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Mutations;

use ChiefTools\SDK\Webhook\Outbound\Actions\RotateSecret as RotateSecretAction;

/**
 * Gives an endpoint a new signing secret, the previous one keeps signing for a while.
 */
final class RotateSecret extends WebhookMutation
{
    public function __construct(
        private readonly RotateSecretAction $rotateSecret,
    ) {}

    protected function handle(): array
    {
        return ['endpoint' => $this->rotateSecret->handle($this->endpointOrFail(), replacePrevious: (bool)$this->nestedInput('replacePrevious', false))];
    }
}
