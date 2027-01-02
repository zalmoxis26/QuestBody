import { useEffect, useRef } from 'react';
import { gearFor } from './gear';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { AvatarAppearance, AvatarCatalog } from './types';

type SceneProps = {
    catalog: AvatarCatalog;
    selection: AvatarAppearance;
    celebration: number;
    reset: number;
    onReady: () => void;
    onFailure: () => void;
};

function material(color: string | number, roughness = .65, metalness = 0) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
    const object = new THREE.Mesh(geometry, mat);
    object.position.set(x, y, z);
    parent.add(object);
    return object;
}

function sphere(parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
    const object = mesh(parent, new THREE.SphereGeometry(1, 22, 14), mat, x, y, z);
    object.scale.set(sx, sy, sz);
    return object;
}

function box(parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, radius = .025) {
    return mesh(parent, new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 3, h / 3, d / 3)), mat, x, y, z);
}

function capsule(parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, radius: number, length: number, scaleX = 1, scaleZ = 1) {
    const object = mesh(parent, new THREE.CapsuleGeometry(radius, length, 5, 14), mat, x, y, z);
    object.scale.set(scaleX, 1, scaleZ);
    return object;
}

function makeAthlete() {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const skin = material('#b67a51', .72);
    const shirt = material('#b9ec65', .82);
    const cloth = material('#222939');
    const seam = material('#3d4b63');
    const hair = material('#211b1d');
    const eye = material('#17131d', .4);
    const white = material('#e4dcd7');
    const sole = material('#a9b3c3');
    const wrap = material('#ad83ff', .75);
    const wrapDark = material('#6945b5');
    const wraps: THREE.Group[] = [];
    const jewel = material('#ffffff', .26, .35);

    // Sculpted lathe torso, broad shoulders and tapered athletic waist.
    const torso = mesh(body, new THREE.LatheGeometry([
        new THREE.Vector2(.19, 0), new THREE.Vector2(.23, .045),
        new THREE.Vector2(.225, .14), new THREE.Vector2(.29, .32),
        new THREE.Vector2(.33, .43), new THREE.Vector2(.31, .49),
        new THREE.Vector2(.19, .54), new THREE.Vector2(.105, .55),
    ], 32), shirt, 0, 1.03, 0);
    torso.scale.z = .65;
    sphere(body, cloth, 0, .99, 0, .244, .16, .151);
    capsule(body, skin, 0, 1.61, 0, .105, .13, .9, .92);
    // Collar and subtly raised chest detail.
    const collar = mesh(body, new THREE.TorusGeometry(.103, .018, 8, 24), shirt, 0, 1.58, 0);
    collar.rotation.x = Math.PI / 2;
    collar.scale.y = .85;
    const logo = mesh(body, new THREE.TorusGeometry(.036, .009, 8, 18), seam, -.13, 1.43, .188);
    logo.rotation.y = -.18;
    box(body, seam, -.113, 1.407, .202, .037, .013, .012, .004).rotation.z = -.65;
    box(body, seam, 0, 1.055, .147, .30, .03, .018);

    // Head: separate facial features, short sculpted hair and ears.
    const head = new THREE.Group();
    head.position.set(0, 1.77, 0);
    body.add(head);
    sphere(head, skin, 0, .02, 0, .161, .213, .149);
    sphere(head, skin, 0, -.086, .025, .139, .108, .126);
    for (const side of [-1, 1]) {
        sphere(head, skin, side * .156, -.005, -.01, .028, .057, .035);
        sphere(head, white, side * .061, .024, .126, .032, .019, .014);
        sphere(head, eye, side * .061, .025, .139, .014, .016, .008);
        box(head, hair, side * .061, .064, .13, .057, .012, .012, .004).rotation.z = side * -.10;
    }
    sphere(head, skin, 0, -.026, .142, .032, .044, .036);
    box(head, material('#72463d'), 0, -.092, .139, .071, .009, .012, .004);
    sphere(head, hair, 0, .115, -.02, .167, .122, .153);
    for (let i = 0; i < 5; i++) {
        const tuft = sphere(head, hair, -.11 + i * .05, .168 + (i % 2) * .012, .053, .049, .066, .08);
        tuft.rotation.z = -.30;
    }
    for (const side of [-1, 1]) {
        sphere(head, hair, side * .135, .055, -.025, .034, .096, .109);
    }

    const arms: { shoulder: THREE.Group; forearm: THREE.Group; side: number }[] = [];
    for (const side of [-1, 1]) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * .287, 1.47, 0);
        body.add(shoulder);
        sphere(shoulder, shirt, side * .028, -.023, 0, .128, .129, .118);
        capsule(shoulder, shirt, side * .022, -.105, 0, .108, .10);
        capsule(shoulder, skin, side * .024, -.215, .006, .086, .16, 1.02, .93);
        const forearm = new THREE.Group();
        forearm.position.set(side * .023, -.34, .004);
        shoulder.add(forearm);
        capsule(forearm, skin, 0, -.11, 0, .068, .15, 1.0, .9);
        sphere(forearm, skin, 0, -.246, .013, .074, .089, .055);
        sphere(forearm, skin, -side * .058, -.23, .028, .025, .056, .03);
        // Wrist-mounted accessories rotate with the forearm.
        const band = new THREE.Group();
        band.position.y = -.18;
        forearm.add(band);
        mesh(band, new THREE.CylinderGeometry(.076, .075, .066, 20), wrap);
        for (const y of [-.025, .002, .026]) {
            mesh(band, new THREE.CylinderGeometry(.077, .077, .011, 20), wrapDark, 0, y, 0);
        }
        // Keep one set of mounted shapes per arm, switching visibility on equip.
        for (const child of band.children) child.name = 'wrap';
        const watch = new THREE.Group();
        watch.name = 'watch';
        mesh(watch, new THREE.CylinderGeometry(.078, .078, .056, 18), wrapDark);
        box(watch, wrap, 0, 0, .071, .107, .104, .037, .014);
        box(watch, eye, 0, 0, .092, .081, .079, .012, .009);
        box(watch, jewel, 0, .009, .1, .055, .013, .005);
        box(watch, jewel, -.013, -.013, .1, .029, .009, .005);
        const beads = new THREE.Group();
        beads.name = 'beads';
        for (let i = 0; i < 12; i++) {
            const angle = i * Math.PI / 6;
            sphere(beads, i % 2 ? wrapDark : jewel, .078 * Math.sin(angle), 0, .078 * Math.cos(angle), .022, .024, .022);
        }
        const guard = new THREE.Group();
        guard.name = 'guard';
        mesh(guard, new THREE.CylinderGeometry(.095, .078, .155, 8), wrapDark, 0, .048, 0);
        for (const y of [-.024, .114]) mesh(guard, new THREE.CylinderGeometry(.097, .095, .018, 8), wrap, 0, y, 0);
        box(guard, jewel, 0, .046, .089, .064, .064, .02).rotation.z = Math.PI / 4;
        const glove = new THREE.Group();
        glove.name = 'glove';
        sphere(glove, wrapDark, 0, -.064, .014, .083, .095, .068);
        sphere(glove, wrap, -side * .059, -.05, .032, .034, .062, .037);
        box(glove, wrap, 0, -.077, .068, .12, .068, .032);
        mesh(glove, new THREE.CylinderGeometry(.082, .081, .045, 16), jewel, 0, .008, 0);
        band.add(watch, beads, guard, glove);
        wraps.push(band);
        arms.push({ shoulder, forearm, side });
    }
    for (const side of [-1, 1]) {
        const x = side * .143;
        capsule(body, cloth, x, .77, 0, .123, .33, 1, .89);
        capsule(body, cloth, x, .39, -.013, .095, .32, 1, .9);
        box(body, seam, x + side * .1, .76, .006, .026, .28, .026, .008);
        box(body, cloth, x, .105, .045, .207, .17, .35, .047);
        box(body, sole, x, .033, .055, .217, .066, .36, .024);
        for (let i = 0; i < 3; i++) {
            box(body, seam, x, .187 - i * .017, .087 + i * .038, .105, .015, .015, .005);
        }
    }
    return { root, body, head, arms, wraps, wrap, wrapDark, jewel, skin, shirt };
}

