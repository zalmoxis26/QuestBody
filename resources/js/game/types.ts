export type Goal = 'fuerza' | 'resistencia' | 'bienestar';
export type Unit = 'kg' | 'lb';
export type PlayerProfile = { alias: string; goal: Goal; timezone: string; unit: Unit };
export type AvatarSelection = { base_key: string; skin_key: string; shirt_key: string };
export type AvatarAppearance = AvatarSelection & { wrist_item_code: string | null };
export type AvatarColor = { key: string; label: string; color: string };
export type AvatarCatalog = {
    bases: { key: string; label: string; portrait_key: string }[];
    skins: AvatarColor[];
    shirts: AvatarColor[];
};
export type SavedAvatar = { avatar: AvatarAppearance; next_step: 'today' };
export type GameStep = 'profile' | 'avatar' | 'today';
export type SavedProfile = {
    profile: PlayerProfile;
    next_step: GameStep;
    local_date: string;
    expires_at: string;
};

export type MissionSummary = {
    id: number;
    title: string;
    status: 'available' | 'in_progress' | 'completed' | 'expired';
    local_date: string;
    expires_at: string;
    target_sets: number;
    sets_done: number;
    minutes_done: number;
    target_minutes: number | null;
    xp_reward: number;
    strength_reward: number;
    exercise: { category: TrainingCategory; code: string; name: string; instructions: string; equipment: string; muscle_group: string; image_key: string; image_alt: string };
    session: { id: number; sets: MissionSet[] } | null;
};
export type PlayerProgress = { total_xp: number; level: number; level_xp: number; next_level_cost: number; strength: number; resistance: number; agility: number; flexibility: number; consistency: number; cardio_minutes: number; agility_minutes: number; mobility_minutes: number; rank: string; completed_missions: number; extra_sets: number; strength_sets: number; activity_xp: number };
export type Effort = { kind?: 'normal' | 'warmup' | 'superset_a' | 'superset_b' | 'drop'; rpe?: number | null; rir?: number | null };
export type MissionSet = Effort & { id: number; position: number; reps: number | null; load: string | null; unit: Unit | null; minutes: number | null };
export type SetInput = Effort & { request_id: string; position: number } & ({ minutes: number } | { reps: number; load: string; unit: Unit });
export type ProgressHandler = (progress: PlayerProgress, delta?: number, unlocks?: string[], action?: 'mission' | 'activity' | 'set' | 'remove' | 'edit' | 'purchase') => void;
export type MissionReward = { xp: number; strength: number; achievement: string | null; item: string | null };
export type SetResponse = ProgressChange & { replayed: boolean; mission: MissionSummary; reward: MissionReward | null };
export type TodayResponse = { server_time: string; local_date: string; expires_at: string; missions: MissionSummary[]; progress: PlayerProgress };
export type MissionResponse = { mission: MissionSummary };


export type InventoryItem = { code: string; name: string; slot: 'wrist'; owned: boolean; equipped: boolean; acquired_at: string | null };
export type PlayerAchievement = { code: string; name: string; unlocked: boolean; earned_at: string | null; item_name: string };
export type MissionHistory = MissionSummary & { xp_earned: number };
export type ProgressResponse = { avatar: AvatarAppearance; progress: PlayerProgress; items: InventoryItem[]; achievements: PlayerAchievement[]; badges: MilestoneBadge[]; history: MissionHistory[]; completed_missions: number };
export type EquipmentResponse = { avatar: AvatarAppearance };

export type TrainingCategory = 'strength' | 'cardio' | 'mobility' | 'agility';
export type TrainingExercise = MissionSummary['exercise'] & { category: TrainingCategory; tips: string | null; alternative: string | null };
export type CalendarDay = {
    date: string; codes: string[]; custom: boolean; done: string[];
    status: 'complete' | 'partial' | 'missed' | 'rest' | 'planned';
};
export type TrainingResponse = {
    calendar: CalendarDay[];
    week: string[][];
    default_week: string[][];
    weekday: number;
    local_date: string;
    catalog: TrainingExercise[];
    activities: ActivityRecord[];
    routine_history: { date: string; codes: string[] }[];
    has_custom_week: boolean;
    today: string[];
};
export type EvolvingMedal = {
    code: string; name: string; group: string; criterion: string; unit: string;
    current: number; target: number; goals: number[]; tier: number; rank: string | null;
    pending: boolean; previous: number; date: string | null;
};
export type MilestoneBadge = { group: string; current: number; target: number; code: string; name: string; criterion: string; unlocked: boolean; earned_at: string | null };

export type ActivityRecord = Effort & { is_routine: boolean | number; id: number; local_date: string; minutes: number; reps: number | null; load: string | number | null; unit: Unit | null; category: TrainingCategory; exercise_code: string; name: string; xp: number };
export type ProgressChange = { unlocks?: string[]; progress: PlayerProgress; xp_delta: number };
export type SetCorrection = ProgressChange & { mission: MissionSummary; avatar: AvatarAppearance };
