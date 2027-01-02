import { useId, type CSSProperties, type ReactNode } from 'react';
import { Crown, Flame, Gem, Shield, Sprout, Swords } from 'lucide-react';

// Each piece is drawn at twelve o'clock and then repeated around the portrait.
const motifs = {
    leaf: 'M53 15Q51 5 64 2Q67 14 53 15ZM53 15L62 5',
    wing: 'M49 16Q58 11 63 1L63 9L68 6L65 14L70 13L63 20Z',
    spear: 'M51 16L55 8L60 1L65 8L69 16L60 12Z',
    crystal: 'M54 12L58 2L64 5L66 12L60 17ZM58 2L60 14L64 5',
    fire: 'M49 16Q55 12 53 6L58 9L64 0Q61 8 67 8Q69 14 64 16L60 11L57 16Z',
    wave: 'M43 18Q47 2 63 5Q72 6 74 13Q65 6 60 12Q56 16 63 15Q54 21 43 18Z',
    rose: 'M60 16Q43 12 51 6Q56 4 60 10Q55 2 60 1Q65 2 60 10Q65 3 70 7Q75 12 60 16Z',
    bolt: 'M44 17L62 2L60 9L76 5L56 19L59 12Z',
    fang: 'M48 11L56 8L60 17L65 8L72 11L60 24Z',
    gear: 'M45 14L49 8H54L56 4H64L66 8H71L75 14L65 12L60 16L55 12Z',
    sun: 'M54 13L60 0L66 13L60 11ZM59 4L60 11',
    thorn: 'M43 16L52 2L54 11L63 4L62 12L75 9L65 17L57 13Z',
    crown: 'M43 16L40 4L52 10L60 0L68 10L80 4L77 16Q60 11 43 16Z',
    arc: 'M42 13Q60 3 78 13L68 14Q60 10 52 14ZM53 7L60 2L67 7L60 12Z',
    moon: 'M44 12Q60 19 72 2Q68 20 44 12Z',
    star: 'M60 0L63 8L71 10L63 13L60 21L57 13L49 10L57 8Z',
};
type Motif = keyof typeof motifs;
type Design = [string, string, string, Motif, number, Motif];
const designs: Record<string, Design> = {
    mint: ['#a9ffe0','#30dcb1','#155067','arc',4,'bolt'],
    nova: ['#efd7ff','#bc7dff','#5920b0','star',6,'moon'],
    ember: ['#ffe7a0','#ff7138','#a01442','fire',12,'crystal'],
    sun: ['#fffbbf','#ffbd35','#a34312','sun',16,'crown'],
    aurora: ['#dcfff8','#46eaff','#9e46ed','wave',6,'star'],
    reef: ['#ffddbd','#ff887f','#8c3873','wave',9,'rose'],
    petal: ['#fff0ec','#ffa7cd','#ae4775','rose',8,'leaf'],
    pulse: ['#bdfffa','#28cafa','#245ed6','gear',4,'bolt'],
    dune: ['#fff1c0','#df9857','#8a4040','wave',4,'sun'],
    tide: ['#92fffb','#37b8ff','#2c31ae','moon',8,'wave'],
    thorn: ['#e0ff9d','#8ec953','#22654c','thorn',9,'leaf'],
    prism: ['#ffffff','#80f4ff','#9259eb','crystal',10,'star'],
    storm: ['#e6edff','#8b9bff','#4640c0','bolt',7,'spear'],
    lotus: ['#ffedfc','#88caff','#5a51d7','rose',12,'crystal'],
    obsidian: ['#e6d8ff','#917fba','#3a254d','spear',8,'fang'],
    venom: ['#f4ff9b','#b4f429','#327d65','fang',5,'thorn'],
    phantom: ['#f4e3ff','#dd7bfb','#5e2ac1','fire',7,'moon'],
    dragon: ['#ffe99c','#ff5248','#79082b','thorn',7,'wing'],
    comet: ['#ffe6fb','#fe79d5','#3f54dc','bolt',5,'star'],
    glacier: ['#edffff','#8ad4ff','#2465da','crystal',16,'spear'],
    royal: ['#fff4bc','#f6c345','#662588','crown',6,'crystal'],
    eclipse: ['#fff2bb','#fb9e51','#5b33bd','moon',12,'sun'],
    phoenix: ['#fffcb3','#ff752d','#ba145b','wing',10,'fire'],
    cosmos: ['#a1fff2','#767fff','#db38df','star',12,'arc'],
    sprout: ['#f5ffd8','#bceb74','#218274','leaf',8,'rose'],
    sprint: ['#c1fff8','#45f8df','#137ecc','bolt',6,'wing'],
    bastion: ['#e3f4ff','#88bdff','#444aa6','gear',8,'spear'],
    laurel: ['#fff8b2','#ffac55','#ac452d','leaf',16,'crown'],
    seraph: ['#f8ebff','#dc9eff','#6747df','wing',8,'star'],
    eternity: ['#fffcc9','#ffd363','#be5238','sun',14,'wing'],
};
export function frameStyle(code?: string) {
    if (!code || !designs[code]) return {};
    const [light, mid, dark] = designs[code];
    return { '--shine': light, '--frame': mid, '--shade': dark } as CSSProperties;
}

