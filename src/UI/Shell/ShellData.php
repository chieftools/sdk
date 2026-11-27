<?php

namespace ChiefTools\SDK\UI\Shell;

use RuntimeException;
use ChiefTools\SDK\Chief;
use Illuminate\Support\Arr;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\HtmlString;
use Illuminate\Support\Facades\Route;
use Illuminate\Contracts\Support\Arrayable;

/**
 * Everything the app shell shows: the tool, the menu, the team menu, the app switcher, the command palette and the
 * theme and layout choices.
 *
 * The Blade shell renders from this, and `toArray()` gives the same data to shells rendered in the browser (such as
 * a React single page app), so every shell shows the same thing without its own copy of these rules.
 *
 * Apps pass what they show through the variables of their `partial/menu.blade.php`:
 *
 *  - `menuItems`: the menu, items with `href`, `text`, `icon`, `active` and optionally `pinned`, `group`, `children`, `badge`
 *  - `shellCommands`: extra command palette entries, see `Commands`
 *  - `shellCommandContext`: palette entries about the current page, `['label' => ..., 'commands' => [...]]`
 *  - `shellApps`: the app switcher entries, by default the apps from Account Chief
 *  - `shellTool`: overrides for the current tool's name, logo and colors
 *  - `logoRedirect`: where the logo links to
 *  - `minimalMenu`: the reduced shell of marketing pages
 *  - `fullwidthMenu`: a full width top bar
 *
 * @phpstan-type ShellApp array{id: mixed, name: mixed, short: mixed, icon: mixed, brandIcon: mixed, color: mixed, href: string, logoUrl: mixed, description: string, badge: mixed, target: mixed}
 * @phpstan-type ThemeCommand array{theme: 'light'|'dark'|'system', label: string|array<array-key, mixed>, icon: string, description: string|array<array-key, mixed>}
 *
 * @implements \Illuminate\Contracts\Support\Arrayable<string, mixed>
 */
final class ShellData implements Arrayable
{
    /** Bumped when `toArray()` changes in a way shells rendered in the browser must know about. */
    public const int VERSION = 1;

    /**
     * @param \Illuminate\Support\Collection<int, array<string, mixed>>                    $menuItems
     * @param \Illuminate\Support\Collection<int, array<string, mixed>>                    $mainMenuItems
     * @param \Illuminate\Support\Collection<int, array<string, mixed>>                    $pinnedMenuItems
     * @param \Illuminate\Support\Collection<int, array<string, mixed>>                    $commandMenuItems
     * @param \Illuminate\Support\Collection<int, string>                                  $menuAttention
     * @param array<string, mixed>                                                         $tool
     * @param \Illuminate\Support\Collection<int, ShellApp>                                $apps
     * @param \Illuminate\Support\Collection<int, array<string, mixed>>                    $commands
     * @param \Illuminate\Support\Collection<int, array<string, mixed>>                    $contextCommands
     * @param \Illuminate\Support\Collection<int, ThemeCommand>                            $themeCommands
     * @param array{layout: string, label: string, icon: string, description: string}|null $layoutCommand
     */
    private function __construct(
        public readonly bool $minimalMenu,
        public readonly bool $sidebarLayout,
        public readonly bool $layoutSwitchable,
        public readonly bool $fullwidthMenu,
        public readonly Collection $menuItems,
        public readonly Collection $mainMenuItems,
        public readonly Collection $pinnedMenuItems,
        public readonly Collection $commandMenuItems,
        public readonly Collection $menuAttention,
        public readonly string $themePreference,
        public readonly string $theme,
        public readonly array $tool,
        public readonly ?string $toolLogoUrl,
        public readonly ?\ChiefTools\SDK\Entities\Team $currentTeam,
        public readonly bool $inGlobalTeamView,
        public readonly bool $showTeamMenu,
        public readonly ?string $teamMenuLabel,
        public readonly Collection $apps,
        public readonly string $allAppsUrl,
        public readonly Collection $commands,
        public readonly string $commandContextLabel,
        public readonly Collection $contextCommands,
        public readonly Collection $themeCommands,
        public readonly ?array $layoutCommand,
        public readonly ?string $commandPaletteSearchUrl,
        public readonly ?string $themeUpdateUrl,
        public readonly ?string $layoutUpdateUrl,
    ) {}

