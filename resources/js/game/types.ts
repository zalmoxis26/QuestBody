export type Goal = 'fuerza' | 'resistencia' | 'bienestar';
export type Unit = 'kg' | 'lb';
export type PlayerProfile = { alias: string; goal: Goal; timezone: string; unit: Unit };
export type AvatarAppearance = { base_key: string; skin_key: string; shirt_key: string };
export type GameStep = 'profile' | 'avatar' | 'today';
export type SavedProfile = {
    profile: PlayerProfile;
    next_step: GameStep;
    local_date: string;
    expires_at: string;
};
