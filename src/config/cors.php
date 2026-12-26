<?php

/*
 * No address answers other origins. Without this file the framework's default would open `api/*` to every origin, and
 * the API surface serves this origin only.
 */
return [
    'paths' => [],
    'allowed_methods' => [],
    'allowed_origins' => [],
    'allowed_origins_patterns' => [],
    'allowed_headers' => [],
    'exposed_headers' => [],
    'max_age' => 0,
    'supports_credentials' => false,
];
