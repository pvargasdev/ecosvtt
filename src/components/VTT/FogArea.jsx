import React from 'react';
import { MODE_ACCENTS } from './Toolbar/theme';

// Uma área de névoa: retângulo ou forma livre (pontos relativos ao canto da área).
// Quem conduz o jogo vê a névoa translúcida; áreas reveladas aparecem só como contorno
// tracejado (na tela dos jogadores, só enquanto o modo névoa está aberto ali). Os
// jogadores veem a névoa opaca e nunca recebem as áreas reveladas.
const ACCENT = MODE_ACCENTS.fog;

const FogArea = ({ fog, seesAsGM, showRevealed, selected, interactive, movable, onMouseDown }) => {
    const revealed = !!fog.revealed;
    if (revealed && !seesAsGM && !showRevealed) return null;

    const fill = revealed ? 'transparent' : seesAsGM ? 'rgba(0, 0, 0, 0.5)' : 'rgba(0, 0, 0, 1)';
    const outline = selected ? ACCENT : revealed ? `${ACCENT}99` : 'transparent';
    const cursor = interactive ? (movable ? 'move' : 'pointer') : 'default';
    const box = { left: fog.x, top: fog.y, width: fog.width, height: fog.height, zIndex: 15 };

    if (fog.points?.length >= 3) {
        const pts = fog.points.map(([x, y]) => `${x},${y}`).join(' ');
        return (
            <div className="fog-area absolute pointer-events-none" style={box}>
                <svg width={fog.width} height={fog.height} className="overflow-visible">
                    <polygon
                        points={pts}
                        fill={fill}
                        stroke={outline}
                        strokeWidth={2}
                        strokeDasharray={revealed && !selected ? '8 6' : undefined}
                        vectorEffect="non-scaling-stroke"
                        strokeLinejoin="round"
                        style={{ pointerEvents: interactive ? 'all' : 'none', cursor }}
                        onMouseDown={onMouseDown}
                    />
                </svg>
            </div>
        );
    }

    return (
        <div
            className="fog-area absolute"
            style={{
                ...box,
                backgroundColor: fill,
                outline: outline === 'transparent' ? 'none' : `2px ${revealed && !selected ? 'dashed' : 'solid'} ${outline}`,
                pointerEvents: interactive ? 'auto' : 'none',
                cursor
            }}
            onMouseDown={onMouseDown}
        />
    );
};

export default FogArea;
