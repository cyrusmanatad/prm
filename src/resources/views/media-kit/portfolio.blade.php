{{-- Images are streamed through WeavDash only while this kit is published (D48); there is no public storage URL. --}}
@if ($images)
  <section class="mk-section mk-portfolio" aria-labelledby="mk-portfolio-title">
    <h2 class="mk-heading" id="mk-portfolio-title">{{ $heading }}</h2>
    <ul class="mk-gallery">
      @foreach ($images as $image)
        <li>
          <figure class="mk-shot">
            <img src="/kits/{{ $kitId }}/images/{{ $image['id'] }}" alt="{{ $image['alt'] }}" width="{{ $image['width'] }}" height="{{ $image['height'] }}" loading="lazy" decoding="async">
            @if ($image['caption'] !== '')
              <figcaption>{{ $image['caption'] }}</figcaption>
            @endif
          </figure>
        </li>
      @endforeach
    </ul>
  </section>
@endif
