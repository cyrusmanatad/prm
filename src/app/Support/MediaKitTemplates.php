<?php

namespace App\Support;

use RuntimeException;

/**
 * Media kit templates (D48). The definitions live in resources/data/media-kit-templates.json, shared with the
 * editor, so the template keys, section order and starter text cannot drift between PHP and the browser.
 */
class MediaKitTemplates
{
    public const SECTIONS = ['audience', 'portfolio', 'rates', 'partners'];

    /** Starter text marks what the creator must replace with square brackets, for example "[Your name]". */
    public const PLACEHOLDER = '/\[[^\[\]\n]{2,120}\]/u';

    /** Currencies without minor units. Others are shown with two decimal places, matching Intl in the editor. */
    private const ZERO_DECIMAL = ['JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX', 'XAF', 'XOF', 'PYG', 'RWF'];

    /** Starter sentences this long are specific enough that unchanged text cannot be the creator's own words. */
    private const STARTER_PHRASE_WORDS = 5;

    private static ?array $definitions = null;

    private static ?array $starterPhrases = null;

    public static function definitions(): array
    {
        if (self::$definitions === null) {
            $json = file_get_contents(resource_path('data/media-kit-templates.json'));
            self::$definitions = $json === false ? throw new RuntimeException('Media kit templates are missing.') : json_decode($json, true, 32, JSON_THROW_ON_ERROR);
        }

        return self::$definitions;
    }

    /** @return string[] */
    public static function keys(): array
    {
        return array_keys(self::definitions()['templates']);
    }

    /** @return string[] Section keys in the template's display order. */
    public static function order(string $template): array
    {
        return self::definitions()['templates'][$template]['order'] ?? self::SECTIONS;
    }

    /** Validation rules for the `sections` payload. Limits mirror the editor. */
    public static function rules(): array
    {
        return [
            'sections' => ['nullable', 'array:audience,portfolio,rates,partners'],
            'sections.portfolio' => ['nullable', 'array:visible'],
            'sections.portfolio.visible' => ['boolean'],
            'sections.audience' => ['nullable', 'array:visible,rows,note'],
            'sections.audience.visible' => ['boolean'],
            'sections.audience.rows' => ['nullable', 'array', 'max:8'],
            'sections.audience.rows.*' => ['array:platform,followers,avg_views,engagement'],
            'sections.audience.rows.*.platform' => ['required', 'string', 'max:60'],
            'sections.audience.rows.*.followers' => ['nullable', 'integer', 'min:0', 'max:2000000000'],
            'sections.audience.rows.*.avg_views' => ['nullable', 'integer', 'min:0', 'max:2000000000'],
            'sections.audience.rows.*.engagement' => ['nullable', 'numeric', 'min:0', 'max:100', 'decimal:0,2'],
            'sections.audience.note' => ['nullable', 'string', 'max:280'],
            'sections.rates' => ['nullable', 'array:visible,mode,currency,packages'],
            'sections.rates.visible' => ['boolean'],
            'sections.rates.mode' => ['nullable', 'in:packages,on_request'],
            'sections.rates.currency' => ['nullable', 'string', 'regex:/^[A-Z]{3}$/'],
            'sections.rates.packages' => ['nullable', 'array', 'max:6'],
            'sections.rates.packages.*' => ['array:name,price_minor,details'],
            'sections.rates.packages.*.name' => ['required', 'string', 'max:80'],
            'sections.rates.packages.*.price_minor' => ['nullable', 'string', 'regex:/^(0|[1-9][0-9]{0,11})$/'],
            'sections.rates.packages.*.details' => ['nullable', 'string', 'max:280'],
            'sections.partners' => ['nullable', 'array:visible,items'],
            'sections.partners.visible' => ['boolean'],
            'sections.partners.items' => ['nullable', 'array', 'max:24'],
            'sections.partners.items.*' => ['array:name,url'],
            'sections.partners.items.*.name' => ['required', 'string', 'max:80'],
            'sections.partners.items.*.url' => ['nullable', 'url:http,https', 'max:500'],
        ];
    }

    /** A complete, canonical sections document from validated input; missing sections are hidden and empty. */
    public static function normalize(?array $input): array
    {
        $text = fn ($value) => trim((string) ($value ?? ''));
        $int = fn ($value) => $value === null || $value === '' ? null : (int) $value;
        $audience = $input['audience'] ?? [];
        $rates = $input['rates'] ?? [];
        $partners = $input['partners'] ?? [];

        return [
            'portfolio' => ['visible' => (bool) ($input['portfolio']['visible'] ?? false)],
            'audience' => [
                'visible' => (bool) ($audience['visible'] ?? false),
                'rows' => array_values(array_map(fn ($row) => [
                    'platform' => $text($row['platform'] ?? ''),
                    'followers' => $int($row['followers'] ?? null),
                    'avg_views' => $int($row['avg_views'] ?? null),
                    'engagement' => isset($row['engagement']) && $row['engagement'] !== '' ? round((float) $row['engagement'], 2) : null,
                ], $audience['rows'] ?? [])),
                'note' => $text($audience['note'] ?? ''),
            ],
            'rates' => [
                'visible' => (bool) ($rates['visible'] ?? false),
                'mode' => ($rates['mode'] ?? 'packages') === 'on_request' ? 'on_request' : 'packages',
                'currency' => $rates['currency'] ?? 'PHP',
                'packages' => array_values(array_map(fn ($package) => [
                    'name' => $text($package['name'] ?? ''),
                    'price_minor' => isset($package['price_minor']) && $package['price_minor'] !== '' ? (string) $package['price_minor'] : null,
                    'details' => $text($package['details'] ?? ''),
                ], $rates['packages'] ?? [])),
            ],
            'partners' => [
                'visible' => (bool) ($partners['visible'] ?? false),
                'items' => array_values(array_map(fn ($item) => [
                    'name' => $text($item['name'] ?? ''),
                    'url' => ($item['url'] ?? null) ? $text($item['url']) : null,
                ], $partners['items'] ?? [])),
            ],
        ];
    }