    /**
     * Build the shell from the variables of the view that renders it.
     *
     * @param array<string, mixed> $data
     */
    public static function fromViewData(array $data): self
    {
        // The sidebar layout moves the menu, with room for groups and nested items, and what the header holds on larger
        // screens into a column on the left. Apps opt in with `chief.shell.layout`; the minimal menu of marketing pages, and
        // visitors who are not signed in (see `Chief::shellLayout()`), always get the top bar
        $minimalMenu   = (bool)($data['minimalMenu'] ?? false);
        $sidebarLayout = !$minimalMenu && Chief::shellLayout() === 'sidebar';
        // Choosing the layout only applies to the app's own pages
        $layoutSwitchable = !$minimalMenu && config('chief.shell.layout_switcher') && auth()->check() && Route::has('account.preferences.toggle');
        $fullwidthMenu    = $sidebarLayout || $minimalMenu || (bool)($data['fullwidthMenu'] ?? false);

        /** @var \Illuminate\Support\Collection<int, array<string, mixed>> $menuItems */
        $menuItems = collect($data['menuItems'] ?? [])->map(self::resolveActive(...))->values();
        // Pinned items, such as settings, sit at the bottom of the sidebar and the drawer, apart from the work itself
        $mainMenuItems   = $menuItems->reject(static fn (array $item): bool => (bool)($item['pinned'] ?? false))->values();
        $pinnedMenuItems = $menuItems->filter(static fn (array $item): bool => (bool)($item['pinned'] ?? false))->values();
        // Nested items are commands too, under their parent's name and with its icon unless they have their own
        $commandMenuItems = $menuItems->flatMap(static fn (array $item): array => [
            $item,
            ...collect($item['children'] ?? [])
                ->map(static fn (array $child): array => [...$child, 'parent' => $item['text'] ?? $item['label'] ?? null, 'icon' => $child['icon'] ?? $item['icon'] ?? null])
                ->all(),
        ])->filter(static fn (array $item): bool => !empty($item['href']))->values();

        $tool = array_merge([
            'id'           => config('chief.id', 'chief'),
            'name'         => config('app.title', config('app.name', 'Chief Tools')),
            'href'         => $data['logoRedirect'] ?? home(),
            'icon'         => config('chief.brand.icon'),
            'brandIcon'    => config('chief.brand.brandIcon'),
            'color'        => config('chief.brand.color'),
            'short'        => config('app.name', config('app.title', 'Chief')),
            'logoUrl'      => config('chief.brand.logoUrl'),
            'logoColorUrl' => config('chief.brand.logoColorUrl', config('chief.brand.logoUrl')),
        ], $data['shellTool'] ?? []);

        $menuCommandKeys = $commandMenuItems
            ->map(static fn (array $item): string => self::commandKey($tool['name'], $item['text'] ?? $item['label'] ?? ''))
            ->filter(static fn (string $key): bool => !str_ends_with($key, '|'))
            ->values()
            ->all();

        $user             = authenticated_user();
        $teamHint         = 'current';
        $currentTeam      = null;
        $inGlobalTeamView = $user !== null && config('chief.teams') && $user->inGlobalTeamView();

        // The global team view has no current team, links to other apps open the last team opened there
        if ($user !== null && !$inGlobalTeamView) {
            $currentTeam = rescue(static fn () => $user->team, null, false);
            $teamHint    = $currentTeam->slug ?? 'current';
        }

        $normalizeCommand = static fn (array $command): array => self::normalizeCommand($command, $tool['name']);

        $commands = collect($data['shellCommands'] ?? [])
            ->map($normalizeCommand)
            ->filter(static fn (array $command): bool => !empty($command['label']))
            ->reject(static fn (array $command): bool => in_array(self::commandKey($command['category'], $command['label']), $menuCommandKeys, true))
            ->unique(static fn (array $command): string => self::commandKey($command['category'], $command['label']))
            ->values();

        $contextCommands = collect(data_get($data['shellCommandContext'] ?? [], 'commands', []))
            ->filter(static fn (mixed $command): bool => is_array($command))
            ->map($normalizeCommand)
            ->filter(static fn (array $command): bool => !empty($command['label']))
            ->unique(static fn (array $command): string => self::commandKey($command['category'], $command['label']))
            ->values();

        $hasDynamicCommandProviders = collect(config('chief.shell.command_palette_providers', []))->filter()->isNotEmpty();

        return new self(
            minimalMenu: $minimalMenu,
            sidebarLayout: $sidebarLayout,
            layoutSwitchable: $layoutSwitchable,
            fullwidthMenu: $fullwidthMenu,
            menuItems: $menuItems,
            mainMenuItems: $mainMenuItems,
            pinnedMenuItems: $pinnedMenuItems,
            commandMenuItems: $commandMenuItems,
            menuAttention: self::menuAttention($menuItems),
            themePreference: Chief::themePreference(),
            theme: Chief::theme(),
            tool: $tool,
            toolLogoUrl: $tool['logoColorUrl'] ?? $tool['logoUrl'],
            currentTeam: $currentTeam,
            inGlobalTeamView: $inGlobalTeamView,
            showTeamMenu: config('chief.teams') && ($currentTeam !== null || $inGlobalTeamView),
            teamMenuLabel: $inGlobalTeamView ? __('chief::ui.shell.all_teams') : $currentTeam?->name,
            apps: self::apps($data['shellApps'] ?? [], $teamHint),
            allAppsUrl: function_exists('chief_base_url') ? chief_base_url(ref: config('chief.id') . '-app-switcher') : '#',
            commands: $commands,
            commandContextLabel: trim((string)data_get($data['shellCommandContext'] ?? [], 'label', '')),
            contextCommands: $contextCommands,
            themeCommands: self::themeCommands(),
            layoutCommand: self::layoutCommand($layoutSwitchable, $sidebarLayout),
            commandPaletteSearchUrl: $hasDynamicCommandProviders && auth()->check() && Route::has('chief.shell.commands.search')
                ? route('chief.shell.commands.search', [], false)
                : null,
            themeUpdateUrl: Route::has('chief.shell.theme')
                ? route('chief.shell.theme', ['theme' => '__theme__'], false)
                : null,
            layoutUpdateUrl: $layoutSwitchable
                ? route('account.preferences.toggle', [], false)
                : null,
        );
    }

