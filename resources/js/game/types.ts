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
    xp_reward: number;
    strength_reward: number;
    exercise: { code: string; name: string; instructions: string; equipment: string; muscle_group: string; image_key: string; image_alt: string };
    session: { id: number; sets: { id: number; position: number; reps: number; load: string; unit: Unit }[] } | null;
};
export type TodayResponse = { server_time: string; local_date: string; expires_at: string; missions: MissionSummary[] };
export type MissionResponse = { mission: MissionSummary };

export type DailyMissionsResponse = { missions: MissionSummary[] };
