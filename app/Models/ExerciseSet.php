<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExerciseSet extends Model
{
    protected $fillable = ['training_run_id', 'kind', 'rpe', 'rir', 'position', 'request_id', 'minutes', 'reps', 'load', 'unit', 'recorded_at'];

    protected function casts(): array
    {
        return [
            'rpe' => 'integer', 'rir' => 'integer', 'position' => 'integer', 'minutes' => 'integer', 'reps' => 'integer',
            'load' => 'decimal:2',
            'recorded_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<WorkoutSession, $this> */
    public function workoutSession(): BelongsTo
    {
        return $this->belongsTo(WorkoutSession::class);
    }
}