function makeGym(scene: THREE.Scene) {
    const floor = material('#1b202e', .94);
    const stage = material('#262333', .86);
    const metal = material('#495368', .46, .45);
    const darkMetal = material('#222838', .7, .18);
    const rubber = material('#191b26', .95);
    const purple = new THREE.MeshStandardMaterial({ color: '#9773ec', emissive: '#6b39ba', emissiveIntensity: .65, roughness: .5 });
    mesh(scene, new THREE.PlaneGeometry(18, 18), floor, 0, -.13, 0).rotation.x = -Math.PI / 2;
    mesh(scene, new THREE.CylinderGeometry(1.02, 1.09, .12, 64), stage, 0, -.065, 0);
    const ring = mesh(scene, new THREE.TorusGeometry(.97, .013, 8, 64), purple, 0, .002, 0);
    ring.rotation.x = -Math.PI / 2;
    const shadowMaterial = new THREE.MeshBasicMaterial({ color: '#05060b', transparent: true, opacity: .23, depthWrite: false });
    const shadow = mesh(scene, new THREE.CircleGeometry(.45, 32), shadowMaterial, 0, .004, 0);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.y = .63;
    // Industrial gym wall and softly glowing light strips.
    box(scene, darkMetal, 0, 1.65, -3.2, 9, 3.6, .16);
    for (const x of [-3, -1.5, 1.5, 3]) {
        box(scene, metal, x, 1.6, -3.07, .035, 3.30, .04);
    }
    box(scene, purple, 0, 2.85, -3.04, 5.6, .035, .04);
    for (const side of [-1, 1]) {
        const x = side * 2.05;
        const rack = new THREE.Group();
        rack.position.set(x, 0, -1.9);
        scene.add(rack);
        for (const offset of [-.55, .55]) {
            box(rack, metal, offset, .60, 0, .07, 1.23, .075);
            box(rack, darkMetal, offset, .07, 0, .11, .10, .52);
        }
        for (const y of [.35, .78]) {
            box(rack, metal, 0, y, 0, 1.25, .067, .31);
            for (const offset of [-.38, 0, .38]) {
                mesh(rack, new THREE.CylinderGeometry(.034, .034, .24, 12), metal, offset, y + .12, 0).rotation.z = Math.PI / 2;
                for (const dx of [-.105, .105]) {
                    mesh(rack, new THREE.CylinderGeometry(.095, .095, .071, 12), rubber, offset + dx, y + .12, 0).rotation.z = Math.PI / 2;
                }
            }
        }
    }
}

