{{-- Listed by the creator; this is not a record of partnerships held in WeavDash. --}}
@php($items = array_filter($section['items'], fn ($item) => $item['name'] !== ''))
@if ($items)
  <section class="mk-section mk-partners" aria-labelledby="mk-partners-title">
    <h2 class="mk-heading" id="mk-partners-title">{{ $heading }}</h2>
    <ul class="mk-partner-list">
      @foreach ($items as $item)
        <li>
          @if ($item['url'])
            <a href="{{ $item['url'] }}" rel="noopener noreferrer nofollow">{{ $item['name'] }}</a>
          @else
            {{ $item['name'] }}
          @endif
        </li>
      @endforeach
    </ul>
  </section>
@endif
