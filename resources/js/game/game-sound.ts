type Pulse = [startHz: number, endHz: number, delay: number, length: number, volume: number, wave?: OscillatorType];

// Original UI effects. Pitch envelopes give taps, metal and XP different textures.
const sounds = {
    bell: [[1050, 1040, 0, .41, .055], [2460, 2430, 0, .26, .021], [1550, 1530, .065, .36, .029]],
    read: [[850, 440, 0, .08, .042], [1240, 760, .08, .09, .033]],
    welcome: [[240, 88, 0, .35, .075, 'triangle'], [415, 1480, .04, .27, .056], [1220, 1210, .19, .58, .051], [2440, 2410, .22, .56, .019]],
    aurora: [[180, 70, 0, .22, .075], [600, 1340, .04, .26, .048], [1650, 1760, .15, .44, .041], [2640, 2610, .26, .48, .023]],
    exercise: [[210, 88, 0, .19, .082, 'triangle'], [465, 1080, .015, .14, .058], [1360, 1460, .11, .25, .047], [2820, 2800, .14, .18, .014]],
    navigate: [[295, 610, 0, .09, .045, 'triangle'], [930, 815, .021, .075, .018]],
    open: [[350, 760, 0, .108, .044], [1150, 1250, .028, .08, .022]],
    close: [[690, 310, 0, .09, .04, 'triangle']],
    filter: [[780, 990, 0, .065, .042], [1220, 830, .016, .045, .015]],
    tick: [[1250, 800, 0, .044, .034, 'triangle']],
    drop: [[335, 115, 0, .09, .069], [990, 570, .015, .05, .028, 'triangle']],
    start: [[200, 95, 0, .17, .078], [460, 1140, .04, .22, .06, 'triangle']],
    finish: [[170, 64, 0, .29, .09, 'triangle'], [655, 920, .055, .38, .053], [1880, 1860, .16, .51, .034]],
    pause: [[720, 380, 0, .16, .05], [520, 285, .076, .16, .043]],
    resume: [[355, 680, 0, .14, .054], [660, 1080, .07, .12, .034]],
    extend: [[550, 845, 0, .091, .042], [1160, 1230, .063, .11, .031]],
    coins: [[1440, 1390, 0, .23, .042], [2590, 2550, .01, .16, .021], [1870, 1810, .09, .32, .045]],
    purchase: [[185, 78, 0, .22, .06, 'triangle'], [1480, 1420, .015, .14, .032], [2430, 2270, .045, .20, .022], [660, 910, .09, .22, .033], [1320, 1360, .17, .35, .028], [2640, 2510, .185, .40, .012]],
    equip: [[230, 85, 0, .13, .083, 'triangle'], [1570, 1260, .025, .13, .027], [830, 1020, .07, .19, .044]],
    rest: [[920, 930, 0, .21, .067], [920, 930, .26, .21, .067], [1230, 1240, .52, .42, .076]],
    chest: [[140, 60, 0, .24, .09, 'triangle'], [640, 1550, .11, .35, .062], [1740, 1630, .28, .46, .034]],
    select: [[590, 810, 0, .046, .043]],
    add: [[345, 680, 0, .08, .063, 'triangle'], [1220, 1450, .044, .12, .033]],
    remove: [[480, 215, 0, .12, .054, 'triangle']],
    save: [[540, 795, 0, .09, .05], [980, 1090, .075, .17, .041]],
    set: [[220, 110, 0, .11, .09, 'triangle'], [1420, 1310, .015, .105, .029]],
    xp: [[190, 95, 0, .12, .045, 'triangle'], [510, 690, .005, .12, .045, 'triangle'], [1080, 1120, .075, .20, .033], [2160, 2090, .09, .28, .012]],
    stone: [[165, 68, 0, .21, .1, 'triangle'], [430, 195, .016, .16, .074], [760, 610, .13, .17, .04, 'triangle']],
    iron: [[205, 80, 0, .2, .085], [845, 807, .025, .34, .053, 'triangle'], [2160, 1980, .026, .26, .026]],
    bronze: [[240, 94, 0, .24, .085, 'triangle'], [630, 600, .04, .43, .068], [1540, 1490, .044, .4, .029], [995, 950, .17, .27, .033]],
    copper: [[260, 100, 0, .24, .08, 'triangle'], [650, 1000, .02, .16, .062], [1170, 1130, .12, .48, .041], [2320, 2270, .12, .38, .025]],
    silver: [[355, 110, 0, .18, .08], [960, 1300, .02, .22, .045], [1870, 1865, .15, .56, .037], [2610, 2590, .21, .51, .024]],
    gold: [[160, 63, 0, .42, .112, 'triangle'], [460, 1320, .03, .33, .062], [930, 915, .24, .74, .063], [1930, 1880, .245, .58, .029], [2800, 2760, .32, .4, .018]],
    diamond: [[175, 52, 0, .49, .116, 'triangle'], [530, 1770, .024, .35, .053], [1210, 1190, .24, .86, .052], [2420, 2380, .24, .66, .033], [1830, 1790, .36, .62, .027], [3020, 3010, .49, .48, .016]],
    promote: [[210, 1290, 0, .27, .055, 'triangle'], [920, 1960, .07, .19, .019]],
    medal: [[780, 930, 0, .34, .058], [1900, 1870, .015, .32, .03], [2810, 2800, .08, .4, .021]],
    mission: [[180, 72, 0, .26, .11, 'triangle'], [420, 1030, 0, .16, .064], [1530, 1510, .12, .36, .055], [3110, 2990, .15, .36, .018]],
    level: [[170, 75, 0, .28, .065, 'triangle'], [392, 400, .03, .19, .035, 'triangle'], [523, 530, .13, .22, .04, 'triangle'], [659, 665, .23, .25, .04], [988, 1000, .34, .48, .035], [1976, 1950, .36, .38, .012]],
} satisfies Record<string, Pulse[]>;

