import { audioDB } from '../context/audioDb';
import LoudnessWorker from './loudness.worker.js?worker&inline';

// Mede quão alto cada áudio soa (LUFS) para todos partirem do mesmo volume base.
//
// Nunca se analisa mais de 60 s de áudio. Sons de até 60 s são medidos inteiros;
// os mais longos são medidos por trechos aleatórios de 1 a 3 s espalhados pela
// duração toda (um sorteio por faixa da música, para não amontoar trechos).
// - WAV e MP3: lê do disco só os bytes desses trechos (rápido em trilhas de horas).
// - Outros formatos não podem ser recortados no meio: decodifica-se o arquivo (ou o
//   começo dele, se for enorme) e os trechos são sorteados do áudio decodificado.
//
// O arquivo nunca é alterado: o resultado vira um ganho aplicado na reprodução.

export const LOUDNESS_VERSION = 1;
export const TARGET_LUFS = -16;
const MAX_BOOST_DB = 12;
const MAX_CUT_DB = -30;

const SAMPLE_RATE = 48000;
const MB = 1024 * 1024;
const MAX_ANALYSIS_S = 60;   // teto de áudio analisado por arquivo
const EXCERPT_MIN_S = 1;
const EXCERPT_MAX_S = 3;
const MP3_PAD_S = 0.5;       // margem descartada em volta de cada trecho de MP3
const PARALLEL = 4;          // trechos decodificados ao mesmo tempo
const HEAD_BYTES = 12 * MB;

