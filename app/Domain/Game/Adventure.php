<?php

namespace App\Domain\Game;

use App\Models\Player;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class Adventure
{
    public const WELCOME_COINS = 20;

    // Both grants run in a transaction with the player's row locked.
    public static function welcome(Player $player, CarbonImmutable $now): bool
    {
        return (bool) DB::table('game_claims')->insertOrIgnore([
            'player_id' => $player->id, 'code' => 'welcome', 'coins' => self::WELCOME_COINS, 'claimed_at' => $now,
        ]);
    }

    public static function firstAddition(Player $player): bool
    {
        if ($player->first_addition_at !== null) {
            return false;
        }
        $player->forceFill(['first_addition_at' => CarbonImmutable::now('UTC')])->save();

        return true;
    }

    private const QUESTS = [
        'bonus' => ['Especial diario', 'Acumula 5 minutos de movilidad.', 5, 5],
        'weekly' => ['Semana activa', 'Entrena en dos días distintos.', 2, 15],
        'monthly' => ['Paso constante', 'Acumula ocho días activos este mes.', 8, 40],
        'boss' => ['Guardián de hierro', 'Completa seis misiones esta semana para abrir su cofre.', 6, 30],
        'season' => ['Temporada', 'Completa 12 misiones este trimestre para abrir el cofre de temporada.', 12, 60],
    ];

    private const SEASONS = ['Aurora', 'Jardín solar', 'Marea alta', 'Noche estelar'];

    // Cosmetics grant a one-time XP bonus based on the recorded price.
    private const SHOP = [
        ['mint', 'Pulso menta', 'frame', 'Común', 6, 1],
        ['nova', 'Nebulosa', 'frame', 'Raro', 20, 1],
        ['ember', 'Fuego astral', 'frame', 'Épico', 45, 1],
        ['sun', 'Corona solar', 'frame', 'Legendario', 100, 1],
        ['wanderer', 'Explorador', 'title', 'Raro', 12, 1],
        ['forge', 'Alma de acero', 'title', 'Épico', 35, 1],
        ['reef', 'Arrecife', 'frame', 'Común', 8, 1],
        ['petal', 'Flor de cerezo', 'frame', 'Común', 10, 1],
        ['pulse', 'Circuito', 'frame', 'Común', 12, 1],
        ['dune', 'Dunas', 'frame', 'Común', 14, 1],
        ['tide', 'Marea lunar', 'frame', 'Raro', 22, 1],
        ['thorn', 'Zarza', 'frame', 'Raro', 24, 1],
        ['prism', 'Prisma polar', 'frame', 'Raro', 26, 1],
        ['storm', 'Tormenta', 'frame', 'Raro', 30, 1],
        ['lotus', 'Loto azul', 'frame', 'Raro', 34, 1],
        ['obsidian', 'Obsidiana', 'frame', 'Épico', 42, 1],
        ['venom', 'Colmillos', 'frame', 'Épico', 48, 1],
        ['phantom', 'Espectro', 'frame', 'Épico', 55, 1],
        ['dragon', 'Furia de dragón', 'frame', 'Épico', 60, 1],
        ['comet', 'Cometa', 'frame', 'Épico', 70, 1],
        ['glacier', 'Glaciar', 'frame', 'Legendario', 85, 1],
        ['royal', 'Dinastía', 'frame', 'Legendario', 110, 1],
        ['eclipse', 'Eclipse', 'frame', 'Legendario', 125, 1],
        ['phoenix', 'Fénix', 'frame', 'Legendario', 145, 1],
        ['cosmos', 'Cosmos', 'frame', 'Legendario', 175, 1],
        ['scout', 'Buscador de retos', 'title', 'Común', 8, 1],
        ['steady', 'Paso firme', 'title', 'Común', 10, 1],
        ['pilot', 'Piloto estelar', 'title', 'Raro', 18, 1],
        ['keeper', 'Guardián', 'title', 'Raro', 25, 1],
        ['titan', 'Titán', 'title', 'Épico', 42, 1],
        ['alchemist', 'Alquimista', 'title', 'Épico', 55, 1],
        ['sovereign', 'Soberano solar', 'title', 'Legendario', 95, 1],
        ['immortal', 'Inmortal', 'title', 'Legendario', 150, 1],
    ];

    public static function purchaseXp(int $price): int
    {
        return $price > 0 ? min(25, max(5, intdiv($price, 5))) : 0;
    }

    private static function periods(CarbonImmutable $local): array
    {
        $week = $local->startOfWeek(CarbonImmutable::MONDAY)->toDateString();

        return [
            'bonus' => $local->toDateString(), 'weekly' => $week, 'monthly' => $local->format('Y-m'),
            'boss' => $week, 'season' => $local->year.'-Q'.$local->quarter,
        ];
    }

    private static function streak(Player $player, CarbonImmutable $local, array $days): int
    {
        if (! $days) {
            return 0;
        }
        $active = array_fill_keys(array_column($days, 'date'), true);
        $overrides = DB::table('routine_dates')->where('player_id', $player->id)
            ->whereBetween('local_date', [$days[0]['date'], $local->toDateString()])->pluck('codes', 'local_date');
        $versions = DB::table('routine_revisions')->where('player_id', $player->id)->orderBy('local_date')->get()->all();
        $default = LogEntry::activeDays($player->weekly_routine ?? DailyPlan::DEFAULT_WEEK);
        $count = 0;
        // Skip rest days and give the player until local midnight to train today.
        for ($day = $local; $day->toDateString() >= $days[0]['date']; $day = $day->subDay()) {
            $date = $day->toDateString();
            while ($versions && end($versions)->local_date > $date) {
                array_pop($versions);
            }
            $scheduled = $versions ? json_decode(end($versions)->active_days, true) : $default;
            if (isset($active[$date])) {
                $count++;
            } elseif ($day !== $local && (isset($overrides[$date])
                ? (bool) json_decode($overrides[$date], true)
                : in_array($day->isoWeekday(), $scheduled, true))) {
                break;
            }
        }

        return $count;
    }

    public static function state(Player $player, array $report, CarbonImmutable $now, ?array $stats = null): array
    {
        $local = $now->setTimezone($player->timezone);
        $periods = self::periods($local);
        $totals = [];
        foreach ($report['days'] as $day) {
            $period = self::periods(CarbonImmutable::parse($day['date'], 'UTC'));
            foreach (['bonus' => $day['mobility'], 'weekly' => 1, 'monthly' => 1,
                'boss' => $day['missions'], 'season' => $day['missions']] as $key => $delta) {
                $id = $key.':'.$period[$key];
                $totals[$id] = ($totals[$id] ?? 0) + $delta;
            }
        }
        $stats ??= TrainingProgress::stats($player);
        $claims = DB::table('game_claims')->where('player_id', $player->id)->orderBy('id')->pluck('coins', 'code');
        $funds = intdiv($stats['training_xp'], 10) + (int) $claims->get('welcome', 0);
        $chests = $rewards = 0;
        // Corrections can invalidate a period. Recompute eligibility without issuing another claim.
        foreach ($claims as $code => $coins) {
            $key = explode(':', $code)[0];
            if (isset(self::QUESTS[$key]) && ($totals[$code] ?? 0) >= self::QUESTS[$key][2]) {
                $rewards++;
                $funds += $coins;
                $chests += (int) in_array($key, ['boss', 'season'], true);
            }
        }
        $quests = [];
        foreach (self::QUESTS as $key => [$name, $description, $target, $reward]) {
            $code = $key.':'.$periods[$key];
            $earned = ($totals[$code] ?? 0) >= $target;
            $end = match ($key) {
                'bonus' => $local,
                'weekly', 'boss' => $local->endOfWeek(CarbonImmutable::SUNDAY),
                'monthly' => $local->endOfMonth(),
                'season' => $local->endOfQuarter(),
            };
            $quests[] = [
                'code' => $code, 'type' => $key, 'ends' => $end->toDateString(),
                'name' => $key === 'season' ? self::SEASONS[$local->quarter - 1] : $name,
                'description' => $description, 'target' => $target, 'reward' => $reward,
                'current' => min($target, $totals[$code] ?? 0), 'claimed' => $earned && $claims->has($code),
            ];
        }
        // Preserve purchase order. If corrections reduce funds, restore items as the balance recovers.
        $owned = [];
        foreach ($claims as $code => $coins) {
            if ($coins < 0) {
                $rewards++;
                $funds += $coins;
                $owned[$code] = $funds >= 0;
            }
        }
        $items = [];
        $path = RankPath::summary($stats['total_xp']);
        $catalog = [];
        foreach ($path['rows'] as $rank) {
            $catalog[] = [$rank['code'], $rank['label'], 'title', $rank['rarity'], 0, $rank['level']];
        }
        $catalog = array_merge($catalog, self::SHOP);
        foreach ($path['rows'] as $rank) {
            $catalog[] = [$rank['frame'], $rank['reward'], 'frame', $rank['rarity'], 0, 0, $rank['goals'][4], $rank['name'].' V'];
        }
        if ($claims->has('welcome')) {
            $catalog[] = ['pioneer', 'Pionero', 'title', 'Épico', 0, 0];
        }
        if ($player->first_addition_at !== null) {
            $catalog[] = ['aurora', 'Aurora', 'frame', 'Raro', 0, 0];
        }
        foreach ($catalog as $entry) {
            [$code, $name, $slot, $rarity, $price, $level] = $entry;
            $requiredXp = $entry[6] ?? null;
            $requirement = $entry[7] ?? null;
            $purchased = $claims->has('buy:'.$code);
            $available = $price ? ($owned['buy:'.$code] ?? false) : ($requiredXp !== null
                ? $stats['total_xp'] >= $requiredXp : $stats['level'] >= $level);
            $equipped = $available && ($player->game_style[$slot] ?? null) === $code;
            $purchaseXp = self::purchaseXp($price);
            $items[] = compact('code', 'name', 'slot', 'rarity', 'price', 'level', 'purchased', 'available', 'equipped', 'requiredXp', 'requirement', 'purchaseXp');
        }

        $streak = self::streak($player, $local, $report['days']);
        $secrets = [];
        foreach ([
            ['triad', 'Día perfecto', 'Completa tres misiones en un día.', max(array_column($report['days'], 'missions') ?: [0]) >= 3],
            ['treasure', 'Cazatesoros', 'Abre un cofre semanal o de temporada.', $chests > 0],
            ['versatile', 'Multiclase', 'Consigue puntos en los cuatro atributos.', min($stats['strength'], $stats['resistance'], $stats['agility'], $stats['flexibility']) > 0],
        ] as [$code, $name, $criterion, $unlocked]) {
            $secrets[] = [
                'code' => $code, 'group' => 'Secretas', 'unlocked' => $unlocked,
                'name' => $unlocked ? $name : 'Secreto '.(count($secrets) + 1),
                'criterion' => $unlocked ? $criterion : 'Descubre este logro entrenando y explorando los retos.',
                'current' => (int) $unlocked, 'target' => 1, 'earned_at' => null,
            ];
        }

        return compact('path', 'quests', 'items', 'streak', 'chests', 'rewards', 'secrets') + [
            'welcomed' => $claims->has('welcome'), 'level' => $stats['level'], 'rank' => $stats['rank'],
            'coins' => max(0, $funds), 'shortfall' => max(0, -$funds),
        ];
    }

    /** Caller holds the player lock. Prices and periods come exclusively from the server. */
    public static function apply(Player $player, array $report, CarbonImmutable $now, string $action, string $code): array
    {
        $state = self::state($player, $report, $now);
        if ($action === 'claim') {
            $quest = collect($state['quests'])->firstWhere('code', $code);
            abort_unless($quest && $quest['current'] >= $quest['target'], 409);
            $coins = $quest['reward'];
        } else {
            $item = collect($state['items'])->firstWhere('code', $code);
            abort_unless($item, 422);
            if ($action === 'buy') {
                abort_unless($item['price'] && ($item['purchased'] || $state['coins'] >= $item['price']), 409);
                $coins = -$item['price'];
                $code = 'buy:'.$code;
            } else {
                abort_unless($item['available'] && ($action === 'equip' || $item['equipped']), 409);
                $style = $player->game_style ?? [];
                $style[$item['slot']] = $action === 'equip' ? $code : null;
                $player->forceFill(['game_style' => $style])->save();

                return self::state($player, $report, $now);
            }
        }
        DB::table('game_claims')->insertOrIgnore([
            'player_id' => $player->id, 'code' => $code, 'coins' => $coins, 'claimed_at' => $now,
        ]);

        return self::state($player, $report, $now);
    }
}
