<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Concerns;

use ChiefTools\SDK\Entities\Team;
use ChiefTools\SDK\GraphQL\Context;
use Illuminate\Support\Facades\Gate;
use ChiefTools\SDK\Webhook\Outbound\Models\Event;
use Illuminate\Auth\Access\AuthorizationException;
use ChiefTools\SDK\Webhook\Outbound\Models\Delivery;
use ChiefTools\SDK\Webhook\Outbound\Models\Endpoint;

/**
 * The webhooks of the team a GraphQL request acts for, like the REST API: the team of a team token, or the current team
 * of a user. Every lookup goes through that team, so IDs of other teams are not found. A user also needs the
 * `manageWebhooks` gate when the app defines it.
 */
trait ResolvesWebhookTeam
{
    /** @throws \Illuminate\Auth\Access\AuthorizationException */
    protected static function webhookTeam(Context $context): Team
    {
        $team = $context->team() ?? throw new AuthorizationException('Missing authenticated team.');
        $user = $context->user();

        if ($user !== null && Gate::has('manageWebhooks')) {
            Gate::forUser($user)->authorize('manageWebhooks', $team);
        }

        return $team;
    }

    /**
     * Whether the team of a `Team` field is the team the request acts for: the webhooks of other teams a user belongs to
     * are not shown through them, like in the dashboard and the REST API.
     */
    protected static function isWebhookTeam(Context $context, mixed $root): bool
    {
        return $root instanceof Team && $root->is(self::webhookTeam($context));
    }

    protected static function findEndpoint(Context $context, string $id): ?Endpoint
    {
        return Endpoint::query()->where('team_id', self::webhookTeam($context)->getKey())->whereFormattedId($id)->first();
    }

    protected static function findDelivery(Context $context, string $id): ?Delivery
    {
        return Delivery::query()->where('team_id', self::webhookTeam($context)->getKey())->whereFormattedId($id)->first();
    }

    protected static function findEvent(Context $context, string $id): ?Event
    {
        return Event::query()->where('team_id', self::webhookTeam($context)->getKey())->whereFormattedId($id)->first();
    }
}
