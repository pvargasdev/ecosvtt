import { Howler } from 'howler';

// Saída de áudio do app: tudo que toca (efeitos e músicas) passa por
//   folga de +12 dB -> compressor suave -> limitador em -1 dBFS -> alto-falantes.
//
// Cada som recebe o próprio ajuste de loudness como volume. O volume de um <audio> ou
// de um som do Howler não passa de 1, então todo som toca 12 dB abaixo e a folga
// devolve esses 12 dB no barramento: assim um som baixo pode ser reforçado em até +12 dB.
// Os nós são nativos do navegador (rodam fora do JavaScript, custo desprezível).

export const HEADROOM_DB = 12;
const dbToGain = (db) => Math.pow(10, db / 20);

let chain = null;

const build = (ctx) => {
    const input = ctx.createGain();
    input.gain.value = dbToGain(HEADROOM_DB);

    // Compressor leve: só segura as passagens mais altas (2:1 acima de ~-10 dBFS).
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 6;
    comp.ratio.value = 2;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;

    // O compressor nativo aplica um ganho de compensação automático; este ajuste o desfaz.
    const trim = ctx.createGain();
    trim.gain.value = dbToGain(-3);

    // Limitador: picos acima de -1 dBFS são achatados.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1.5;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.1;

    input.connect(comp);
    comp.connect(trim);
    trim.connect(limiter);
    limiter.connect(ctx.destination);
    return { ctx, input, limiter, sources: new WeakMap() };
};

// Garante o barramento no AudioContext atual do Howler e liga o ganho mestre a ele.
export const ensureMixer = () => {
    if (!Howler.ctx) Howler.volume(Howler.volume()); // força o Howler a criar o contexto
    const ctx = Howler.ctx;
    if (!ctx || !Howler.masterGain) return null;
    if (chain?.ctx !== ctx) {
        chain = build(ctx);
        try { Howler.masterGain.disconnect(); } catch { /* ainda não ligado */ }
        Howler.masterGain.connect(chain.input);
        // Músicas tocam por <audio> ligado ao contexto: ele não pode ser suspenso.
        Howler.autoSuspend = false;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return chain;
};

// Liga um <audio> (músicas, que tocam em streaming) ao barramento.
export const routeMediaElement = (element) => {
    const c = ensureMixer();
    if (!c || !element || c.sources.has(element)) return;
    try {
        const source = c.ctx.createMediaElementSource(element);
        source.connect(c.input);
        c.sources.set(element, source);
    } catch (e) {
        console.warn('Não foi possível ligar a música ao mixer:', e);
    }
};

export const mixerOutput = () => ensureMixer()?.limiter || null;

// Volume final de um som: volume escolhido x ajuste de loudness, menos a folga.
export const normalizedVolume = (volume, gainDb = 0) =>
    Math.min(1, Math.max(0, volume) * dbToGain(Math.min(HEADROOM_DB, gainDb) - HEADROOM_DB));
