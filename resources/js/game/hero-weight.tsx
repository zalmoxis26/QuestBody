import { useEffect, useRef } from 'react';

// Project concentric sleeves along the bar axis. Repaint the rigid object only
// on a resize; the floating motion is composited independently of the canvas.
function draw(ctx: CanvasRenderingContext2D) {
    ctx.translate(300, 226);
    ctx.rotate(-.46);
    const metal = ['#445064','#eff4ff','#a1aabd','#535f76','#e9effc','#747e90','#25293c'];
    const iron = ['#888aa9','#3e425d','#20263a','#13182a','#292942','#111526','#070918'];
    const edge = ['#c7cde2','#686f90','#373e54','#191d32','#62658b','#232841','#111124'];
    const lime = ['#f0ffbf','#d7ff69','#9ddd37','#4f8412','#a2e83e','#6da331','#355c12'];
    const gradient = (colors: string[], radius: number) => {
        const fill = ctx.createLinearGradient(0,-radius,0,radius);
        colors.forEach((c,i) => fill.addColorStop(i/(colors.length-1),c));
        return fill;
    };
    function cylinder(x: number, length: number, r: number, colors: string[], face: string, round = false) {
        const n = round ? 80 : 10;
        const points = Array.from({length:n}, (_,i) => {
            const a = i * Math.PI * 2 / n;
            return [Math.cos(a) * r * .52, Math.sin(a) * r];
        });
        const surface = gradient(colors,r);
        ctx.lineJoin = 'round';
        for (let i=0;i<n;i++) {
            const [u,v] = points[i], [s,t] = points[(i+1)%n];
            if (s + u > 0) continue;
            ctx.beginPath(); ctx.moveTo(x+u,v); ctx.lineTo(x+s,t);
            ctx.lineTo(x+length+s,t); ctx.lineTo(x+length+u,v); ctx.closePath();
            ctx.fillStyle = surface; ctx.fill();
            ctx.strokeStyle = round ? surface : '#05091b55'; ctx.lineWidth=round ? 1.2 : .85; ctx.stroke();
        }
        ctx.beginPath();
        points.forEach(([u,v],i) => i ? ctx.lineTo(x+length+u,v) : ctx.moveTo(x+length+u,v));
        ctx.closePath();
        ctx.fillStyle = gradient([face, '#151a2b', '#090c17'], r);
        ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = surface; ctx.stroke();
    }
    function plate(x:number, r:number, width:number, stripe:boolean) {
        cylinder(x, 5, r-3, edge,'#464b68');
        cylinder(x+5, width-10, r,iron,'#40475d');
        if(stripe) cylinder(x+width*.37, 8, r+1,lime,'#a5e644');
        cylinder(x+width-5, 5,r-2,edge,'#565c77');
        cylinder(x+width, 2,r-11,iron,'#32384a');
    }
    plate(-195, 100, 40,true); plate(-153, 111, 42,false); plate(-108, 93, 27,true);
    cylinder(-79, 24,47,metal,'#9aafd1',true);
    cylinder(-55, 164,24,metal,'#727d91',true);
    ctx.save();
    ctx.beginPath();ctx.rect(-37,-23,116,46);ctx.clip();
    for(let i=-90;i<130;i+=5) {
        ctx.beginPath();ctx.moveTo(i,-23);ctx.lineTo(i+38,23);ctx.moveTo(i,23);ctx.lineTo(i+38,-23);
        ctx.strokeStyle='#11163770';ctx.lineWidth=1.3;ctx.stroke();
    }
    ctx.restore();
    cylinder(78, 16,37,metal,'#868ca4',true);
    plate(91, 98, 30,false); plate(124, 118, 43,true); plate(169, 114, 40,false);
    cylinder(211, 2,93,lime,'#373e55');
    cylinder(213, 3,87,iron,'#414967');
    cylinder(217, 4,66,edge,'#202739',true);
    ctx.save();
    ctx.translate(222,0);ctx.scale(.56,1);ctx.rotate(.25);
    ctx.beginPath();
    [[6,-44],[-33,6],[-6,6],[-15,45],[34,-6],[6,-6],[19,-44]].forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();ctx.fillStyle='#d4ff75';ctx.shadowColor='#b0ff24';ctx.shadowBlur=18;ctx.fill();
    ctx.restore();
}

export default function HeroWeight() {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const canvas = ref.current;
        const context = canvas?.getContext('2d');
        if (!canvas || !context) return;
        function paint() {
            if (!canvas || !context) return;
            const scale = Math.min(3, (canvas.clientWidth || 600) * (window.devicePixelRatio || 1) / 600);
            canvas.width = Math.round(600 * scale);
            canvas.height = Math.round(460 * scale);
            context.setTransform(scale,0,0,scale,0,0);
            draw(context);
        }
        paint();
        const observer = new ResizeObserver(paint);
        observer.observe(canvas);
        return () => observer.disconnect();
    }, []);
    return <div className="ql-art" aria-hidden="true">
        <div className="ql-halo"/><div className="ql-orbit"/><div className="ql-orbit ql-outer"/>
        <div className="ql-platform"><i/><i/></div>
        <canvas ref={ref} width={600} height={460}/>
        {Array.from({length: 18}, (_, i) => <i key={i} className="ql-dust" style={{
            top: 14 + i * 31 % 73 + '%', left: 6 + i * 43 % 89 + '%', animationDelay: -i * .47 + 's',
        }}/>)}
    </div>;
}
