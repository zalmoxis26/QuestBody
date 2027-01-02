import { Component, lazy, Suspense, useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { FrameCorners } from './frame-art';
import { Box, Image, RotateCcw } from 'lucide-react';
import type { AvatarAppearance, AvatarCatalog } from './types';

const AvatarScene = lazy(() => import('./avatar-scene'));

class SceneBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch() {
        this.props.onFailure();
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}

type Props = {
    catalog: AvatarCatalog;
    selection: AvatarAppearance;
    fallback: ReactNode;
    celebration?: number;
    frame?: string;
};

export default function AvatarViewer({ catalog, selection, fallback, frame, celebration = 0 }: Props) {
    const [enabled, setEnabled] = useState(true);
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);
    const [revision, setRevision] = useState(0);
    const [reset, setReset] = useState(0);
    const onReady = useCallback(() => setReady(true), []);
    const onFailure = useCallback(() => { setFailed(true); setReady(false); }, []);

    function toggle() {
        if (enabled && !failed) {
            setEnabled(false);
            setReady(false);
        } else {
            setEnabled(true);
            setFailed(false);
            setReady(false);
            setRevision((value) => value + 1);
        }
    }

    return (
        <div className="qb-avatar-viewer">
            <div className="qb-viewer-frame">
                {(!ready || !enabled || failed) && <div className="qb-viewer-fallback">{fallback}</div>}
                {enabled && !failed && (
                    <div className={'qb-viewer-render' + (ready ? ' qb-viewer-ready' : '')}>
                        <SceneBoundary key={revision} onFailure={onFailure}>
                            <Suspense fallback={null}>
                                <AvatarScene catalog={catalog} selection={selection} celebration={celebration}
                                    reset={reset} onReady={onReady} onFailure={onFailure}/>
                            </Suspense>
                        </SceneBoundary>
                    </div>
                )}
                {frame && <FrameCorners code={frame}/>}
                {ready && enabled && !failed && <span className="qb-viewer-hint">Desliza para girar</span>}
            </div>
            <div className="qb-viewer-controls">
                <button type="button" onClick={toggle}><span>{enabled && !failed ? <Image size={16}/> : <Box size={16}/>}</span>{enabled && !failed ? 'Vista 2D' : 'Vista 3D'}</button>
                {ready && enabled && !failed && <button type="button" onClick={() => setReset((value) => value + 1)}><RotateCcw size={16}/> Centrar</button>}
                {enabled && !ready && !failed && <span role="status">Cargando 3D…</span>}
                {failed && <span role="status">Vista 3D no disponible. Sigue entrenando en 2D.</span>}
            </div>
        </div>
    );
}
