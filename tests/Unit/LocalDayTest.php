<?php

namespace Tests\Unit;

use App\Domain\Game\LocalDay;
use Carbon\CarbonImmutable;
use PHPUnit\Framework\TestCase;

class LocalDayTest extends TestCase
{
    public function test_tijuana_local_date_is_not_utc_date(): void
    {
        $day = LocalDay::at('America/Tijuana', CarbonImmutable::parse('2027-01-01 02:00:00 UTC'));
        $this->assertSame('2026-12-31', $day->date);
        $this->assertSame('2027-01-01T08:00:00+00:00', $day->expiresAt->toIso8601String());
    }

    public function test_next_local_midnight_respects_dst(): void
    {
        $spring = LocalDay::at('America/Tijuana', CarbonImmutable::parse('2026-03-08 08:00:00 UTC'));
        $fall = LocalDay::at('America/Tijuana', CarbonImmutable::parse('2026-11-01 07:00:00 UTC'));
        $this->assertSame('2026-03-09T07:00:00+00:00', $spring->expiresAt->toIso8601String());
        $this->assertSame('2026-11-02T08:00:00+00:00', $fall->expiresAt->toIso8601String());
    }
}
