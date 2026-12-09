import { audioDB } from '../context/audioDb';
import { measureLoudness, LOUDNESS_VERSION } from './loudness';

// Fila de medição de loudness em segundo plano: um arquivo por vez, só na janela
// principal. Cada arquivo é medido uma única vez e o resultado fica salvo junto dele;
// se o app fechar no meio, a fila recomeça do que faltou na próxima abertura.

const gains = new Map();      // id -> ganho em dB
const status = new Map();     // id -> 'pending' | 'done' | 'failed'
const metas = new Map();      // id -> metadados (nome, tamanho, categoria)
const queue = [];
const listeners = new Set();
let running = false;
let started = false;

const notify = (id) => listeners.forEach(fn => fn(id));

const enqueue = (meta) => {
    if (!meta?.id || status.get(meta.id) === 'pending') return;
    metas.set(meta.id, meta);
    status.set(meta.id, 'pending');
    queue.push(meta.id);
    notify(meta.id);
};

const accept = (meta) => {
    const l = meta.loudness;
    if (l && l.version === LOUDNESS_VERSION) {
        if (Number.isFinite(l.gainDb)) gains.set(meta.id, l.gainDb);
        status.set(meta.id, l.failed ? 'failed' : 'done');
        return;
    }
    enqueue(meta);
};

const run = async () => {
    if (running) return;
    running = true;
    while (queue.length) {
        const id = queue.shift();
        const meta = metas.get(id);
        let result;
        try {
            result = await measureLoudness(meta);
        } catch (e) {
            console.warn('Falha ao medir loudness de', meta?.name, e);
            result = { version: LOUDNESS_VERSION, failed: true };
        }
        await audioDB.updateAudioMeta(id, { loudness: result });
        if (Number.isFinite(result.gainDb)) gains.set(id, result.gainDb);
        status.set(id, result.failed ? 'failed' : 'done');
        notify(id);
        // Respiro entre arquivos para a interface continuar leve.
        await new Promise(r => setTimeout(r, 50));
    }
    running = false;
};

export const loudnessQueue = {
    // Janela principal: lê a biblioteca e mede o que falta (inclui áudios antigos).
    async start() {
        if (started) return;
        started = true;
        const list = await audioDB.getAllAudioMetadata();
        list.forEach(accept);
        window.addEventListener('ecos-audio-saved', async (e) => {
            const { id } = e.detail || {};
            const all = await audioDB.getAllAudioMetadata();
            const meta = all.find(m => m.id === id);
            if (meta) { accept(meta); run(); }
        });
        run();
    },

    // Outras janelas (ex.: janela do mestre) só leem os ganhos já medidos.
    async load() {
        const list = await audioDB.getAllAudioMetadata();
        list.forEach(m => {
            const l = m.loudness;
            if (l?.version === LOUDNESS_VERSION && Number.isFinite(l.gainDb)) gains.set(m.id, l.gainDb);
        });
    },

    gainDb: (id) => gains.get(id) ?? 0,
    status: (id) => status.get(id) || null,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
};
