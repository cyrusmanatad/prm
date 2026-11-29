<?php

return [
    /*
     * Dedicated key for Partner payout secrets (D45), separate from APP_KEY so it can be rotated on its own.
     * Format: base64 of 32 random bytes, optionally prefixed with "base64:". Without it, payout methods cannot be added or revealed (fail closed).
     */
    'key' => env('PARTNER_SETUP_KEY'),
    /** Signed contracts and templates: PDF only, up to 10 MiB (D45). */
    'max_kilobytes' => 10240,
];
