<?php

namespace App\Tenancy;

use Illuminate\Http\Request;

/**
 * The workspace a request is about. It selects context and authorizes nothing: TenantContext, the membership checks
 * and row-level security decide access.
 */
final class ActiveWorkspace
{
    public const HEADER = 'X-Workspace-Id';

    public static function id(Request $request): ?string
    {
        $id = $request->hasSession() ? $request->session()->get('active_org_id') : null;

        return is_string($id) ? $id : null;
    }
}
