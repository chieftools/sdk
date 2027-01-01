{{--
    The app's logo and name, home, with the app switcher next to it. In the sidebar (`rail`) it spans the width, with the
    switcher's chevron on the right like the team menu's; collapsed, just the logo remains.

    On public pages a right click on the logo opens a menu to copy it. Touch, and a right click with Shift, keep the
    menu of the browser.
--}}
@php($rail = $rail ?? false)
@php($showBrandMenu = !$rail && !empty($brandMenu))
<div @class(['relative flex items-center', 'w-full group-data-[shell-sidebar=collapsed]/chief:w-auto' => $rail])
     @if($showBrandMenu)
         x-on:click.outside="brandOpen = false"
         x-on:contextmenu.outside="brandOpen = false"
         x-on:focusout="if ($event.relatedTarget && !$el.contains($event.relatedTarget)) brandOpen = false"
     @endif
>
    <a href="{{ $tool['href'] }}"
       @if($showBrandMenu)
           x-ref="brandLink"
           x-on:contextmenu="openBrandMenu($event)"
       @endif
       @class([
           'text flex h-10 items-center px-1 pr-2 text-fg transition hover:bg-surface-2',
           'gap-3' => empty($toolLogoUrl) && !empty($tool['brandIcon']),
           'gap-2' => !empty($toolLogoUrl) || empty($tool['brandIcon']),
           'rounded-l-lg' => config('chief.shell.app_switcher') && config('chief.shell.command_palette'),
           'min-w-0 flex-1 group-data-[shell-sidebar=collapsed]/chief:flex-none group-data-[shell-sidebar=collapsed]/chief:rounded-lg group-data-[shell-sidebar=collapsed]/chief:pr-1' => $rail,
           'rounded-lg' => !(config('chief.shell.app_switcher') && config('chief.shell.command_palette')),
       ])>
        <span class="grid size-9 shrink-0 place-items-center rounded-md text-accent">
            @if(!empty($toolLogoUrl))
                <img src="{{ $toolLogoUrl }}" alt="" class="max-h-8 max-w-8">
            @elseif(!empty($tool['brandIcon']))
                <span class="fa-stack text-[1rem] leading-none">
                    <i class="fad {{ $tool['icon'] }} fa-stack-2x"></i>
                    <i class="fab {{ $tool['brandIcon'] }} fa-stack-1x" style="font-size: 8px;"></i>
                </span>
            @else
                <i class="fad fa-fw {{ $tool['icon'] }} text-2xl"></i>
            @endif
        </span>
        <span @class(['block max-w-48 truncate text-sm font-semibold', 'group-data-[shell-sidebar=collapsed]/chief:hidden' => $rail])>{{ $tool['title'] ?? $tool['name'] }}</span>
    </a>
    @if(config('chief.shell.app_switcher') && config('chief.shell.command_palette'))
        <button type="button"
                @class(['flex h-10 cursor-pointer items-center rounded-r-lg px-1.5 text-fg transition hover:bg-surface-2', 'group-data-[shell-sidebar=collapsed]/chief:hidden' => $rail])
                x-on:click="togglePalette('switcher')"
                x-bind:aria-expanded="paletteOpen.toString()"
                aria-haspopup="dialog"
                aria-label="{{ __('chief::ui.shell.switch_app') }}"
                data-toggle="tooltip"
                data-title="{{ __('chief::ui.shell.switch_app') }} (⌘J)">
            <i class="fa fa-fw fa-chevron-down text-[10px] text-fg-faint"></i>
        </button>
    @endif
    @if($showBrandMenu)
        @php($brandItemClasses = 'flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium text-fg-muted transition hover:bg-surface-2 hover:text-fg')
        <div x-cloak
             x-ref="brandMenu"
             x-show="brandOpen"
             x-on:keydown.arrow-down.prevent="focusMenuItem($el, 1)"
             x-on:keydown.arrow-up.prevent="focusMenuItem($el, -1)"
             x-on:keydown.escape.stop="brandOpen = false; $refs.brandLink.focus()"
             x-transition.origin.top.left
             class="absolute left-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-lg border border-line bg-surface p-1.5 shadow-xl"
             role="menu"
             aria-label="{{ __('chief::ui.shell.logo_menu') }}">
            @foreach(['logo' => 'fa-shapes', 'wordmark' => 'fa-text-size'] as $brandFile => $brandFileIcon)
                <button type="button"
                        class="{{ $brandItemClasses }}"
                        role="menuitem"
                        x-on:click="copyBrandFile('{{ $brandFile }}', '{{ $brandMenu["{$brandFile}Url"] }}')">
                    <span class="grid size-6 shrink-0 place-items-center rounded-md bg-surface-2 text-fg-subtle">
                        <i class="fad fa-fw {{ $brandFileIcon }} text-[11px]"></i>
                    </span>
                    <span class="min-w-0 flex-1 truncate" aria-live="polite">
                        <span x-show="brandCopy.file !== '{{ $brandFile }}'">{{ __("chief::ui.shell.copy_{$brandFile}") }}</span>
                        <span x-cloak x-show="brandCopy.file === '{{ $brandFile }}' && brandCopy.done">{{ __('chief::ui.shell.copied') }}</span>
                        <span x-cloak x-show="brandCopy.file === '{{ $brandFile }}' && !brandCopy.done">{{ __('chief::ui.shell.copy_failed') }}</span>
                    </span>
                </button>
            @endforeach
            <a href="{{ $brandMenu['assetsUrl'] }}" class="{{ $brandItemClasses }} mt-1.5" role="menuitem">
                <span class="grid size-6 shrink-0 place-items-center rounded-md bg-surface-2 text-fg-subtle">
                    <i class="fad fa-fw fa-swatchbook text-[11px]"></i>
                </span>
                <span class="min-w-0 flex-1 truncate">{{ __('chief::ui.shell.brand_assets') }}</span>
            </a>
        </div>
    @endif
</div>
