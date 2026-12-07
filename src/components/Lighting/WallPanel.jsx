import React from 'react';
import { Spline, Minus, Scissors, Trash2, Copy, CircleDot, DoorClosed, DoorOpen, BrickWall } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { vertexMap, splitSegment, setSegmentCurve, removeSegment, removeVertex, setSegmentDoor, toggleDoor } from '../../lighting/geometry';
import { WindowHeader } from '../ui/controls';
import { WINDOW_CLASS, PANEL_TOP } from '../ui/styles';
import { useWindowDrag, WindowDragContext } from '../ui/windowDrag';

const ActionButton = ({ icon, label, shortcut, onClick, danger }) => {
    const Icon = icon;
    return (
    <button
        onClick={onClick}
        className={`flex h-8 w-full items-center gap-2 rounded-md px-2 text-xs transition-colors ${danger ? 'text-red-400 hover:bg-red-500/10' : 'text-text-secondary hover:bg-white/5 hover:text-text-main'}`}
    >
        <Icon size={16} className="shrink-0" />
        <span className="flex-1 text-left">{label}</span>
        {shortcut && <kbd className="rounded border border-white/15 bg-white/5 px-1 font-mono text-[11px] text-text-muted">{shortcut}</kbd>}
    </button>
    );
};

// Ações da parede ou do ponto selecionado, para que curvar, endireitar, dividir e
// excluir não dependam de atalhos escondidos.
const WallPanel = ({ lighting, selection, setLighting, onSelect, onCopy, onClose }) => {
    const t = useTranslation();
    const drag = useWindowDrag('wallPanel');
    const walls = lighting.walls;
    const isSegment = selection.kind === 'segment';
    const seg = isSegment ? walls.segments.find(s => s.id === selection.id) : null;
    const vertex = !isSegment ? walls.vertices.find(v => v.id === selection.id) : null;
    if (!seg && !vertex) return null;

    const verts = vertexMap(walls);

    const straighten = () => setLighting(l => ({ ...l, walls: setSegmentCurve(l.walls, seg.id, null) }));
    const curve = () => {
        // Curva suave para um dos lados; depois é só arrastar a parede para ajustar.
        const a = verts.get(seg.a), b = verts.get(seg.b);
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const nx = -(b.y - a.y) / (len || 1), ny = (b.x - a.x) / (len || 1);
        const mid = { x: (a.x + b.x) / 2 + nx * len * 0.2, y: (a.y + b.y) / 2 + ny * len * 0.2 };
        setLighting(l => ({ ...l, walls: setSegmentCurve(l.walls, seg.id, mid) }));
    };
    const split = () => {
        const res = splitSegment(walls, seg.id, 0.5);
        setLighting(l => ({ ...l, walls: res.walls }));
        if (res.vertex) onSelect({ kind: 'vertex', id: res.vertex.id });
    };
    const setDoor = (isDoor) => setLighting(l => ({ ...l, walls: setSegmentDoor(l.walls, seg.id, isDoor) }));
    const toggleOpen = () => setLighting(l => ({ ...l, walls: toggleDoor(l.walls, seg.id) }));
    const remove = () => {
        setLighting(l => ({ ...l, walls: isSegment ? removeSegment(l.walls, seg.id) : removeVertex(l.walls, vertex.id) }));
        onSelect(null);
    };

    const linkedCount = vertex ? walls.segments.filter(s => s.a === vertex.id || s.b === vertex.id).length : 0;

    return (
        <div
            data-ecos-window="true"
            data-ecos-ui="true"
            className={`absolute ${PANEL_TOP} right-4 z-50 w-72 ${WINDOW_CLASS}`}
            style={drag.style}
            onMouseDown={e => e.stopPropagation()}
            onWheel={e => e.stopPropagation()}
        >
            <WindowDragContext.Provider value={drag.handle}>
            <WindowHeader
                icon={isSegment ? (seg.door ? DoorClosed : Spline) : CircleDot}
                title={isSegment ? (seg.door ? t('lighting.door.title') : t('lighting.wall.title')) : t('lighting.wall.pointTitle')}
                meta={isSegment
                    ? (seg.door ? (seg.open ? t('lighting.door.isOpen') : t('lighting.door.isClosed')) : (seg.c ? t('lighting.wall.curved') : t('lighting.wall.straight')))
                    : t('lighting.wall.links', { count: linkedCount })}
                onClose={onClose}
                closeLabel={t('common.close')}
            />
            <div className="space-y-1 p-2">
                {isSegment && (
                    <>
                        {seg.door ? (
                            <>
                                <ActionButton icon={seg.open ? DoorClosed : DoorOpen} label={seg.open ? t('lighting.door.close') : t('lighting.door.open')} onClick={toggleOpen} />
                                <ActionButton icon={BrickWall} label={t('lighting.door.makeWall')} onClick={() => setDoor(false)} />
                            </>
                        ) : (
                            <ActionButton icon={DoorClosed} label={t('lighting.door.make')} onClick={() => setDoor(true)} />
                        )}
                        <div className="mx-2 my-1 h-px bg-white/5" />
                        {seg.c
                            ? <ActionButton icon={Minus} label={t('lighting.wall.straighten')} onClick={straighten} />
                            : <ActionButton icon={Spline} label={t('lighting.wall.curve')} onClick={curve} />}
                        <ActionButton icon={Scissors} label={t('lighting.wall.split')} onClick={split} />
                        <ActionButton icon={Copy} label={t('lighting.wall.duplicate')} shortcut="Ctrl+D" onClick={onCopy} />
                    </>
                )}
                <ActionButton icon={Trash2} label={isSegment ? t('lighting.wall.delete') : t('lighting.wall.deletePoint')} shortcut="Del" onClick={remove} danger />
                <p className="px-2 pb-1 pt-2 text-xs leading-relaxed text-text-muted">
                    {isSegment ? (seg.door ? t('lighting.door.tip') : t('lighting.wall.tip')) : t('lighting.wall.pointTip')}
                </p>
            </div>
            </WindowDragContext.Provider>
        </div>
    );
};

export default WallPanel;
