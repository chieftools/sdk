<?php

namespace Tests\Fixtures\Webhooks;

/**
 * Resolves the name of the authenticated team, to check a payload is built as the team.
 */
final class AuthenticatedTeamName
{
    public function __invoke(): ?string
    {
        return auth()->user()?->name;
    }
}
