<?php

namespace App\Http\Controllers\Game;

use App\Domain\Game\Adventure;
use App\Domain\Game\GameInbox;
use App\Domain\Game\LogEntry;
use App\Domain\Game\MedalBook;
use App\Domain\Game\TrainingJournal;
use App\Domain\Game\TrainingProgress;
use App\Domain\Game\WorkoutControl;
use App\Http\Controllers\Controller;
use App\Models\Player;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

final class JournalController extends Controller
{
    private function player(Request $request, bool $lock = false): Player
    {
        $query = $request->user()->player();
        $player = ($lock ? $query->lockForUpdate() : $query)->first();
        abort_unless($player && $player->avatar()->exists(), 409);

        return $player;
    }

    private function snapshot(Player $player, CarbonImmutable $now): array
    {
        $report = TrainingJournal::report($player, $now);
        $stats = TrainingProgress::stats($player);
        $adventure = Adventure::state($player, $report, $now, $stats);
        $medals = MedalBook::collect($player, $report, $stats, $adventure);
        unset($report['medal_counts']);

        return [$report, $adventure, $medals];
    }

    public function celebrate(Request $request): JsonResponse
    {
        abort_if($request->all() !== [], 422);

        return DB::transaction(function () use ($request) {
            $player = $this->player($request, true);
            [, , $medals] = $this->snapshot($player, CarbonImmutable::now('UTC'));

            return response()->json(['events' => MedalBook::celebrate($player, $medals)]);
        });
    }

