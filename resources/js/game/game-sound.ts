type Pulse = [startHz: number, endHz: number, delay: number, length: number, volume: number, wave?: OscillatorType];

// Original UI effects. Pitch envelopes give taps, metal and XP different textures.
const sounds = {
    rest: [[920, 930, 0, .21, .067], [920, 930, .26, .21, .067], [1230, 1240, .52, .42, .076]],
    chest: [[140, 60, 0, .24, .09, 'triangle'], [640, 1550, .11, .35, .062], [1740, 1630, .28, .46, .034]],
    select: [[590, 810, 0, .046, .043]],
    add: [[345, 680, 0, .08, .063, 'triangle'], [1220, 1450, .044, .12, .033]],
    remove: [[480, 215, 0, .12, .054, 'triangle']],
    save: [[540, 795, 0, .09, .05], [980, 1090, .075, .17, .041]],
    set: [[220, 110, 0, .11, .09, 'triangle'], [1420, 1310, .015, .105, .029]],
    xp: [[425, 810, 0, .08, .058], [1050, 1320, .055, .13, .053], [2180, 2130, .1, .23, .017]],
    medal: [[780, 930, 0, .34, .058], [1900, 1870, .015, .32, .03], [2810, 2800, .08, .4, .021]],
    mission: [[180, 72, 0, .26, .11, 'triangle'], [420, 1030, 0, .16, .064], [1530, 1510, .12, .36, .055], [3110, 2990, .15, .36, .018]],
    level: [[160, 58, 0, .4, .12, 'triangle'], [240, 1180, 0, .32, .056], [1030, 1360, .16, .2, .035, 'triangle'], [810, 880, .31, .61, .075], [1760, 1755, .32, .67, .04], [2670, 2640, .37, .53, .022]],
} satisfies Record<string, Pulse[]>;

let context: AudioContext | null = null;
let output: GainNode | null = null;
let enabled = true;
if (typeof window !== 'undefined') {
    try { enabled = localStorage.getItem('qb-sound') !== 'off'; } catch { /* Optional preference. */ }
}

export function soundEnabled() { return enabled; }

export function setSoundEnabled(value: boolean) {
    enabled = value;
    if (output && context) output.gain.setTargetAtTime(value ? 1 : 0, context.currentTime, .008);
    try { localStorage.setItem('qb-sound', value ? 'on' : 'off'); } catch { /* Optional preference. */ }
}

export function playGameSound(kind: keyof typeof sounds) {
    if (!enabled || typeof window === 'undefined') return;
    try {
        if (!context || context.state === 'closed') {
            context = new AudioContext();
            output = context.createGain();
            output.connect(context.destination);
        }
        if (context.state === 'suspended') void context.resume().catch(() => {});
        const audio = context;
        const pulses: Pulse[] = sounds[kind];
        for (const [from, to, delay, length, peak, waveform] of pulses) {
            const start = audio.currentTime + delay;
            const oscillator = audio.createOscillator();
            const gain = audio.createGain();
            oscillator.type = waveform ?? 'sine';
            oscillator.frequency.setValueAtTime(from, start);
            oscillator.frequency.exponentialRampToValueAtTime(to, start + length * .72);
            gain.gain.setValueAtTime(.0001, start);
            gain.gain.exponentialRampToValueAtTime(peak, start + .006);
            gain.gain.exponentialRampToValueAtTime(.0001, start + length);
            oscillator.connect(gain).connect(output!);
            oscillator.start(start);
            oscillator.stop(start + length + .012);
            oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        }
    } catch { /* Gameplay remains available without audio. */ }
}
