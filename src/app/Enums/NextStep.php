<?php

namespace App\Enums;

/** What an account has to do next before it can work in a workspace. */
enum NextStep: string
{
    case SignIn = 'sign_in';
    case VerifyEmail = 'verify_email';
    case AuthenticatorSetup = 'authenticator_setup';
    case AuthenticatorCheck = 'authenticator_check';
    case AccountClosure = 'account_closure';
    case GoogleLink = 'google_link';
    case BrandRequest = 'brand_request';
    case Invitation = 'invitation';
    case ChooseWorkspace = 'choose_workspace';
    case App = 'app';

    /** Until these are done the server refuses workspace requests, and nothing about workspaces may be shown. */
    public function blocksWorkspaces(): bool
    {
        return in_array($this, [self::SignIn, self::VerifyEmail, self::AuthenticatorSetup, self::AuthenticatorCheck, self::AccountClosure], true);
    }
}