    public function index(Request $request): JsonResponse
    {
        $player = $this->player($request);
        $now = CarbonImmutable::now('UTC');
        [$report, $adventure, $medals] = $this->snapshot($player, $now);
        $body = DB::table('physique_entries')->where('player_id', $player->id)->orderByDesc('local_date')
            ->selectRaw('id, local_date, weight_kg, arm, waist, chest, thigh, calf, CASE WHEN photo IS NULL THEN 0 ELSE 1 END as has_photo')
            ->get();

        return response()->json($report + [
            'body' => $body,
            'adventure' => $adventure,
            'medals' => $medals,
            'inbox' => GameInbox::snapshot($player, $adventure, $now, $medals),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function welcome(Request $request): JsonResponse
    {
        abort_if($request->all() !== [], 422);

        return DB::transaction(function () use ($request) {
            $player = $this->player($request, true);
            $granted = Adventure::welcome($player, CarbonImmutable::now('UTC'));

            return response()->json(['granted' => $granted, 'coins' => $granted ? Adventure::WELCOME_COINS : 0]);
        });
    }

    public function notifications(Request $request): JsonResponse
    {
        $data = $request->validate([
            'slot' => ['required_without:read', 'prohibits:read', 'in:open,morning,afternoon,night,off'],
            'read' => ['required_without:slot', 'array', 'list', 'min:1', 'max:128'],
            'read.*' => ['string', 'distinct', 'max:90'],
        ]);
        abort_if(array_diff(array_keys($request->all()), ['slot', 'read']) !== [], 422);

        return DB::transaction(function () use ($request, $data) {
            $player = $this->player($request, true);
            if (isset($data['slot'])) {
                $player->forceFill(['reminder_slot' => $data['slot']])->save();
            } else {
                // An older tab can only acknowledge the keys that were actually shown.
                $now = CarbonImmutable::now('UTC');
                [, $adventure, $medals] = $this->snapshot($player, $now);
                $items = GameInbox::snapshot($player, $adventure, $now, $medals)['items'];
                $visible = array_column($items, 'id');
                $read = array_intersect($data['read'], $visible);
                $known = array_unique([...$read, ...($player->notice_reads ?? [])]);
                // Keep permanent unlocks and bound the rolling history of time-limited notices.
                $permanent = array_filter($known, fn ($key) => ! preg_match('/^(plan|quest|mission):/', $key));
                $recent = array_slice(array_diff($known, $permanent), 0, 100);
                $player->forceFill(['notice_reads' => array_values([...$permanent, ...$recent])])->save();
            }

            return response()->json(['saved' => true]);
        });
    }

    public function start(Request $request): JsonResponse
    {
        $data = $request->validate(['request_id' => ['required', 'uuid']]);

        return DB::transaction(function () use ($request, $data) {
            $player = $this->player($request, true);
            $now = CarbonImmutable::now('UTC');
            $old = DB::table('training_runs')->where('player_id', $player->id)
                ->where('request_id', $data['request_id'])->value('id');
            $id = $old ?? LogEntry::activeRun($player);
            if ($id) {
                return response()->json(['id' => $id, 'replayed' => true]);
            }
            $id = DB::table('training_runs')->insertGetId([
                'player_id' => $player->id, 'request_id' => $data['request_id'],
                'local_date' => $now->setTimezone($player->timezone)->toDateString(), 'started_at' => $now,
            ]);

            return response()->json(['id' => $id, 'replayed' => false], 201);
        });
    }

    public function finish(Request $request, int $run): JsonResponse
    {
        return DB::transaction(function () use ($request, $run) {
            $player = $this->player($request, true);
            $query = DB::table('training_runs')->where('player_id', $player->id)->where('id', $run);
            $record = $query->first();
            abort_unless($record, 404);
            $now = CarbonImmutable::now('UTC');
            $changed = $query->whereNull('ended_at')->update(WorkoutControl::settle($record, $now) + ['ended_at' => $now]);

            return response()->json(['id' => $run, 'replayed' => ! $changed]);
        });
    }

    public function controls(Request $request, int $run): JsonResponse
    {
        $data = $request->validate([
            'action' => ['required', 'in:focus,target,rest,stop,extend'],
            'code' => ['required_if:action,focus', 'string', 'max:100'],
            'source' => ['required_if:action,focus', 'in:mission,extra,routine'],
            'seconds' => ['required_if:action,target', 'integer', 'in:0,30,60,90,120,180'],
        ]);

        return DB::transaction(function () use ($request, $run, $data) {
            $player = $this->player($request, true);
            $record = DB::table('training_runs')->where('player_id', $player->id)->where('id', $run)->first();
            abort_unless($record, 404);
            abort_if($record->ended_at, 409);
            $now = CarbonImmutable::now('UTC');
            WorkoutControl::apply($player, $record, $data, $now);

            return response()->json(['saved' => true]);
        });
    }

    public function body(Request $request): JsonResponse
    {
        $player = $this->player($request);
        $today = CarbonImmutable::now($player->timezone)->toDateString();
        $rules = ['local_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:1900-01-01', 'before_or_equal:'.$today],
            'photo' => ['sometimes', 'nullable', 'string', 'max:1400000']];
        foreach (['weight_kg', 'arm', 'waist', 'chest', 'thigh', 'calf'] as $field) {
            $rules[$field] = ['sometimes', 'nullable', 'numeric', 'between:0.1,999', 'decimal:0,2'];
        }
        $data = $request->validate($rules);
        $date = $data['local_date'];
        unset($data['local_date']);
        if (isset($data['photo'])) {
            $bytes = base64_decode($data['photo'], true);
            $image = $bytes ? @getimagesizefromstring($bytes) : false;
            abort_unless($image && $image[2] === IMAGETYPE_JPEG && max($image[0], $image[1]) <= 2000, 422);
            $data['photo'] = Crypt::encryptString($data['photo']);
        }
        DB::transaction(function () use ($request, $player, $data, $date) {
            $this->player($request, true);
            $key = ['player_id' => $player->id, 'local_date' => $date];
            if (! array_filter($data)) {
                $entry = DB::table('physique_entries')->where($key)->first();
                $remaining = array_diff_key((array) $entry, $key, ['id' => true], $data);
                abort_unless($data && array_filter($remaining), 422);
            }
            DB::table('physique_entries')->updateOrInsert($key, $data);
        });

        return response()->json(['local_date' => $date]);
    }

    public function photo(Request $request, int $entry): Response
    {
        $photo = DB::table('physique_entries')->where('player_id', $this->player($request)->id)
            ->where('id', $entry)->value('photo');
        abort_unless($photo, 404);

        return response(base64_decode(Crypt::decryptString($photo)), 200, [
            'Content-Type' => 'image/jpeg', 'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function deleteBody(Request $request, int $entry): JsonResponse
    {
        abort_unless(DB::table('physique_entries')->where('player_id', $this->player($request)->id)
            ->where('id', $entry)->delete(), 404);

        return response()->json(['deleted' => true]);
    }

    public function adventure(Request $request): JsonResponse
    {
        $data = $request->validate(['action' => ['required', 'in:claim,buy,equip,unequip'], 'code' => ['required', 'string', 'max:60']]);
        abort_if(array_diff(array_keys($request->all()), array_keys($data)) !== [], 422);

        return DB::transaction(function () use ($request, $data) {
            $player = $this->player($request, true);
            $now = CarbonImmutable::now('UTC');
            $report = TrainingJournal::report($player, $now);

            $before = TrainingProgress::stats($player);
            $adventure = Adventure::apply($player, $report, $now, $data['action'], $data['code']);
            $progress = TrainingProgress::stats($player);

            return response()->json($adventure + [
                'progress' => $progress,
                'xp_delta' => $progress['total_xp'] - $before['total_xp'],
            ]);
        });
    }
}