    /** The shell the app defines in its `chief.shell.provider`, if it has one. */
    public static function provided(?Request $request = null): ?self
    {
        $variables = self::providedVariables($request);

        return $variables === null ? null : self::fromViewData($variables);
    }

    /**
     * The variables the app's `chief.shell.provider` gives the shell, to pass to the Blade shell.
     *
     * @return array<string, mixed>
     */
    public static function providedViewData(?Request $request = null): array
    {
        return self::providedVariables($request) ?? [];
    }

    /** @return array<string, mixed>|null */
    private static function providedVariables(?Request $request): ?array
    {
        $provider = config('chief.shell.provider');

        if (empty($provider)) {
            return null;
        }

        $provider = app($provider);

        if (!$provider instanceof ShellProvider) {
            throw new RuntimeException('The `chief.shell.provider` must implement ' . ShellProvider::class . '.');
        }

        return $provider->shell($request ?? request());
    }

    /**
     * The variables the Blade shell and its partials render from, by the names they use.
     *
     * @return array<string, mixed>
     */
    public function viewData(): array
    {
        return [
            'shell'                   => $this,
            'minimalMenu'             => $this->minimalMenu,
            'sidebarLayout'           => $this->sidebarLayout,
            'layoutSwitchable'        => $this->layoutSwitchable,
            'fullwidthMenu'           => $this->fullwidthMenu,
            'menuItems'               => $this->menuItems,
            'mainMenuItems'           => $this->mainMenuItems,
            'pinnedMenuItems'         => $this->pinnedMenuItems,
            'commandMenuItems'        => $this->commandMenuItems,
            'menuAttention'           => $this->menuAttention,
            'themePreference'         => $this->themePreference,
            'theme'                   => $this->theme,
            'tool'                    => $this->tool,
            'toolLogoUrl'             => $this->toolLogoUrl,
            'currentTeam'             => $this->currentTeam,
            'inGlobalTeamView'        => $this->inGlobalTeamView,
            'showTeamMenu'            => $this->showTeamMenu,
            'teamMenuLabel'           => $this->teamMenuLabel,
            'apps'                    => $this->apps,
            'allAppsUrl'              => $this->allAppsUrl,
            'commands'                => $this->commands,
            'commandContextLabel'     => $this->commandContextLabel,
            'contextCommands'         => $this->contextCommands,
            'themeCommands'           => $this->themeCommands,
            'layoutCommand'           => $this->layoutCommand,
            'commandPaletteSearchUrl' => $this->commandPaletteSearchUrl,
            'themeUpdateUrl'          => $this->themeUpdateUrl,
        ];
    }

