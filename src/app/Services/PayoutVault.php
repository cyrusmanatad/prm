<?php

namespace App\Services;

use Illuminate\Encryption\Encrypter;
use RuntimeException;

/**
 * Encrypts Partner payout secrets with the dedicated PARTNER_SETUP_KEY (AES-256-GCM). The database stores only the
 * ciphertext, a keyed fingerprint (to recognise a changed secret) and a masked value for display.
 */
class PayoutVault
{
    private ?Encrypter $encrypter = null;

    public function available(): bool
    {
        return $this->rawKey() !== null;
    }

    /** @return array{secret: string, fingerprint: string, masked: string} */
    public function seal(string $kind, string $plaintext): array
    {
        $normalized = self::normalize($kind, $plaintext);

        return ['secret' => $this->encrypter()->encryptString($normalized), 'fingerprint' => hash_hmac('sha256', $kind.':'.$normalized, $this->key()),
            'masked' => self::mask($kind, $normalized)];
    }

    public function open(string $ciphertext): string
    {
        return $this->encrypter()->decryptString($ciphertext);
    }

    /** Digits only for account and mobile numbers; a lowercase address for PayPal. */
    public static function normalize(string $kind, string $value): string
    {
        return $kind === 'paypal' ? mb_strtolower(trim($value)) : preg_replace('/\D+/', '', $value);
    }

    public static function mask(string $kind, string $value): string
    {
        if ($kind === 'paypal') {
            [$local, $domain] = array_pad(explode('@', $value, 2), 2, '');

            return mb_substr($local, 0, 1).'•••@'.$domain;
        }
        if ($kind === 'bank') {
            return '•••• '.substr($value, -4);
        }

        // Mobile numbers keep the network prefix and the last four digits: 0917 ••• 8834.
        return substr($value, 0, 4).' ••• '.substr($value, -4);
    }

    private function encrypter(): Encrypter
    {
        return $this->encrypter ??= new Encrypter($this->key(), 'aes-256-gcm');
    }

    private function key(): string
    {
        return $this->rawKey() ?? throw new RuntimeException('Payout details are unavailable until PARTNER_SETUP_KEY is configured.');
    }

    private function rawKey(): ?string
    {
        // Base64 of 32 random bytes, with or without the "base64:" prefix that APP_KEY uses.
        $value = trim((string) config('partner_setup.key'));
        $key = $value === '' ? false : base64_decode(str_starts_with($value, 'base64:') ? substr($value, 7) : $value, true);

        return is_string($key) && strlen($key) === 32 ? $key : null;
    }
}
