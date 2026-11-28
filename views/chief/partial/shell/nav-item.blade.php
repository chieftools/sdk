@php
    $active = $item['active'] ?? false;
    $href = $item['href'] ?? '#';
    $icon = $item['icon'] ?? null;
    $label = $item['text'] ?? $item['label'] ?? '';
    $linkClasses = static fn (bool $active): array => [
        'group inline-flex h-full shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium transition',
        'border-accent text-fg' => $active,
        'border-transparent text-fg-muted hover:text-fg' => !$active,
    ];
    $iconClasses = static fn (bool $active): array => [
        'fa-fw text-[13px]',
        $icon,
        'text-accent' => $active,
        'text-fg-subtle group-hover:text-fg-muted' => !$active,
    ];
@endphp

<a href="{{ $href }}"
   @class($linkClasses($active)){!! ChiefTools\SDK\UI\Shell\MenuItemAttributes::link($item, $linkClasses) !!}
   @if($active) aria-current="page" @endif
   @if(!empty($item['vue-href'])) vue-href="{{ $item['vue-href'] }}" @endif
   @if(!empty($item['wire'])) wire:navigate @endif
   @if(!empty($item['target'])) target="{{ $item['target'] }}" @endif
   @if(!empty($item['target']) && $item['target'] === '_blank') rel="noopener" @endif
>
    @if($icon)
        <i @class($iconClasses($active)){!! ChiefTools\SDK\UI\Shell\MenuItemAttributes::swap($item, $iconClasses) !!}></i>
    @endif

    <span class="whitespace-nowrap">{{ $label }}</span>

    @include('chief::partial.shell.nav-badge', ['item' => $item])
</a>