export default function AvatarScene({ catalog, selection, celebration, reset, onReady, onFailure }: SceneProps) {
    const host = useRef<HTMLDivElement>(null);
    const current = useRef({ catalog, selection, celebration, reset });

    useEffect(() => {
        current.current = { catalog, selection, celebration, reset };
    }, [catalog, selection, celebration, reset]);

    useEffect(() => {
        const container = host.current;
        if (!container) return;
        let renderer: THREE.WebGLRenderer | undefined;
        const scene = new THREE.Scene();
        let frame = 0;
        let resize: ResizeObserver | undefined;
        let intersection: IntersectionObserver | undefined;
        let cleanupEvents = () => {};
        let disposed = false;
        let visible = true;
        let lastRender = 0;
        const media = window.matchMedia('(prefers-reduced-motion: reduce)');

        function dispose() {
            disposed = true;
            cancelAnimationFrame(frame);
            resize?.disconnect();
            intersection?.disconnect();
            cleanupEvents();
            const geometries = new Set<THREE.BufferGeometry>();
            const materials = new Set<THREE.Material>();
            scene.traverse((child) => {
                if (child instanceof THREE.Mesh) {
                    geometries.add(child.geometry);
                    for (const entry of Array.isArray(child.material) ? child.material : [child.material]) materials.add(entry);
                }
            });
            geometries.forEach((geometry) => geometry.dispose());
            materials.forEach((entry) => entry.dispose());
            if (renderer) {
                renderer.dispose();
                renderer.domElement.remove();
            }
        }

        try {
            const webgl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
            renderer = webgl;
            webgl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
            webgl.outputColorSpace = THREE.SRGBColorSpace;
            webgl.toneMapping = THREE.ACESFilmicToneMapping;
            webgl.toneMappingExposure = 1.18;
            container.appendChild(webgl.domElement);
            scene.background = new THREE.Color('#141420');
            scene.fog = new THREE.Fog('#141420', 5.8, 12);
            scene.add(new THREE.HemisphereLight('#e2e9ff', '#514963', 2.4));
            const key = new THREE.DirectionalLight('#fff0dd', 3.0);
            key.position.set(3, 4, 4);
            scene.add(key);
            const rim = new THREE.DirectionalLight('#a489ff', 2.6);
            rim.position.set(-3, 3, -2);
            scene.add(rim);
            const fill = new THREE.DirectionalLight('#91b4ff', 1.1);
            fill.position.set(-4, 1, 3);
            scene.add(fill);
            makeGym(scene);
            const athlete = makeAthlete();
            scene.add(athlete.root);
            const camera = new THREE.PerspectiveCamera(34, 1, .1, 20);
            camera.position.set(0, 1.47, 4.55);
            camera.lookAt(0, 1.04, 0);

            let yaw = -.18;
            let targetYaw = yaw;
            let dragging: number | null = null;
            let startX = 0;
            let startYaw = 0;
            let lastReset = current.current.reset;
            let lastAppearance = '';
            const updateSize = () => {
                const width = container.clientWidth || 320;
                const height = container.clientHeight || 320;
                camera.aspect = width / height;
                // Maintain full-body framing on narrow phones.
                camera.fov = camera.aspect < .8 ? 40 : 34;
                camera.updateProjectionMatrix();
                webgl.setSize(width, height);
            };
            updateSize();
            if (typeof ResizeObserver !== 'undefined') {
                resize = new ResizeObserver(updateSize);
                resize.observe(container);
            }
            const canvas = webgl.domElement;
            const down = (event: PointerEvent) => {
                if (dragging !== null) return;
                dragging = event.pointerId;
                startX = event.clientX;
                startYaw = targetYaw;
                canvas.setPointerCapture(event.pointerId);
            };
            const move = (event: PointerEvent) => {
                if (dragging !== event.pointerId) return;
                targetYaw = startYaw + (event.clientX - startX) * .012;
            };
            const up = (event: PointerEvent) => {
                if (dragging === event.pointerId) dragging = null;
            };
            const keyboard = (event: KeyboardEvent) => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                event.preventDefault();
                targetYaw += event.key === 'ArrowLeft' ? -.3 : .3;
            };
            const contextLost = (event: Event) => {
                event.preventDefault();
                if (!disposed) { dispose(); onFailure(); }
            };
            canvas.tabIndex = 0;
            canvas.setAttribute('aria-label', 'Avatar 3D. Usa las flechas izquierda y derecha o desliza para girar.');
            canvas.addEventListener('pointerdown', down);
            canvas.addEventListener('pointermove', move);
            canvas.addEventListener('pointerup', up);
            canvas.addEventListener('pointercancel', up);
            canvas.addEventListener('lostpointercapture', up);
            canvas.addEventListener('keydown', keyboard);
            canvas.addEventListener('webglcontextlost', contextLost);
            window.addEventListener('resize', updateSize);
            cleanupEvents = () => {
                canvas.removeEventListener('pointerdown', down);
                canvas.removeEventListener('pointermove', move);
                canvas.removeEventListener('pointerup', up);
                canvas.removeEventListener('pointercancel', up);
                canvas.removeEventListener('lostpointercapture', up);
                canvas.removeEventListener('keydown', keyboard);
                canvas.removeEventListener('webglcontextlost', contextLost);
                window.removeEventListener('resize', updateSize);
            };
            if (typeof IntersectionObserver !== 'undefined') {
                intersection = new IntersectionObserver(([entry]) => { visible = !!entry?.isIntersecting; });
                intersection.observe(container);
            }

            function draw(now: number) {
                const state = current.current;
                const fingerprint = [state.selection.skin_key, state.selection.shirt_key, state.selection.wrist_item_code].join('|');
                if (lastAppearance !== fingerprint) {
                    athlete.skin.color.set(state.catalog.skins.find((value) => value.key === state.selection.skin_key)?.color ?? '#b67a51');
                    athlete.shirt.color.set(state.catalog.shirts.find((value) => value.key === state.selection.shirt_key)?.color ?? '#b9ec65');
                    const gear = gearFor(state.selection.wrist_item_code);
                    if (gear) {
                        athlete.wrap.color.set(gear.light);
                        athlete.wrapDark.color.set(gear.dark);
                        athlete.jewel.color.set(gear.light);
                        athlete.jewel.emissive.set(gear.light).multiplyScalar(.28);
                    }
                    athlete.wraps.forEach(band => {
                        band.visible = !!gear;
                        band.children.forEach(part => { part.visible = part.name === gear?.kind; });
                    });
                    lastAppearance = fingerprint;
                }
                if (state.reset !== lastReset) {
                    lastReset = state.reset;
                    targetYaw = -.18;
                    yaw = targetYaw;
                }
                const reduced = media.matches;
                yaw = reduced ? targetYaw : THREE.MathUtils.lerp(yaw, targetYaw, .22);
                athlete.root.rotation.y = yaw;
                const t = now / 1000;
                const elapsed = (Date.now() - state.celebration) / 1000;
                const victory = state.celebration > 0 && elapsed >= 0 && elapsed < 2.8 && !reduced
                    ? Math.min(1, elapsed * 5, (2.8 - elapsed) * 3) : 0;
                athlete.body.position.y = reduced ? 0 : Math.sin(t * 2) * .009 + Math.abs(Math.sin(elapsed * 5)) * .085 * victory;
                athlete.head.rotation.y = reduced ? 0 : Math.sin(t * .9) * .022;
                for (const { shoulder, forearm, side } of athlete.arms) {
                    shoulder.rotation.z = side * (.13 + victory * 2.13);
                    shoulder.rotation.x = reduced ? 0 : Math.sin(t * 1.8 + side) * .025;
                    forearm.rotation.x = -.10 - victory * .8;
                }
                webgl.render(scene, camera);
            }
            // Initial draw before replacing the accessible portrait.
            draw(performance.now());
            onReady();
            function loop(now: number) {
                if (disposed) return;
                frame = requestAnimationFrame(loop);
                if (!visible || document.visibilityState !== 'visible' || now - lastRender < 1000 / (media.matches ? 12 : 30)) return;
                lastRender = now;
                try { draw(now); } catch { dispose(); onFailure(); }
            }
            frame = requestAnimationFrame(loop);
        } catch {
            dispose();
            onFailure();
        }
        return () => { if (!disposed) dispose(); };
    }, [onReady, onFailure]);

    return <div className="qb-scene-host" ref={host}/>;
}
