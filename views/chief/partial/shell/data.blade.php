{{-- The app's shell as JSON for shells rendered in the browser, read with `readShellData()` from `@chieftools/sdk/shell-data` --}}
@php($shellData = ChiefTools\SDK\UI\Shell\ShellData::provided())
@if($shellData !== null)
    <script type="application/json" id="chief-shell-data">{!! json_encode($shellData->toArray(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) !!}</script>
@endif
