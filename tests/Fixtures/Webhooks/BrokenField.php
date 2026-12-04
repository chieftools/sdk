<?php

namespace Tests\Fixtures\Webhooks;

use RuntimeException;

/**
 * A field whose resolver fails.
 */
final class BrokenField
{
    public function __invoke(): never
    {
        throw new RuntimeException('The lantern is broken.');
    }
}