let context: AudioContext | null = null;
let output: GainNode | null = null;
let noise: AudioBuffer | null = null;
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

// Browsers may require a gesture before playing a reward or timer cue.
export function prepareGameSound() {
    if (!enabled || typeof window === 'undefined' || context?.state === 'running') return;
    try {
        if (!context || context.state === 'closed') {
            context = new AudioContext();
            output = context.createGain();
            const compressor = context.createDynamicsCompressor();
            compressor.threshold.value = -16;
            compressor.knee.value = 16;
            compressor.ratio.value = 4;
            compressor.attack.value = .004;
            compressor.release.value = .16;
            output.connect(compressor).connect(context.destination);
            noise = null;
        }
        if (context.state === 'suspended') void context.resume().catch(() => {});
    } catch { /* Web Audio may be unavailable. */ }
}

let lastTap = -Infinity;
export function playGameSound(kind: keyof typeof sounds) {
    if (!enabled || typeof window === 'undefined') return;
    if (['tick', 'filter', 'navigate', 'select', 'add', 'remove', 'drop'].includes(kind)) {
        const now = performance.now();
        if (now - lastTap < 45) return;
        lastTap = now;
    }
    playPulses(sounds[kind]);
    if (kind === 'purchase' || kind === 'level' || kind === 'mission') {
        playTexture(.018, .22, .026, 650, 3400);
        playTexture(.19, .30, .014, 3100, 1300);
    }
}

// Short low-volume clicks rise with the count, independently of frame rate.
export function playXpTick(fraction: number) {
    if (!enabled || typeof window === 'undefined') return;
    const f = Math.max(0, Math.min(1, fraction));
    const hz = 460 * Math.pow(2, f);
    playPulses([[hz * .74, hz, 0, .086, .038, 'triangle'], [hz * 2, hz * 1.93, .005, .072, .015], [120, 75, 0, .035, .013]]);
}

// Filtered transients give rewards a soft metallic impact and a rising shimmer.
function playTexture(delay: number, length: number, volume: number, from: number, to: number) {
    if (!enabled || !context || !output || context.state !== 'running') return;
    try {
        const audio = context;
        if (!noise) {
            noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
            const samples = noise.getChannelData(0);
            for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        }
        const node = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
        const start = audio.currentTime + delay;
        node.buffer = noise;
        filter.type = 'bandpass';
        filter.Q.value = .8;
        filter.frequency.setValueAtTime(from, start);
        filter.frequency.exponentialRampToValueAtTime(to, start + length);
        gain.gain.setValueAtTime(.0001, start);
        gain.gain.exponentialRampToValueAtTime(volume, start + .012);
        gain.gain.exponentialRampToValueAtTime(.0001, start + length);
        node.connect(filter).connect(gain).connect(output);
        node.start(start); node.stop(start + length);
        node.onended = () => { node.disconnect(); filter.disconnect(); gain.disconnect(); };
    } catch { /* Optional sound layer. */ }
}

function playPulses(pulses: Pulse[]) {
    prepareGameSound();
    if (!context || !output || context.state !== 'running') return;
    try {
        const audio = context;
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
            oscillator.connect(gain).connect(output);
            oscillator.start(start);
            oscillator.stop(start + length + .012);
            oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        }
    } catch { /* Gameplay remains available without audio. */ }
}

const metals = ['stone', 'iron', 'bronze', 'copper', 'silver', 'gold', 'diamond'] as const;

export function playMedalSound(tier: number) {
    playGameSound(metals[tier - 1] ?? 'medal');
    if (!enabled || typeof window === 'undefined') return;
    const rank = Math.max(1, Math.min(7, tier));
    const root = [294, 330, 349, 392, 440, 494, 523][rank - 1];
    const arpeggio: Pulse[] = [
        [root, root * 1.01, .06, .22, .027, 'triangle'],
        [root * 1.25, root * 1.255, .17, .27, .027, 'triangle'],
        [root * 1.5, root * 1.505, .29, .38, .029],
        [root * 3, root * 2.97, .31, .31, .010],
    ];
    if (rank >= 5) arpeggio.push([root * 2, root * 2.01, .43, .42, .018]);
    playPulses(arpeggio);
    playTexture(0, .13 + rank * .025, .022, 440 + rank * 170, 1600 + rank * 260);
    if (rank >= 3) playTexture(.26, .32 + rank * .04, .013, 3500, 1050);
}
