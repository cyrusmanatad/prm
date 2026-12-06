@php($packages = array_filter($section['packages'], fn ($package) => $package['name'] !== ''))
@if ($section['mode'] === 'on_request' || $packages)
  <section class="mk-section mk-rates" aria-labelledby="mk-rates-title">
    <h2 class="mk-heading" id="mk-rates-title">{{ $heading }}</h2>
    @if ($section['mode'] === 'on_request')
      <p class="mk-on-request">
        {{ $professional ? 'Pricing on request.' : 'Rates on request.' }}
        @if ($contactUrl)
          <a href="{{ $contactUrl }}">Get in touch</a>
        @else
          Get in touch
        @endif
        {{ $professional ? 'to discuss your project.' : 'to discuss your campaign.' }}
      </p>
    @else
      <ul class="mk-packages">
        @foreach ($packages as $package)
          <li class="mk-package">
            <span class="mk-package-name">{{ $package['name'] }}</span>
            <span class="mk-package-price">{{ $package['price_minor'] !== null ? \App\Support\MediaKitTemplates::money($package['price_minor'], $section['currency']) : 'Price on request' }}</span>
            @if ($package['details'] !== '')
              <p class="mk-package-details">{{ $package['details'] }}</p>
            @endif
          </li>
        @endforeach
      </ul>
      @if ($contactUrl)
        <p class="mk-rates-contact"><a class="mk-cta" href="{{ $contactUrl }}">Send an enquiry</a></p>
      @endif
    @endif
  </section>
@endif
