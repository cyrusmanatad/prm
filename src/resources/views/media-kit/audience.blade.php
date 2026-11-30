{{-- Audience figures are typed in by the creator; they are not connected to or verified with any platform. --}}
@php($rows = array_filter($section['rows'], fn ($row) => $row['platform'] !== ''))
@if ($rows || $section['note'] !== '')
  <section class="mk-section mk-audience" aria-labelledby="mk-audience-title">
    <h2 class="mk-heading" id="mk-audience-title">{{ $heading }}</h2>
    @if ($rows)
      <ul class="mk-figures">
        @foreach ($rows as $row)
          <li class="mk-figure">
            <span class="mk-platform">{{ $row['platform'] }}</span>
            @if ($row['followers'] !== null)
              <span class="mk-figure-value">{{ \App\Support\MediaKitTemplates::compact($row['followers']) }}</span>
              <span class="mk-figure-label">followers</span>
            @endif
            @php($meta = array_filter([
              $row['avg_views'] !== null ? \App\Support\MediaKitTemplates::compact($row['avg_views']).' average views' : null,
              $row['engagement'] !== null ? rtrim(rtrim(number_format($row['engagement'], 2, '.', ''), '0'), '.').'% engagement' : null,
            ]))
            @if ($meta)
              <span class="mk-figure-meta">{{ implode(' · ', $meta) }}</span>
            @endif
          </li>
        @endforeach
      </ul>
    @endif
    @if ($section['note'] !== '')
      <p class="mk-note">{{ $section['note'] }}</p>
    @endif
  </section>
@endif
