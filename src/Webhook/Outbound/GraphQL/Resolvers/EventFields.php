<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Resolvers;

use Illuminate\Database\Eloquent\Collection;
use ChiefTools\SDK\Webhook\Outbound\Models\Event;
use ChiefTools\SDK\Webhook\Outbound\Models\Delivery;

/**
 * The related fields of `WebhookEvent`.
 */
final class EventFields
{
    /** @return \Illuminate\Database\Eloquent\Collection<int, \ChiefTools\SDK\Webhook\Outbound\Models\Delivery> */
    public function deliveries(Event $event): Collection
    {
        return Delivery::query()->where('event_id', $event->getKey())->with('endpoint')->oldest()->oldest('id')->get();
    }
}
