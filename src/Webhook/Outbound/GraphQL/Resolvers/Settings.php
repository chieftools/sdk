<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Resolvers;

use ChiefTools\SDK\Webhook\Outbound\WebhookConfig;

/**
 * Settings of the app's webhooks that clients show, like how long the delivery log is kept.
 */
final class Settings
{
    public function retentionDays(): int
    {
        return WebhookConfig::retentionDays();
    }
}