    /** A stored sections document, completed with defaults for anything older rows lack. */
    public static function fromStored(string|array|null $stored): array
    {
        $value = is_string($stored) ? json_decode($stored, true) : $stored;

        return self::normalize(is_array($value) ? $value : []);
    }

    /**
     * The longer bracketed starter sentences, normalised, for example "one sentence about your approach or results".
     * Removing only the brackets around one of them still leaves starter text. Short phrases such as "your name"
     * are left out because a creator may genuinely write them.
     *
     * @return string[]
     */
    public static function starterPhrases(): array
    {
        if (self::$starterPhrases === null) {
            $phrases = [];
            foreach (self::definitions()['templates'] as $template) {
                array_walk_recursive($template['starter'], function ($value) use (&$phrases) {
                    preg_match_all('/\[([^\[\]\n]{2,120})\]/u', is_string($value) ? strip_tags($value) : '', $matches);
                    foreach ($matches[1] as $phrase) {
                        $phrase = self::normalizePhrase($phrase);
                        if (count(explode(' ', $phrase)) >= self::STARTER_PHRASE_WORDS) {
                            $phrases[$phrase] = true;
                        }
                    }
                });
            }
            self::$starterPhrases = array_keys($phrases);
        }

        return self::$starterPhrases;
    }

    /** Whether a public value still holds starter text: a [bracketed] placeholder or an unchanged starter sentence. */
    public static function hasStarterText(?string $value): bool
    {
        if ($value === null || $value === '') {
            return false;
        }
        if (preg_match(self::PLACEHOLDER, $value) === 1) {
            return true;
        }
        $text = self::normalizePhrase($value);

        return collect(self::starterPhrases())->contains(fn ($phrase) => str_contains($text, $phrase));
    }

    /** Lower case, single spaces and no closing full stop, so spacing and a final "." do not hide a match. */
    private static function normalizePhrase(string $value): string
    {
        return rtrim(mb_strtolower(trim(preg_replace('/\s+/u', ' ', $value))), '.');
    }

    /**
     * Fields that still contain starter text, as readable names. Hidden sections are ignored because they are
     * never published.
     *
     * @return string[]
     */
    public static function placeholders(string $title, string $bioText, array $sections, bool $professional = false): array
    {
        $found = [];
        $has = fn (?string $value) => self::hasStarterText($value);
        if ($has($title)) {
            $found[] = 'Public title';
        }
        if ($has($bioText)) {
            $found[] = 'Public introduction';
        }
        $label = self::labels($professional);
        if ($sections['audience']['visible'] && ($has($sections['audience']['note']) || collect($sections['audience']['rows'])->contains(fn ($row) => $has($row['platform'])))) {
            $found[] = $label['audience'];
        }
        if ($sections['rates']['visible'] && $sections['rates']['mode'] === 'packages' && collect($sections['rates']['packages'])->contains(fn ($p) => $has($p['name']) || $has($p['details']))) {
            $found[] = $label['rates'];
        }
        if ($sections['partners']['visible'] && collect($sections['partners']['items'])->contains(fn ($item) => $has($item['name']))) {
            $found[] = $label['partners'];
        }

        return $found;
    }

    /** Section headings; a Professional profile speaks of services and clients. */
    public static function labels(bool $professional): array
    {
        return $professional
            ? ['audience' => 'Audience', 'portfolio' => 'Portfolio', 'rates' => 'Services', 'partners' => 'Clients']
            : ['audience' => 'Audience', 'portfolio' => 'Portfolio', 'rates' => 'Rates', 'partners' => 'Brand partners'];
    }

    /** "PHP 12,500.00" from canonical minor units, the same form the editor shows. */
    public static function money(string $minor, string $currency): string
    {
        $digits = in_array($currency, self::ZERO_DECIMAL, true) ? 0 : 2;
        $padded = str_pad($minor, $digits + 1, '0', STR_PAD_LEFT);
        $whole = $digits ? substr($padded, 0, -$digits) : $padded;
        $fraction = $digits ? '.'.substr($padded, -$digits) : '';

        return $currency.' '.number_format((float) $whole, 0, '.', ',').$fraction;
    }

    /** Whole numbers in a compact form for figures, for example 12.4K or 1.2M. */
    public static function compact(int $value): string
    {
        foreach ([1_000_000_000 => 'B', 1_000_000 => 'M', 1_000 => 'K'] as $size => $suffix) {
            if ($value >= $size) {
                $short = round($value / $size, $value >= $size * 100 ? 0 : 1);

                return rtrim(rtrim(number_format($short, 1, '.', ''), '0'), '.').$suffix;
            }
        }

        return (string) $value;
    }
}
