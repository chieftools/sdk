<?php

namespace Tests\Fixtures\Shell;

use Illuminate\Http\Request;
use ChiefTools\SDK\UI\Shell\ShellProvider;

class ExampleShellProvider implements ShellProvider
{
    public function shell(Request $request): array
    {
        return [
            'logoRedirect'  => '/dashboard',
            'shellTool'     => ['name' => 'Example Chief'],
            'menuItems'     => [
                ['href' => '/team/amber-grove/apps', 'text' => 'Apps', 'match' => 'team/*/apps*'],
                ['href' => '/team/amber-grove/scripts', 'text' => 'Scripts', 'match' => ['team/*/scripts*']],
                ['href' => '/team/amber-grove/settings', 'text' => 'Settings', 'active' => true, 'pinned' => true],
            ],
            'shellCommands' => [
                ['label' => 'Team for ' . ($request->user()?->team->name ?? 'nobody'), 'href' => '/team'],
            ],
        ];
    }
}
