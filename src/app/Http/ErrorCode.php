<?php

namespace App\Http;

use App\Exceptions\CodedHttpException;
use App\Exceptions\CodedValidationException;
use App\Exceptions\MailBudgetExceeded;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDOException;
use Throwable;

/** The machine-readable reason of an error on the API surface. Set at the source, never read from message text. */
enum ErrorCode: string
{
    case Unauthenticated = 'unauthenticated';
    case EmailUnverified = 'email_unverified';
    case OwnerMfaRequired = 'owner_mfa_required';
    case AdminStepUpRequired = 'admin_step_up_required';
    case AccountClosing = 'account_closing';
    case AccountSuspended = 'account_suspended';
    case WorkspaceSuspended = 'workspace_suspended';
    case MembershipRevoked = 'membership_revoked';
    case WorkspaceRequired = 'workspace_required';
    case WorkspaceMismatch = 'workspace_mismatch';
    /** Reserved: PostgreSQL reports an inactive plan and a used-up quota with the same state. */
    case PlanInactive = 'plan_inactive';
    case Forbidden = 'forbidden';
    case NotFound = 'not_found';
    case VersionConflict = 'version_conflict';
    case Conflict = 'conflict';
    case CsrfExpired = 'csrf_expired';
    case QuotaExceeded = 'quota_exceeded';
    case ValidationFailed = 'validation_failed';
    case RateLimited = 'rate_limited';
    case MailPaused = 'mail_paused';
    case Unavailable = 'unavailable';
    case ServerError = 'server_error';

    public static function for(Throwable $exception, int $status): self
    {
        return match (true) {
            $exception instanceof CodedHttpException, $exception instanceof CodedValidationException => $exception->errorCode,
            $exception instanceof MailBudgetExceeded => self::MailPaused,
            $exception instanceof PDOException && ($exception->errorInfo[0] ?? null) === 'P0004' => self::QuotaExceeded,
            default => self::ofStatus($status),
        };
    }

    public static function ofStatus(int $status): self
    {
        return match (true) {
            $status === 401 => self::Unauthenticated,
            $status === 403 => self::Forbidden,
            $status === 404, $status === 405 => self::NotFound,
            $status === 409 => self::Conflict,
            $status === 419 => self::CsrfExpired,
            $status === 429 => self::RateLimited,
            $status === 503 => self::Unavailable,
            $status >= 500 => self::ServerError,
            default => self::ValidationFailed,
        };
    }

    /** A refusal that does not come from an exception. The web surface keeps its body without a code. */
    public function response(Request $request, string $message, int $status): JsonResponse
    {
        return response()->json(['message' => $message, ...(ApiPath::matched($request) ? ['code' => $this->value] : [])], $status);
    }

    /** Adds the code to a rendered JSON error that has none. */
    public function attach(JsonResponse $response): JsonResponse
    {
        $body = $response->getData(true);

        return is_array($body) && ! isset($body['code']) ? $response->setData([...$body, 'code' => $this->value]) : $response;
    }
}
