<?php

namespace App\Domain\Game;

use Carbon\CarbonImmutable;
use DateTimeZone;

final class LocalDay
{
    public function __construct(
        public readonly string $date,
        public readonly CarbonImmutable $expiresAt,
    ) {}

    public static function at(string $timezone, ?CarbonImmutable $instant = null): self
    {
        $local = ($instant ?? CarbonImmutable::now('UTC'))->setTimezone(new DateTimeZone($timezone));

        return new self(
            $local->toDateString(),
            $local->startOfDay()->addDay()->utc(),
        );
    }
}
