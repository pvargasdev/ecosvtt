// Grade da cena: opcional, alinhada à origem do mapa (com deslocamento ajustável).
export const DEFAULT_GRID = { enabled: false, size: 70, offsetX: 0, offsetY: 0, color: '#ffffff', opacity: 0.2, snap: true };

export const getGrid = (scene) => ({ ...DEFAULT_GRID, ...(scene?.grid || {}) });

// Encaixa um token (canto superior esquerdo + tamanho) na grade. Tokens que ocupam um
// número ímpar de células ficam centralizados numa célula; pares, num cruzamento.
export const snapTokenPosition = (x, y, tokenSize, grid) => {
    const cell = grid.size;
    if (!cell || cell < 4) return { x, y };
    const cells = Math.max(1, Math.round(tokenSize / cell));
    const half = cells % 2 === 1 ? cell / 2 : 0;
    const snapAxis = (pos, offset) => {
        const center = pos + tokenSize / 2;
        const snapped = Math.round((center - offset - half) / cell) * cell + offset + half;
        return snapped - tokenSize / 2;
    };
    return { x: snapAxis(x, grid.offsetX || 0), y: snapAxis(y, grid.offsetY || 0) };
};
