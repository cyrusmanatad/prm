<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="referrer" content="no-referrer">
    <title>{{ $kit->title }} · WeavDash</title>
    <meta name="description" content="{{ $kit->description }}">
    <link rel="canonical" href="{{ url('/kits/'.$kit->id) }}">
    {{-- Link previews in chat and social apps; only fields already shown on the page. --}}
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="WeavDash">
    <meta property="og:title" content="{{ $kit->title }}">
    <meta property="og:description" content="{{ $kit->description }}">
    <meta property="og:url" content="{{ url('/kits/'.$kit->id) }}">
    <meta name="twitter:card" content="summary">
    <link rel="icon" href="{{ asset('favicon.ico') }}?v=20261108" sizes="16x16 32x32 48x48" type="image/x-icon">
    <link rel="icon" href="{{ asset('favicon.svg') }}?v=20261108" sizes="any" type="image/svg+xml">
    <link rel="stylesheet" href="/portal-assets/fonts.css">
    {{-- The same stylesheet the editor preview uses (D48), inlined so the public page needs no build manifest. --}}
    <style>body { margin: 0; } main.mk { min-height: 100vh; min-height: 100dvh; } {!! file_get_contents(resource_path('css/media-kit-public.css')) !!}</style>
  </head>
  <body>
    <main class="mk mk-{{ $kit->template }}">
      <div class="mk-inner">
        <header class="mk-hero">
          <p class="mk-eyebrow">{{ $kit->professional ? 'Portfolio' : 'Media kit' }}</p>
          <h1 class="mk-title">{{ $kit->title }}</h1>
          {{-- Sanitized by App\Support\RichText to paragraphs, emphasis, one subheading level, lists and links. --}}
          <div class="mk-intro">{!! $kit->bio_html !!}</div>
          @if ($kit->contact_url || $kit->website)
            <ul class="mk-links">
              @if ($kit->contact_url)
                <li><a class="mk-cta" href="{{ $kit->contact_url }}">Contact</a></li>
              @endif
              @if ($kit->website)
                <li><a href="{{ $kit->website }}" rel="noopener noreferrer">Visit website</a></li>
              @endif
            </ul>
          @endif
        </header>
        @foreach ($kit->sections as $key => $section)
          @include('media-kit.'.$key, ['section' => $section, 'heading' => $kit->labels[$key], 'professional' => $kit->professional, 'images' => $kit->images, 'kitId' => $kit->id, 'contactUrl' => $kit->contact_url])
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
