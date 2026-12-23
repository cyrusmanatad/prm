<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;

/**
 * One session serves every workspace of a person and both surfaces. A value that belongs to a workspace must carry its
 * workspace ID or never leave through the API surface (D51, R13), so each new key has to be classified here.
 */
class SessionKeysTest extends TestCase
{
    /** About the signed-in account. */
    private const ACCOUNT = ['account_enrollment', 'account_mfa', 'account_mfa_intended', 'account_recovery_codes', 'google_pending', 'google_start',
        'platform_enrollment', 'platform_intended', 'platform_mfa', 'privacy_verified', 'self::SIGN_IN'];

    /** About this browser: a chosen entrance, a waiting invitation, a public form or a message for the next page. */
    private const BROWSER = ['onboarding.', 'partnership_join', 'partnership_token', 'portal', 'status'];

    /** About one workspace. Read on the web surface only; ApiSessionValuesTest covers each of them. */
    private const WORKSPACE = ['active_org_id', 'issued_link', 'partner_invite_url'];

    public function test_every_session_value_is_classified(): void
    {
        $root = dirname(__DIR__, 2).'/app/';
        $found = [];
        foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, RecursiveDirectoryIterator::SKIP_DOTS)) as $file) {
            $source = (string) file_get_contents($file->getPathname());
            preg_match_all('/session\(\)->(?:put|flash|push|now|remember)\(\s*([^,)]+)/', $source, $written);
            // Values flashed with a redirect. Mail classes use the same method for template data.
            preg_match_all('/->with\(\s*([^,)\[]+),/', str_contains($file->getPathname(), '/Http/') ? $source : '', $flashed);
            foreach ([...$written[1], ...$flashed[1]] as $key) {
                $found[] = str_replace(['WorkspaceContext::', "'"], ['self::', ''], trim(explode("'.", $key)[0]));
            }
        }
        $found = array_values(array_unique($found));
        sort($found);
        $known = [...self::ACCOUNT, ...self::BROWSER, ...self::WORKSPACE];
        sort($known);
        $this->assertSame($known, $found);
    }
}
