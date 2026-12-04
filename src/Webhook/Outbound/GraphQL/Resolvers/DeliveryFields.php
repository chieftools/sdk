<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Resolvers;

use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Collection;
use ChiefTools\SDK\Webhook\Outbound\Models\Event;
use ChiefTools\SDK\Webhook\Outbound\Models\Delivery;
use ChiefTools\SDK\Webhook\Outbound\Models\Endpoint;

/**
 * The related and computed fields of `WebhookDelivery`.
 */
final class DeliveryFields
{
    public function endpoint(Delivery $delivery): Endpoint
    {
        return $delivery->endpoint;
    }

    public function event(Delivery $delivery): Event
    {
        return $delivery->event;
    }

    public function nextAttemptAt(Delivery $delivery): ?CarbonInterface
    {
        return $delivery->isPending() ? $delivery->next_attempt_at : null;
    }

    /** @return \Illuminate\Database\Eloquent\Collection<int, \ChiefTools\SDK\Webhook\Outbound\Models\Attempt> */
    public function attemptLog(Delivery $delivery): Collection
    {
        return $delivery->attemptLog()->orderBy('number')->get();
    }
}