function Ornament({ code, corners = false }: { code: string; corners?: boolean }) {
    const id = useId().replace(/[^a-z0-9]/gi, '');
    const [light, mid, dark, motif, count, crest] = designs[code] ?? designs.mint;
    const metal = 'url(#metal' + id + ')';
    const facet = 'url(#facet' + id + ')';
    const defs = <defs>
        <linearGradient id={'metal' + id} x1="0" y1="0" x2=".5" y2="1">
            {[mid, light, mid, dark, mid, light, dark].map((color, i) => <stop key={i} offset={i / 6} stopColor={color}/>)}
        </linearGradient>
        <linearGradient id={'facet' + id} x2="0" y2="1">
            <stop stopColor="white"/><stop offset=".22" stopColor={light}/><stop offset=".55" stopColor={mid}/><stop offset="1" stopColor={dark}/>
        </linearGradient>
    </defs>;
    if (corners) return <svg viewBox="0 0 120 120" preserveAspectRatio="none" className="qr-corners" aria-hidden="true">
        {defs}
        {[0,90,180,270].map(a => <g key={a} transform={'rotate(' + a + ' 60 60)'}>
            <path d="M0 40V0H40L16 3L7 7L3 16Z" fill={metal}/>
            <path d="M2 33V15L15 2H33" fill="none" stroke={light} strokeWidth=".45"/>
            <g transform="translate(6 6) rotate(-45) scale(.38) translate(-60 -9)" fill={facet} stroke={dark} strokeWidth=".9">
                <path d={motifs[motif]}/><path transform="translate(0 10)" d={motifs[crest]}/>
            </g>
            <path d="M43 0H77L66 1L60 3L54 1Z" fill={metal}/>
        </g>)}
    </svg>;
    return <svg viewBox="0 0 120 120" className="qr-ornament" data-design={code} aria-hidden="true">
        {defs}
        <circle cx="60" cy="60" r="45" fill="none" stroke="#101126" strokeWidth="11"/>
        <circle cx="60" cy="60" r="45" fill="none" stroke={metal} strokeWidth="9"/>
        <circle cx="60" cy="60" r="45" fill="none" stroke={dark} strokeWidth="4.5"/>
        <circle cx="60" cy="60" r="45" fill="none" stroke={light} strokeWidth="1.8" strokeDasharray={count > 8 ? '1 4' : '8 3'}/>
        {['aurora', 'phoenix', 'cosmos', 'seraph', 'eternity', 'sun'].includes(code) && <g className="qr-orbit">
            <circle cx="60" cy="60" r="50" fill="none" stroke={light} strokeWidth=".7" strokeDasharray="2 13" opacity=".7"/>
            <circle cx="60" cy="10" r="2.4" fill={light}/>
            <circle cx="60" cy="110" r="1.6" fill={mid}/>
        </g>}
        {Array.from({length:count}, (_,i) => <g key={i} transform={'rotate(' + i * 360 / count + ' 60 60)'}>
            <path d={motifs[motif]} fill={facet} stroke={dark} strokeWidth=".95" strokeLinejoin="round"/>
            <circle cx="60" cy="15" r="1.6" fill={light}/>
        </g>)}
        {[0,180].map(a => <g key={a} transform={'rotate(' + a + ' 60 60)'} strokeLinejoin="round">
            <path d={motifs[crest]} fill={metal} stroke={light} strokeWidth="1"/>
            <path d="M60 8L66 15L60 22L54 15Z" fill={dark} stroke={light} strokeWidth="1.4"/>
            <path d="M60 10L64 15L60 19L56 15Z" fill={facet}/>
        </g>)}
        <path className="qr-glint" d="M28 18L30 26L38 28L30 30L28 38L26 30L18 28L26 26Z" fill="white"/>
    </svg>;
}
export function FrameCorners({ code }: { code: string }) { return <Ornament code={code} corners/>; }

export function FramePortrait({ code, children }: { code?: string; children: ReactNode }) {
    return <span className="qr-portrait" style={frameStyle(code)} aria-hidden="true">
        <span className="qr-face">{children}</span>
        {code && <Ornament code={code}/>}
    </span>;
}
const sigils = [Sprout, Flame, Shield, Swords, Gem, Crown];
export function RankSeal({ index, code }: { index: number; code: string }) {
    const Icon = sigils[index] ?? Shield;
    return <span className="qr-seal" aria-hidden="true" style={frameStyle(code)}><Ornament code={code}/><Icon className="qr-sigil" strokeWidth={2.3}/></span>;
}
