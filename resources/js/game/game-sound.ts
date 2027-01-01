type GameSound = 'select' | 'save' | 'remove' | 'level';

let context: AudioContext | null = null;
let enabled = true;
if (typeof window !== 'undefined') {
    try { enabled = localStorage.getItem('qb-sound') !== 'off'; } catch { /* Storage may be unavailable. */ }
}

export function soundEnabled() { return enabled; }

export function setSoundEnabled(value: boolean) {
    enabled = value;
    try { localStorage.setItem('qb-sound', value ? 'on' : 'off'); } catch { /* Optional preference. */ }
}

export function playGameSound(kind: GameSound) {
    if (!enabled || typeof window === 'undefined') return;
    try {
        context ??= new AudioContext();
        if (context.state === 'suspended') void context.resume().catch(() => {});
        const audio = context;
        const now = audio.currentTime;
        // Short original interface signals; no external samples or background music.
        const notes = kind === 'level' ? [[523, 0, 0.13], [659, 0.12, 0.13], [784, 0.24, 0.24]]
            : kind === 'save' ? [[660, 0, 0.065], [880, 0.065, 0.10]]
            : kind === 'remove' ? [[380, 0, 0.09], [235, 0.07, 0.11]]
            : [[540, 0, 0.055]];
        for (const [frequency, delay, length] of notes) {
            const oscillator = audio.createOscillator();
            const gain = audio.createGain();
            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(frequency, now + delay);
            gain.gain.setValueAtTime(0.001, now + delay);
            gain.gain.exponentialRampToValueAtTime(kind === 'level' ? 0.087 : 0.045, now + delay + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.001, now + delay + length);
            oscillator.connect(gain).connect(audio.destination);
            oscillator.start(now + delay);
            oscillator.stop(now + delay + length + 0.015);
            oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        }
    } catch { /* Audio is optional. */ }
}
