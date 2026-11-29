<?php

namespace Tests\Unit;

use App\Services\PayoutVault;
use Tests\TestCase;

class PayoutVaultTest extends TestCase
{
    public function test_the_key_is_accepted_with_or_without_the_base64_prefix_and_refused_otherwise(): void
    {
        $raw = base64_encode(str_repeat('k', 32));
        foreach (['base64:'.$raw, $raw, " $raw\n"] as $key) {
            config(['partner_setup.key' => $key]);
            $vault = new PayoutVault;
            $this->assertTrue($vault->available());
            $sealed = $vault->seal('bank', '0123-4567-4821');
            $this->assertSame('012345674821', $vault->open($sealed['secret']));
            $this->assertSame('•••• 4821', $sealed['masked']);
        }
        foreach ([null, '', 'base64:'.base64_encode('short'), 'not base64!'] as $key) {
            config(['partner_setup.key' => $key]);
            $this->assertFalse((new PayoutVault)->available());
        }
    }

    public function test_masks_and_fingerprints_follow_the_method(): void
    {
        config(['partner_setup.key' => base64_encode(str_repeat('k', 32))]);
        $vault = new PayoutVault;
        $this->assertSame('0917 ••• 0142', $vault->seal('gcash', '0917 555 0142')['masked']);
        $this->assertSame('m•••@example.com', $vault->seal('paypal', ' Maya@Example.com ')['masked']);
        // The same number in another format is the same secret; a different number is not.
        $this->assertSame($vault->seal('bank', '0123 4567 4821')['fingerprint'], $vault->seal('bank', '012345674821')['fingerprint']);
        $this->assertNotSame($vault->seal('bank', '012345674821')['fingerprint'], $vault->seal('bank', '998877665544')['fingerprint']);
    }
}
