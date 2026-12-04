<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Resolvers;

use ChiefTools\SDK\GraphQL\Context;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use ChiefTools\SDK\Webhook\Outbound\Models\Event;
use ChiefTools\SDK\Webhook\Outbound\Models\Delivery;
use ChiefTools\SDK\Webhook\Outbound\Models\Endpoint;
use ChiefTools\SDK\Webhook\Outbound\GraphQL\Concerns\ResolvesWebhookTeam;

/**
 * The webhook fields of `Team`, only for the team the request acts for.
 */
final class TeamFields
{
    use ResolvesWebhookTeam;

    /** @return \Illuminate\Database\Eloquent\Collection<int, \ChiefTools\SDK\Webhook\Outbound\Models\Endpoint> */
    public function endpoints(mixed $root, array $args, Context $context): Collection
    {
        if (!self::isWebhookTeam($context, $root)) {
            return new Collection;
        }

        return Endpoint::query()->where('team_id', $root->getKey())->oldest()->oldest('id')->get();
    }

    /** @param array{id: string} $args */
    public function endpoint(mixed $root, array $args, Context $context): ?Endpoint
    {
        return self::isWebhookTeam($context, $root) ? self::findEndpoint($context, $args['id']) : null;
    }

    /**
     * @param array{type?: string|null} $args
     *
     * @return \Illuminate\Database\Eloquent\Builder<\ChiefTools\SDK\Webhook\Outbound\Models\Event>
     */
    public function events(mixed $root, array $args, Context $context): Builder
    {
        return Event::query()
            // Another team's events are never listed, not even an empty page of them
            ->where('team_id', self::isWebhookTeam($context, $root) ? $root->getKey() : null)
            ->when($args['type'] ?? null, static fn (Builder $query, string $type) => $query->where('type', $type))
            ->latest()
            ->orderByDesc('id');
    }

    /** @param array{id: string} $args */
    public function event(mixed $root, array $args, Context $context): ?Event
    {
        return self::isWebhookTeam($context, $root) ? self::findEvent($context, $args['id']) : null;
    }

    /** @param array{id: string} $args */
    public function delivery(mixed $root, array $args, Context $context): ?Delivery
    {
        return self::isWebhookTeam($context, $root) ? self::findDelivery($context, $args['id']) : null;
    }
}