    /**
     * The shell as plain data, for shells rendered in the browser.
     *
     * Menu items keep the keys the app gave them; their `active` flag is how the page was when it was served, so a
     * single page app works out the active item itself as it navigates.
     *
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [
            'version' => self::VERSION,
            // Where to fetch this again, such as after switching teams
            'dataUrl' => Route::has('chief.shell.data') && config('chief.shell.provider') ? route('chief.shell.data', [], false) : null,
            'layout'  => [
                'current'    => $this->sidebarLayout ? 'sidebar' : 'topbar',
                'fullwidth'  => $this->fullwidthMenu,
                'minimal'    => $this->minimalMenu,
                'switchable' => $this->layoutSwitchable,
                'updateUrl'  => $this->layoutUpdateUrl,
                'preference' => $this->layoutSwitchable ? Chief::SIDEBAR_LAYOUT_PREFERENCE : null,
            ],
            'theme'   => [
                'preference' => $this->themePreference,
                'current'    => $this->theme,
                'selectable' => (bool)config('chief.shell.theme_selector'),
                'updateUrl'  => $this->themeUpdateUrl,
            ],
            'tool'    => [...$this->tool, 'logo' => $this->toolLogoUrl],
            'menu'    => [
                'main'      => $this->mainMenuItems->all(),
                'pinned'    => $this->pinnedMenuItems->all(),
                'attention' => $this->menuAttention->all(),
            ],
            'team'    => [
                'visible'    => $this->showTeamMenu,
                'label'      => $this->teamMenuLabel,
                'globalView' => $this->inGlobalTeamView,
                'current'    => $this->currentTeam === null ? null : [
                    'slug'      => $this->currentTeam->slug,
                    'name'      => $this->currentTeam->name,
                    'avatarUrl' => $this->currentTeam->avatar_url,
                    'planUrl'   => Route::has('team.chief.manage.plan') ? route('team.chief.manage.plan', [$this->currentTeam]) : null,
                    'manageUrl' => Route::has('team.chief.manage.single') ? route('team.chief.manage.single', [$this->currentTeam]) : null,
                ],
                ...$this->teamMenu(),
            ],
            'account' => $this->account(),
            'apps'    => [
                'enabled' => (bool)config('chief.shell.app_switcher'),
                'items'   => $this->apps->all(),
                'allUrl'  => $this->allAppsUrl,
            ],
            'palette' => [
                'enabled'   => (bool)config('chief.shell.command_palette'),
                'menu'      => $this->commandMenuItems->all(),
                'commands'  => $this->commands->all(),
                'context'   => [
                    'label'    => $this->commandContextLabel,
                    'commands' => $this->contextCommands->all(),
                ],
                'theme'     => $this->themeCommands->all(),
                'layout'    => $this->layoutCommand,
                'searchUrl' => $this->commandPaletteSearchUrl,
                'teamSlug'  => $this->commandPaletteSearchUrl && $this->showTeamMenu
                    ? ($this->inGlobalTeamView ? Chief::GLOBAL_TEAM_HINT : $this->currentTeam?->slug)
                    : null,
            ],
        ];
    }

    /**
     * The other teams and team links of the team menu, as the Blade team menu shows them.
     *
     * @return array{others: list<array{slug: string, name: string, avatarUrl: string, href: string|null, restricted: bool}>, globalUrl: string|null, newUrl: string|null, manageUrl: string|null}
     */
    private function teamMenu(): array
    {
        $user = authenticated_user();

        if ($user === null || !$this->showTeamMenu) {
            return ['others' => [], 'globalUrl' => null, 'newUrl' => null, 'manageUrl' => null];
        }

        $canSwitch = Route::has('team.switch');

        $others = $user->teams
            ->reject(fn (\ChiefTools\SDK\Entities\Team $team): bool => $this->currentTeam !== null && $team->is($this->currentTeam))
            ->map(static fn (\ChiefTools\SDK\Entities\Team $team): array => [
                'slug'       => $team->slug,
                'name'       => $team->name,
                'avatarUrl'  => $team->avatar_url,
                'href'       => $team->isAccessRestricted() ? $team->accessRestrictedUrl() : ($canSwitch ? route('team.switch', [$team]) : null),
                'restricted' => $team->isAccessRestricted(),
            ])
            ->values()
            ->all();

        return [
            'others'    => $others,
            'globalUrl' => !$this->inGlobalTeamView && Route::has('team.switch.global') ? route('team.switch.global') : null,
            'newUrl'    => Route::has('team.new') ? route('team.new') : null,
            'manageUrl' => Route::has('team.chief.manage') ? route('team.chief.manage', [$this->currentTeam ?? $user->defaultOrFirstTeam()]) : null,
        ];
    }

