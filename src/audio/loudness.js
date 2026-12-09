import { audioDB } from '../context/audioDb';
import LoudnessWorker from './loudness.worker.js?worker&inline';

// Mede quão alto cada áudio soa (LUFS) para todos partirem do mesmo volume base.
//
// - Arquivos pequenos são decodificados inteiros (medição exata).
// - Arquivos grandes (trilhas de horas) seriam gigabytes de áudio decodificado, então
//   são medidos por amostragem: ~40 trechos espalhados pelo arquivo. MP3 e WAV podem
//   ser recortados em qualquer ponto; nos outros formatos mede-se o começo do arquivo.
//
// O arquivo nunca é alterado: o resultado vira um ganho aplicado na reprodução.

export const LOUDNESS_VERSION = 1;
export const TARGET_LUFS = -16;
const MAX_BOOST_DB = 12;
const MAX_CUT_DB = -30;

const SAMPLE_RATE = 48000;
const MB = 1024 * 1024;
const SLICES = 40;
const SLICE_BYTES = 384 * 1024;
const HEAD_BYTES = 12 * MB;

const extOf = (name = '') => (name.toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';

// Tamanho até o qual vale decodificar o arquivo inteiro (≈ 10 min de áudio).
const fullDecodeLimit = (ext) => (ext === 'wav' ? 110 * MB : ext === 'flac' ? 60 * MB : 12 * MB);

let decodeCtx = null;
const decode = async (arrayBuffer) => {
    if (!decodeCtx) decodeCtx = new OfflineAudioContext(2, 1, SAMPLE_RATE);
    const audio = await decodeCtx.decodeAudioData(arrayBuffer);
    const channels = [];
    for (let c = 0; c < Math.min(2, audio.numberOfChannels); c++) channels.push(audio.getChannelData(c));
    return channels;
};

// Corta o começo e o fim de um trecho decodificado (o decodificador "aquece" ali).
const trim = (channels, seconds) => {
    const cut = Math.floor(seconds * SAMPLE_RATE);
    if (channels[0].length <= cut * 3) return channels;
    return channels.map(ch => ch.slice(cut, ch.length - cut));
};

// Cabeçalho de WAV (PCM) para remontar trechos recortados do meio do arquivo.
const parseWavHeader = (buf) => {
    const view = new DataView(buf);
    if (view.getUint32(0, false) !== 0x52494646 || view.getUint32(8, false) !== 0x57415645) return null;
    let pos = 12, fmt = null;
    while (pos + 8 <= view.byteLength) {
        const id = view.getUint32(pos, false);
        const size = view.getUint32(pos + 4, true);
        if (id === 0x666d7420) fmt = buf.slice(pos, pos + 8 + size); // 'fmt '
        if (id === 0x64617461 && fmt) return { fmt, dataStart: pos + 8, blockAlign: new DataView(fmt).getUint16(20, true) }; // 'data'
        pos += 8 + size + (size % 2);
    }
    return null;
};

const wrapWav = (header, pcm) => {
    const out = new Uint8Array(12 + header.fmt.byteLength + 8 + pcm.byteLength);
    const view = new DataView(out.buffer);
    view.setUint32(0, 0x52494646, false);
    view.setUint32(4, out.byteLength - 8, true);
    view.setUint32(8, 0x57415645, false);
    out.set(new Uint8Array(header.fmt), 12);
    const d = 12 + header.fmt.byteLength;
    view.setUint32(d, 0x64617461, false);
    view.setUint32(d + 4, pcm.byteLength, true);
    out.set(new Uint8Array(pcm), d + 8);
    return out.buffer;
};

// Trechos decodificados prontos para medir.
const collectSegments = async (meta) => {
    const ext = extOf(meta.name);
    const size = meta.size || 0;

    if (!size || size <= fullDecodeLimit(ext)) {
        const blob = await audioDB.getAudio(meta.id);
        if (!blob) return { segments: [], method: 'none' };
        return { segments: [await decode(await blob.arrayBuffer())], method: 'full' };
    }

    const segments = [];
    if (ext === 'mp3' || ext === 'wav') {
        let wav = null;
        if (ext === 'wav') {
            const head = await audioDB.getAudioRange(meta.id, 0, 64 * 1024);
            wav = head && parseWavHeader(await head.arrayBuffer());
        }
        for (let i = 0; i < SLICES; i++) {
            const start = Math.floor(size * (0.04 + 0.92 * (i / (SLICES - 1))));
            try {
                const part = await audioDB.getAudioRange(meta.id, start, SLICE_BYTES);
                if (!part) continue;
                let buf = await part.arrayBuffer();
                if (wav) {
                    const offset = (start - wav.dataStart) % wav.blockAlign;
                    const aligned = buf.slice(offset > 0 ? wav.blockAlign - offset : 0);
                    buf = wrapWav(wav, aligned.slice(0, aligned.byteLength - (aligned.byteLength % wav.blockAlign)));
                }
                segments.push(trim(await decode(buf), ext === 'mp3' ? 0.3 : 0));
            } catch { /* trecho que não decodificou: segue com os outros */ }
            await new Promise(r => setTimeout(r, 0));
        }
        if (segments.length >= 5) return { segments, method: 'sampled' };
    }

    // Outros formatos (ou amostragem que falhou): mede o começo do arquivo.
    const head = await audioDB.getAudioRange(meta.id, 0, HEAD_BYTES);
    if (!head) return { segments: [], method: 'none' };
    return { segments: [await decode(await head.arrayBuffer())], method: 'head' };
};

let worker = null;
let nextJob = 0;
const pending = new Map();
const runWorker = (segments) => new Promise((resolve, reject) => {
    if (!worker) {
        worker = new LoudnessWorker();
        worker.onmessage = (e) => {
            const job = pending.get(e.data.id);
            pending.delete(e.data.id);
            if (!job) return;
            if (e.data.error) job.reject(new Error(e.data.error)); else job.resolve(e.data.result);
        };
    }
    const id = ++nextJob;
    pending.set(id, { resolve, reject });
    // Copia os canais para transferir sem bloquear o áudio decodificado original.
    const copies = segments.map(chs => chs.map(c => new Float32Array(c)));
    worker.postMessage({ id, segments: copies }, copies.flat().map(c => c.buffer));
});

// Mede um áudio e devolve o ajuste a aplicar na reprodução.
// Trilhas: loudness integrada. Efeitos: trecho mais alto de 3 s (ou o som todo, se curto).
export const measureLoudness = async (meta) => {
    const { segments, method } = await collectSegments(meta);
    if (!segments.length) return { version: LOUDNESS_VERSION, failed: true };
    const r = await runWorker(segments);
    const isSfx = meta.category === 'sfx';
    const reference = isSfx && Number.isFinite(r.shortTermMax) ? r.shortTermMax : r.integrated;
    if (!Number.isFinite(reference)) return { version: LOUDNESS_VERSION, failed: true };
    const gainDb = Math.max(MAX_CUT_DB, Math.min(MAX_BOOST_DB, TARGET_LUFS - reference));
    return {
        version: LOUDNESS_VERSION,
        lufs: Math.round(reference * 10) / 10,
        peakDb: Math.round(r.peakDb * 10) / 10,
        gainDb: Math.round(gainDb * 10) / 10,
        method
    };
};
