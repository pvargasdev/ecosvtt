import { createContext, useCallback, useState } from 'react';

// Janelas e painéis podem ser arrastados pelo cabeçalho. O deslocamento fica guardado
// por janela durante a sessão, então ela reabre onde foi deixada; duplo clique no
// cabeçalho a devolve à posição padrão.

const offsets = new Map(); // id -> { x, y }
const MARGIN = 48; // parte mínima da janela que continua visível na tela

export const WindowDragContext = createContext(null);

export const useWindowDrag = (id) => {
    const [offset, setOffset] = useState(() => offsets.get(id) || { x: 0, y: 0 });

    const onMouseDown = useCallback((e) => {
        if (e.button !== 0 || e.target.closest('button, input, select, textarea, a, label')) return;
        e.preventDefault();
        const win = e.currentTarget.closest('[data-ecos-window]');
        const rect = win?.getBoundingClientRect();
        const start = { x: e.clientX, y: e.clientY };
        const base = offsets.get(id) || { x: 0, y: 0 };
        const move = (ev) => {
            let dx = ev.clientX - start.x, dy = ev.clientY - start.y;
            if (rect) {
                // Mantém o cabeçalho alcançável: não sai pelo topo nem some pelas laterais.
                dx = Math.max(MARGIN - rect.right, Math.min(window.innerWidth - MARGIN - rect.left, dx));
                dy = Math.max(-rect.top, Math.min(window.innerHeight - MARGIN - rect.top, dy));
            }
            const next = { x: base.x + dx, y: base.y + dy };
            offsets.set(id, next);
            setOffset(next);
        };
        const up = () => {
            window.removeEventListener('mousemove', move);
            window.removeEventListener('mouseup', up);
        };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
    }, [id]);

    const reset = useCallback(() => {
        offsets.delete(id);
        setOffset({ x: 0, y: 0 });
    }, [id]);

    return {
        style: offset.x || offset.y ? { translate: `${offset.x}px ${offset.y}px` } : undefined,
        handle: { onMouseDown, onDoubleClick: reset }
    };
};