    /**
     * Who is signed in and the links of the account menu, as the Blade account menu shows them.
     *
     * @return array{name: string, email: string, avatarUrl: string, links: list<array{group: string, label: string, href: string, icon: string, target: string|null}>, logoutUrl: string|null}|null
     */
    private function account(): ?array
    {
        $user = authenticated_user();

        if ($user === null) {
            return null;
        }

        $link = static fn (string $group, string $label, string $href, string $icon, ?string $target = null): array => compact('group', 'label', 'href', 'icon', 'target');

        $links = [];

        if (Route::has('account.profile')) {
            $links[] = $link('account', 'Profile', route('account.profile'), 'fa-user-circle');
        }

        if (Route::has('account.preferences') && \ChiefTools\SDK\Entities\User::hasPreferences()) {
            $links[] = $link('account', 'Preferences', route('account.preferences'), 'fa-cog');
        }

        if (($developer = chief_developer_documentation_link()) !== null) {
            $links[] = $link('developer', $developer['label'], $developer['href'], $developer['icon'], $developer['target']);
        }

        $ref = config('chief.id') . '-menu-link';

        $links[] = $link('support', 'Documentation', chief_docs_url($ref), 'fa-book', '_blank');
        $links[] = $link('support', 'Roadmap', chief_roadmap_url($ref), 'fa-road', '_blank');
        $links[] = $link('support', 'Changelog', chief_changelog_url($ref), 'fa-sparkles', '_blank');

        if (Route::has('chief.contact')) {
            $links[] = $link('support', 'Contact us', route('chief.contact'), 'fa-paper-plane', '_blank');
        }

        return [
            'name'      => (string)$user,
            'email'     => $user->email,
            'avatarUrl' => $user->avatar_url,
            'links'     => $links,
            'logoutUrl' => Route::has('auth.logout') ? route('auth.logout') : null,
        ];
    }

    /**
     * Mark a menu item and its children active from their `match` patterns, unless they say whether they are active.
     *
     * @param array<string, mixed> $item
     *
     * @return array<string, mixed>
     */
    private static function resolveActive(array $item): array
    {
        if (!array_key_exists('active', $item) && !empty($item['match'])) {
            $item['active'] = request()->is(...Arr::wrap($item['match']));
        }

        if (!empty($item['children']) && is_array($item['children'])) {
            $item['children'] = array_map(self::resolveActive(...), $item['children']);
        }

        return $item;
    }

    private static function commandKey(?string $category, ?string $label): string
    {
        return strtolower(trim((string)$category)) . '|' . strtolower(trim((string)$label));
    }

    /**
     * @param array<string, mixed> $command
     *
     * @return array<string, mixed>
     */
    private static function normalizeCommand(array $command, string $defaultCategory): array
    {
        return [
            'label'       => $command['label'] ?? $command['text'] ?? '',
            'href'        => $command['href'] ?? '#',
            'icon'        => $command['icon'] ?? 'fa-arrow-right',
            'category'    => $command['category'] ?? $defaultCategory,
            'description' => $command['description'] ?? $command['group'] ?? '',
            'keywords'    => collect(Arr::wrap($command['keywords'] ?? []))
                ->filter(static fn (mixed $keyword): bool => is_string($keyword) && $keyword !== '')
                ->implode(' '),
            'target'      => $command['target'] ?? null,
            'wire'        => $command['wire'] ?? false,
        ];
    }

    /**
     * Menu items that need attention (a `danger` badge, such as firing alerts) are hidden in the drawer on small
     * screens, so the button that opens it shows a dot; screen readers hear what the badges say.
     *
     * @param \Illuminate\Support\Collection<int, array<string, mixed>> $menuItems
     *
     * @return \Illuminate\Support\Collection<int, string>
     */
    private static function menuAttention(Collection $menuItems): Collection
    {
        return $menuItems
            ->flatMap(static fn (array $item): array => [$item, ...($item['children'] ?? [])])
            ->filter(static fn (array $item): bool => ($item['badge_tone'] ?? null) === 'danger' && !in_array($item['badge'] ?? null, [null, '', 0], true))
            ->map(static fn (array $item): string => $item['badge_label'] ?? ($item['text'] ?? $item['label'] ?? '') . ': ' . $item['badge'])
            ->values();
    }

