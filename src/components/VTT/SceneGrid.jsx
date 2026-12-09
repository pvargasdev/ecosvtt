import React, { memo, useId } from 'react';

// Grade da cena desenhada sobre o mapa (abaixo do desenho e dos tokens). A linha
// mantém ~1px na tela em qualquer zoom.
const SceneGrid = ({ grid, rect, viewScale }) => {
    const id = useId().replace(/:/g, '');
    const size = grid.size;
    const stroke = 1 / Math.max(0.05, viewScale || 1);
    // O padrão começa na origem do mundo, não no canto do retângulo desenhado.
    const px = ((grid.offsetX - rect.x) % size + size) % size;
    const py = ((grid.offsetY - rect.y) % size + size) % size;
    return (
        <svg
            className="absolute pointer-events-none"
            style={{ left: rect.x, top: rect.y, zIndex: 4 }}
            width={rect.w}
            height={rect.h}
        >
            <defs>
                <pattern id={`grid-${id}`} width={size} height={size} x={px} y={py} patternUnits="userSpaceOnUse">
                    <path d={`M ${size} 0 L 0 0 0 ${size}`} fill="none" stroke={grid.color} strokeWidth={stroke} />
                </pattern>
            </defs>
            <rect width={rect.w} height={rect.h} fill={`url(#grid-${id})`} opacity={grid.opacity} />
        </svg>
    );
};

export default memo(SceneGrid);
