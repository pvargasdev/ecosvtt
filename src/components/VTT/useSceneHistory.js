import { useCallback, useEffect, useRef } from 'react';

// Desfazer/refazer das edições da cena (tokens, névoa, pins, iluminação e desenho).
// Guarda o estado anterior a cada edição; edições seguidas em menos de IDLE_MS (como
// um arraste) viram um passo só. O histórico é da cena aberta e zera ao trocar de cena.

const FIELDS = ['tokens', 'fogOfWar', 'pins', 'lighting', 'drawingLayer'];
const IDLE_MS = 400;
const LIMIT = 60;

const snapshot = (scene) => Object.fromEntries(FIELDS.map(f => [f, scene[f]]));
const sameSnapshot = (a, b) => FIELDS.every(f => a[f] === b[f]);

export const useSceneHistory = (scene, updateScene, enabled) => {
    const undoRef = useRef([]);
    const redoRef = useRef([]);
    const lastRef = useRef(null);
    const sceneIdRef = useRef(null);
    const burstRef = useRef(null);
    const applyingRef = useRef(false);

    useEffect(() => {
        if (!scene || !enabled) return;
        const snap = snapshot(scene);
        if (sceneIdRef.current !== scene.id) {
            sceneIdRef.current = scene.id;
            undoRef.current = [];
            redoRef.current = [];
            lastRef.current = snap;
            return;
        }
        const prev = lastRef.current;
        if (!prev || sameSnapshot(prev, snap)) return; // ex.: só a câmera salva mudou
        lastRef.current = snap;
        if (applyingRef.current) { applyingRef.current = false; return; }
        if (!burstRef.current) {
            undoRef.current.push(prev);
            if (undoRef.current.length > LIMIT) undoRef.current.shift();
            redoRef.current = [];
        }
        clearTimeout(burstRef.current);
        burstRef.current = setTimeout(() => { burstRef.current = null; }, IDLE_MS);
    }, [scene, enabled]);

    useEffect(() => () => clearTimeout(burstRef.current), []);

    const step = useCallback((from, to) => {
        const target = from.current.pop();
        if (!target || !scene) return false;
        to.current.push(lastRef.current);
        clearTimeout(burstRef.current);
        burstRef.current = null;
        applyingRef.current = true;
        updateScene(scene.id, target);
        return true;
    }, [scene, updateScene]);

    const undo = useCallback(() => step(undoRef, redoRef), [step]);
    const redo = useCallback(() => step(redoRef, undoRef), [step]);

    return { undo, redo };
};