const extOf = (name = '') => (name.toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';

// Até esse tamanho decodifica o arquivo inteiro, acima só o começo.
const fullDecodeLimit = (ext) => (ext === 'wav' ? 110 * MB : ext === 'flac' ? 60 * MB : 12 * MB);

let decodeCtx = null;
const decode = async (arrayBuffer) => {
    if (!decodeCtx) decodeCtx = new OfflineAudioContext(2, 1, SAMPLE_RATE);
    const audio = await decodeCtx.decodeAudioData(arrayBuffer);
    const channels = [];
    for (let c = 0; c < Math.min(2, audio.numberOfChannels); c++) channels.push(audio.getChannelData(c));
    return channels;
};

// Sorteia os trechos (início e duração em segundos) de um áudio com `duration` s.
// A duração é dividida em faixas iguais e cada trecho cai num ponto aleatório da sua faixa.
export const pickExcerpts = (duration) => {
    const lengths = [];
    let total = 0;
    while (total < MAX_ANALYSIS_S) {
        const len = Math.min(EXCERPT_MIN_S + Math.random() * (EXCERPT_MAX_S - EXCERPT_MIN_S), MAX_ANALYSIS_S - total);
        if (len < 0.4) break;
        lengths.push(len);
        total += len;
    }
    const band = duration / lengths.length;
    return lengths.map((len, i) => {
        const start = i * band + Math.random() * Math.max(0, band - len);
        return { start: Math.max(0, Math.min(start, duration - len)), len };
    });
};

// Recorta `len` s do áudio decodificado, começando `skip` s depois do início.
const cut = (channels, skip, len) => {
    const from = Math.floor(skip * SAMPLE_RATE);
    const to = Math.min(channels[0].length, from + Math.floor(len * SAMPLE_RATE));
    return to - from >= SAMPLE_RATE * 0.4 ? channels.map(ch => ch.subarray(from, to)) : null;
};

// Decodifica vários trechos com poucos ao mesmo tempo; trechos que falham são ignorados.
const decodeExcerpts = async (excerpts, load) => {
    const out = [];
    for (let i = 0; i < excerpts.length; i += PARALLEL) {
        const batch = await Promise.all(excerpts.slice(i, i + PARALLEL).map(ex => load(ex).catch(() => null)));
        for (const seg of batch) if (seg) out.push(seg);
    }
    return out;
};

const readRange = async (id, start, length) => {
    const part = await audioDB.getAudioRange(id, Math.max(0, Math.floor(start)), Math.ceil(length));
    return part ? part.arrayBuffer() : null;
};

const durationOf = (channels) => channels[0].length / SAMPLE_RATE;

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

// Tamanho da tag ID3v2 no começo do MP3 (capa do álbum etc.), para pular até o áudio.
const id3Size = (buf) => {
    const b = new Uint8Array(buf);
    if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return 0;
    return 10 + ((b[6] & 0x7f) << 21 | (b[7] & 0x7f) << 14 | (b[8] & 0x7f) << 7 | (b[9] & 0x7f)) + (b[5] & 0x10 ? 10 : 0);
};

// WAV: posição exata de qualquer instante; lê só os bytes de cada trecho.
const wavSegments = async (meta) => {
    const head = await readRange(meta.id, 0, 64 * 1024);
    const wav = head && parseWavHeader(head);
    if (!wav) return null;
    const byteRate = new DataView(wav.fmt).getUint32(16, true);
    if (!byteRate) return null;
    const duration = (meta.size - wav.dataStart) / byteRate;
    if (duration <= MAX_ANALYSIS_S) return null; // curto: decodifica inteiro
    const align = (n) => Math.floor(n / wav.blockAlign) * wav.blockAlign;
    const segments = await decodeExcerpts(pickExcerpts(duration), async ({ start, len }) => {
        const pcm = await readRange(meta.id, wav.dataStart + align(start * byteRate), align(len * byteRate));
        return pcm && pcm.byteLength ? decode(wrapWav(wav, pcm.slice(0, align(pcm.byteLength)))) : null;
    });
    return segments.length >= 5 ? segments : null;
};

// MP3: os quadros se sincronizam sozinhos, então dá para decodificar a partir de qualquer
// byte. A taxa de bytes por segundo vem de decodificar um pedaço do começo.
const mp3Segments = async (meta) => {
    const head = await readRange(meta.id, 0, 10);
    const audioStart = head ? id3Size(head) : 0;
    const probeBytes = 256 * 1024;
    const probe = await readRange(meta.id, audioStart, probeBytes);
    if (!probe || probe.byteLength < probeBytes) return null; // arquivo pequeno: decodifica inteiro
    const probeLength = probe.byteLength; // decodeAudioData esvazia o buffer
    const probeSeconds = durationOf(await decode(probe));
    if (probeSeconds < 1) return null;
    const byteRate = probeLength / probeSeconds;
    const duration = (meta.size - audioStart) / byteRate;
    if (duration <= MAX_ANALYSIS_S + 2) return null;
    const segments = await decodeExcerpts(pickExcerpts(duration), async ({ start, len }) => {
        const from = Math.max(0, start - MP3_PAD_S);
        const buf = await readRange(meta.id, audioStart + from * byteRate, (len + 2 * MP3_PAD_S) * byteRate);
        // Descarta a margem: o decodificador "aquece" no começo de um corte no meio do arquivo.
        return buf ? cut(await decode(buf), start - from, len) : null;
    });
    return segments.length >= 5 ? segments : null;
};

// Trechos decodificados prontos para medir (no máximo 60 s somados).
const collectSegments = async (meta) => {
    const ext = extOf(meta.name);
    const size = meta.size || 0;

    if (size && (ext === 'wav' || ext === 'mp3')) {
        try {
            const segments = ext === 'wav' ? await wavSegments(meta) : await mp3Segments(meta);
            if (segments) return { segments, method: 'sampled' };
        } catch { /* segue para a decodificação comum */ }
    }

    // Arquivo curto ou formato não recortável: decodifica (inteiro, ou o começo se enorme).
    const whole = !size || size <= fullDecodeLimit(ext);
    const buf = whole
        ? await (await audioDB.getAudio(meta.id))?.arrayBuffer()
        : await readRange(meta.id, 0, HEAD_BYTES);
    if (!buf) return { segments: [], method: 'none' };
    const channels = await decode(buf);
    const duration = durationOf(channels);
    if (duration <= MAX_ANALYSIS_S) return { segments: [channels], method: whole ? 'full' : 'head' };
    const segments = pickExcerpts(duration).map(({ start, len }) => cut(channels, start, len)).filter(Boolean);
    return { segments, method: whole ? 'sampled' : 'head' };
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
