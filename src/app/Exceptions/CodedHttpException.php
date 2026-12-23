<?php

namespace App\Exceptions;

use App\Http\ErrorCode;
use Symfony\Component\HttpKernel\Exception\HttpException;

/** An HTTP refusal that names its reason for API clients. */
class CodedHttpException extends HttpException
{
    public function __construct(int $status, public readonly ErrorCode $errorCode, string $message)
    {
        parent::__construct($status, $message);
    }
}
