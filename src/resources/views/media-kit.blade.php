<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="referrer" content="no-referrer">
    <title>{{ $kit->title }} · WeavDash</title>
    <meta name="description" content="{{ $kit->description }}">
    <link rel="stylesheet" href="/portal-assets/fonts.css">
    {{-- The same stylesheet the editor preview uses (D48), inlined so the public page needs no build manifest. --}}
    <style>body { margin: 0; } {!! file_get_contents(resource_path('css/media-kit-public.css')) !!}</style>
  </head>
  <body>
    <main class="mk mk-{{ $kit->template }}">
      <div class="mk-inner">
        <header class="mk-hero">
          <p class="mk-eyebrow">WeavDash · {{ $kit->professional ? 'Professional profile / portfolio' : 'Media kit' }}</p>
          <h1 class="mk-title">{{ $kit->title }}</h1>
          {{-- Sanitized by App\Support\RichText to paragraphs, emphasis, one subheading level, lists and links. --}}
          <div class="mk-intro">{!! $kit->bio_html !!}</div>
          @if ($kit->website)
            <ul class="mk-links"><li><a href="{{ $kit->website }}" rel="noopener noreferrer">Visit website</a></li></ul>
          @endif
        </header>
        @foreach ($kit->sections as $key => $section)
          @include('media-kit.'.$key, ['section' => $section, 'heading' => $kit->labels[$key], 'professional' => $kit->professional, 'images' => $kit->images, 'kitId' => $kit->id])
        @endforeach
        @if ($kit->social_links)
          <section class="mk-section" aria-labelledby="social-title">
            <h2 class="mk-heading" id="social-title">Social accounts</h2>
            <ul class="mk-links">
              @foreach ($kit->social_links as $social)
                <li><a href="{{ $social['url'] }}" rel="noopener noreferrer">{{ $social['label'] }}</a></li>
              @endforeach
            </ul>
          </section>
        @endif
        <p class="mk-footer">Shared with WeavDash</p>
      </div>
    </main>
  </body>
</html>
