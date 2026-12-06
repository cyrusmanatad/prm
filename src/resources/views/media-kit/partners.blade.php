{{-- Listed by the creator; this is not a record of partnerships held in WeavDash. --}}
@php($items = array_filter($section['items'], fn ($item) => $item['name'] !== ''))
@if ($items)
  <section class="mk-section mk-partners" aria-labelledby="mk-partners-title">
    <h2 class="mk-heading" id="mk-partners-title">{{ $heading }}</h2>
    <ul class="mk-partner-list">
      @foreach ($items as $item)
        <li>
          @if ($item['url'])
            {{-- The whole card is the link; the arrow marks it as leaving the kit. --}}
            <a href="{{ $item['url'] }}" rel="noopener noreferrer nofollow">{{ $item['name'] }}<svg class="mk-partner-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 7h10v10M7 17 17 7" /></svg></a>
          @else
            {{ $item['name'] }}
          @endif
        </li>
      @endforeach
    </ul>
  </section>
@endif