    /**
     * @param iterable<mixed> $shellApps
     *
     * @return \Illuminate\Support\Collection<int, ShellApp>
     */
    private static function apps(iterable $shellApps, string|int $teamHint): Collection
    {
        $source = collect($shellApps);

        if ($source->isEmpty() && config('chief.shell.app_switcher') && function_exists('chief_apps')) {
            $source = rescue(static fn () => chief_apps(null) ?? collect(), collect(), false);
        }

        $resolveUrl = static function (mixed $app) use ($teamHint): string {
            $template = data_get($app, 'url_template') ?? data_get($app, 'urlTemplate');

            if (!empty($template)) {
                return str_replace(['{team}', '{team_id}', '{teamId}', ':team'], (string)$teamHint, (string)$template);
            }

            return data_get($app, 'href') ?? data_get($app, 'url') ?? data_get($app, 'baseUrl') ?? data_get($app, 'base_url') ?? '#';
        };

        return collect($source)
            ->map(static function (mixed $app) use ($resolveUrl): array {
                $description = data_get($app, 'short_description') ?? data_get($app, 'shortDescription') ?? data_get($app, 'tagline') ?? data_get($app, 'description') ?? '';

                if ($description instanceof HtmlString) {
                    $description = (string)$description;
                }

                return [
                    'id'          => data_get($app, 'id') ?? data_get($app, 'slug') ?? data_get($app, 'name'),
                    'name'        => data_get($app, 'name') ?? data_get($app, 'id') ?? 'Chief Tool',
                    'short'       => data_get($app, 'short') ?? data_get($app, 'name') ?? data_get($app, 'id') ?? 'Tool',
                    'icon'        => data_get($app, 'icon') ?? 'fa-toolbox',
                    'brandIcon'   => data_get($app, 'brandIcon') ?? data_get($app, 'brand_icon'),
                    'color'       => data_get($app, 'color') ?? '#34495e',
                    'href'        => $resolveUrl($app),
                    'logoUrl'     => data_get($app, 'logo.white') ?? data_get($app, 'logoUrl') ?? data_get($app, 'logo.color'),
                    'description' => strip_tags((string)$description),
                    'badge'       => data_get($app, 'badge'),
                    'target'      => data_get($app, 'target'),
                ];
            })
            ->filter(self::isListedApp(...))
            ->values();
    }

    /** @param ShellApp $app */
    private static function isListedApp(array $app): bool
    {
        return !empty($app['id']) && !empty($app['name']);
    }

    /** @return \Illuminate\Support\Collection<int, ThemeCommand> */
    private static function themeCommands(): Collection
    {
        return collect([
            [
                'theme'       => 'light',
                'label'       => __('chief::ui.shell.switch_to_light_theme'),
                'icon'        => 'fad fa-sun-bright',
                'description' => __('chief::ui.shell.use_light_appearance'),
            ],
            [
                'theme'       => 'dark',
                'label'       => __('chief::ui.shell.switch_to_dark_theme'),
                'icon'        => 'fad fa-moon',
                'description' => __('chief::ui.shell.use_dark_appearance'),
            ],
            [
                'theme'       => 'system',
                'label'       => __('chief::ui.shell.use_system_theme'),
                'icon'        => 'fad fa-display',
                'description' => __('chief::ui.shell.follow_device_appearance'),
            ],
        ]);
    }

    /**
     * Where users choose the layout, the palette offers the other one, below everything else.
     *
     * @return array{layout: string, label: string, icon: string, description: string}|null
     */
    private static function layoutCommand(bool $layoutSwitchable, bool $sidebarLayout): ?array
    {
        if (!$layoutSwitchable) {
            return null;
        }

        return $sidebarLayout
            ? ['layout' => 'topbar', 'label' => __('chief::ui.shell.switch_to_top_bar_layout'), 'icon' => 'fad fa-browser', 'description' => __('chief::ui.shell.show_menu_in_top_bar')]
            : ['layout' => 'sidebar', 'label' => __('chief::ui.shell.switch_to_sidebar_layout'), 'icon' => 'fad fa-sidebar', 'description' => __('chief::ui.shell.show_menu_in_sidebar')];
    }
}
