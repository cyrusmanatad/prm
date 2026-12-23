<?php

namespace App\Tenancy;

use App\Exceptions\CodedHttpException;
use App\Http\ApiPath;
use App\Http\ErrorCode;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * The workspace a request is about. It selects context and authorizes nothing: TenantContext, the membership checks
 * and row-level security decide access.
 *
 * On the web surface it is the workspace selected in the session. On the API surface every request names its own, and
 * the session's workspace is never used.
 */
final class ActiveWorkspace
{
    public const HEADER = 'X-Workspace-Id';

    /** For file downloads, where a browser cannot send a header. */
    public const QUERY = 'workspace_id';

    /** Route action that marks a file route. */
    public const FILE = 'api_file';

    private const RESOLVED = 'active_workspace';

    /** On the API surface: null until WorkspaceContext has resolved it. */
    public static function id(Request $request): ?string
    {
        $id = ApiPath::matched($request)
            ? $request->attributes->get(self::RESOLVED)
            : ($request->hasSession() ? $request->session()->get('active_org_id') : null);

        return is_string($id) ? $id : null;
    }

    /** Reads and checks the workspace named by an API request. TenantContext checks and locks the membership again. */
    public static function resolve(Request $request, TenantContext $context): string
    {
        $named = $request->headers->has(self::HEADER) ? $request->headers->get(self::HEADER) : null;
        if ($request->isMethod('GET') && $request->route()->getAction(self::FILE) === true && $request->query->has(self::QUERY)) {
            $address = $request->query->all()[self::QUERY];
            if ($named !== null && $named !== $address) {
                throw new CodedHttpException(422, ErrorCode::WorkspaceMismatch, 'The request names two different workspaces.');
            }
            $named = $address;
        }
        if (! is_string($named) || ! preg_match('/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/D', $named) || count($request->headers->all(self::HEADER)) > 1) {
            throw new CodedHttpException(422, ErrorCode::WorkspaceRequired, 'Name the workspace of this request.');
        }
        // Before anything else is read or locked for this workspace, so an outsider learns nothing and holds nothing up.
        if (! self::isMember((int) $request->user()->id, $named, $context)) {
            throw new CodedHttpException(403, ErrorCode::MembershipRevoked, 'Workspace access is no longer available.');
        }
        $request->attributes->set(self::RESOLVED, $named);

        return $named;
    }

    /** Also true for a suspended workspace, whose members are told why it is closed. */
    public static function isMember(int $userId, string $orgId, TenantContext $context): bool
    {
        return $context->run($userId, null, fn () => DB::table('memberships')->where('org_id', $orgId)->where('user_id', $userId)->whereNull('revoked_at')->exists());
    }
}
