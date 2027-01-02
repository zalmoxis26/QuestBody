<?php

namespace App\Domain\Game;

use App\Models\Exercise;
use App\Models\Player;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class GameInbox
{
    private const HOURS = ['morning' => 7, 'afternoon' => 17, 'night' => 20];

    /** Rebuild from current facts so expired, claimed or corrected events disappear. */
    public static function snapshot(Player $player, array $adventure, CarbonImmutable $now): array
    {
        $local = $now->setTimezone($player->timezone);
        $date = $local->toDateString();
        $slot = $player->reminder_slot ?? 'open';
        $at = $local->setTime(self::HOURS[$slot] ?? 0, 0);
        $reads = $player->notice_reads ?? [];
        $items = [];
        $add = function (string $id, string $kind, string $title, string $body, string $target, ?string $exercise = null) use (&$items, $reads) {
            $items[] = compact('id', 'kind', 'title', 'body', 'target', 'exercise') + ['read' => in_array($id, $reads, true)];
        };

        $missions = $player->missions()->whereDate('local_date', $date)->with('exercise')
            ->orderBy('id')->get()->sortBy(fn ($m) => $m->daily_order ?? 255);
        $pending = $missions->whereIn('status', ['available', 'in_progress'])->pluck('exercise');
        if ($missions->isEmpty()) {
            // The first panel request can finish before the daily assignment request.
            $week = DailyPlan::orderedWeek($player->weekly_routine ?? DailyPlan::DEFAULT_WEEK);
            $codes = array_slice($week[$local->isoWeekday() - 1], 0, 3);
            $catalog = Exercise::visibleTo($player)->whereIn('code', $codes)->get()->keyBy('code');
            $pending = collect($codes)->map(fn ($code) => $catalog->get($code))->filter()->values();
        }
        $next = null;
        if ($slot !== 'off' && $pending->isNotEmpty()) {
            if ($local < $at) {
                $next = $at->toIso8601String();
            } else {
                $count = $pending->count();
                $add('plan:'.$date, 'plan', $count === 1 ? 'Te queda una misión' : "Tienes $count misiones para hoy",
                    $pending->pluck('name')->implode(' · '), 'today', $pending->first()->code);
            }
        }
        foreach ($adventure['quests'] as $quest) {
            if (! $quest['claimed'] && $quest['current'] >= $quest['target']) {
                $chest = in_array($quest['type'], ['boss', 'season'], true);
                $add('quest:'.$quest['code'], 'quest', $chest ? '¡Tu cofre está listo!' : 'Recompensa disponible',
                    $quest['name'].' · '.$quest['reward'].' monedas por reclamar', 'quests');
            }
        }
        if ($adventure['level'] > 1) {
            $add('level:'.$adventure['level'], 'level', '¡Alcanzaste el nivel '.$adventure['level'].'!',
                'Rango '.$adventure['rank'].' · Consulta tu evolución', 'performance');
        }
        foreach ($missions->where('status', 'completed')->sortByDesc('completed_at') as $mission) {
            $add('mission:'.$mission->id, 'mission', '¡Misión completada!',
                $mission->exercise->name.' · +'.$mission->xp_reward.' XP', 'today', $mission->exercise->code);
        }
        $badges = TrainingProgress::badgeNames();
        $earned = DB::table('player_badges')->where('player_id', $player->id)
            ->where('earned_at', '>=', $local->startOfDay()->subDays(6)->utc())
            ->orderByDesc('earned_at')->pluck('code');
        foreach ($earned as $code) {
            if (isset($badges[$code])) {
                $add('medal:'.$code, 'medal', 'Nueva medalla', $badges[$code], 'medals');
            }
        }
        foreach ($adventure['secrets'] as $secret) {
            if ($secret['unlocked']) {
                $add('secret:'.$secret['code'], 'medal', 'Logro secreto descubierto', $secret['name'], 'medals');
            }
        }
        if ($player->first_addition_at) {
            $add('aurora', 'frame', '¡Desbloqueaste el marco Aurora!', 'Tu primer ejercicio agregado tiene premio.', 'gifts');
        }
        if ($adventure['welcomed']) {
            $add('welcome', 'welcome', '¡Bienvenido a QuestBody!', '+'.Adventure::WELCOME_COINS.' monedas y el título Pionero. Ya son tuyos.', 'gifts');
        }

        return ['slot' => $slot, 'next_at' => $next, 'items' => $items];
    }
}
