<?php

namespace ChiefTools\SDK\GraphQL;

use ChiefTools\SDK\Entities\Team;
use Nuwave\Lighthouse\Support\Contracts\GraphQLContext;
use Nuwave\Lighthouse\Execution\ContextSerializer as LighthouseContextSerializer;

/**
 * Lighthouse refuses to unserialize objects of classes it does not allow, the current team is stored as its slug instead of its model.
 *
 * The restored user resolves the slug to the team again, the same way it resolves the team from the URL of a request.
 */
class ContextSerializer extends LighthouseContextSerializer
{
    public function serialize(GraphQLContext $context): string
    {
        $request = $context->request();
        $team    = $request?->attributes->get('team_hint');

        if ($request === null || !$team instanceof Team) {
            return parent::serialize($context);
        }

        $request->attributes->set('team_hint', $team->slug);

        try {
            return parent::serialize($context);
        } finally {
            $request->attributes->set('team_hint', $team);
        }
    }
}
