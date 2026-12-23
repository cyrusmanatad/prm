<?php

namespace App\Exceptions;

use RuntimeException;
use Symfony\Component\HttpFoundation\Response;

/** Carries a finished error response out of a transaction, so that the transaction is rolled back. */
class RefusedResponse extends RuntimeException
{
    public function __construct(public readonly Response $response)
    {
        parent::__construct('The request was refused.');
    }
}
