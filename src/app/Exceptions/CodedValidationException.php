<?php

namespace App\Exceptions;

use App\Http\ErrorCode;
use Illuminate\Validation\ValidationException;

/** A conflict shown on a field, as the web surface expects, that also names its reason for API clients. */
class CodedValidationException extends ValidationException
{
    public ErrorCode $errorCode = ErrorCode::VersionConflict;

    public static function conflict(string $field, string $message, ErrorCode $code = ErrorCode::VersionConflict): self
    {
        $exception = static::withMessages([$field => $message])->status(409);
        $exception->errorCode = $code;

        return $exception;
    }
}
