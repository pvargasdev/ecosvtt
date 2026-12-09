// Medição de loudness (ITU-R BS.1770 / EBU R128) fora da thread principal.
// Recebe trechos de áudio já decodificados a 48 kHz e devolve:
// - integrated: loudness integrada (LUFS) com os portões absoluto (-70) e relativo (-10);
// - shortTermMax: maior loudness de curto prazo (janelas de 3 s);
// - peakDb: pico de amostra (dBFS).

// Filtro K a 48 kHz: prateleira de agudos + passa-altas (coeficientes da norma).
const SHELF = { b: [1.53512485958697, -2.69169618940638, 1.19839281085285], a: [-1.69065929318241, 0.73248077421585] };
const HIGHPASS = { b: [1.0, -2.0, 1.0], a: [-1.99004745483398, 0.99007225036621] };

const SUB = 4800; // sub-bloco de 100 ms a 48 kHz

// Energia K-ponderada de cada sub-bloco de 100 ms de um trecho (soma dos canais).
const subBlockEnergies = (channels, out) => {
    const length = channels[0].length;
    if (!length) return 0;
    // Sons com menos de 100 ms viram um único sub-bloco.
    const sub = Math.min(SUB, length);
    const count = Math.floor(length / sub);
    const sums = new Float64Array(count);
    let peak = 0;
    for (const data of channels) {
        let x1 = 0, x2 = 0, y1 = 0, y2 = 0; // prateleira
        let u1 = 0, u2 = 0, z1 = 0, z2 = 0; // passa-altas
        for (let i = 0; i < count * sub; i++) {
            const x = data[i];
            const ax = x < 0 ? -x : x;
            if (ax > peak) peak = ax;
            const y = SHELF.b[0] * x + SHELF.b[1] * x1 + SHELF.b[2] * x2 - SHELF.a[0] * y1 - SHELF.a[1] * y2;
            x2 = x1; x1 = x; y2 = y1; y1 = y;
            const z = HIGHPASS.b[0] * y + HIGHPASS.b[1] * u1 + HIGHPASS.b[2] * u2 - HIGHPASS.a[0] * z1 - HIGHPASS.a[1] * z2;
            u2 = u1; u1 = y; z2 = z1; z1 = z;
            sums[(i / sub) | 0] += z * z;
        }
    }
    for (let k = 0; k < count; k++) out.push(sums[k] / sub);
    return peak;
};

const toLufs = (energy) => -0.691 + 10 * Math.log10(Math.max(energy, 1e-12));

const measure = (segments) => {
    const momentary = [];
    let shortTermMax = -Infinity;
    let peak = 0;
    for (const channels of segments) {
        const subs = [];
        peak = Math.max(peak, subBlockEnergies(channels, subs));
        // Blocos de 400 ms com 75% de sobreposição = média de 4 sub-blocos.
        for (let i = 0; i + 4 <= subs.length; i++) momentary.push((subs[i] + subs[i + 1] + subs[i + 2] + subs[i + 3]) / 4);
        for (let i = 0; i + 30 <= subs.length; i += 5) {
            let e = 0;
            for (let j = i; j < i + 30; j++) e += subs[j];
            shortTermMax = Math.max(shortTermMax, toLufs(e / 30));
        }
        // Som mais curto que 400 ms: um único bloco com o som inteiro.
        if (subs.length && subs.length < 4) momentary.push(subs.reduce((a, b) => a + b, 0) / subs.length);
    }
    const abs = momentary.filter(e => toLufs(e) > -70);
    let integrated = -Infinity;
    if (abs.length) {
        const gate = toLufs(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
        const rel = abs.filter(e => toLufs(e) > gate);
        if (rel.length) integrated = toLufs(rel.reduce((a, b) => a + b, 0) / rel.length);
    }
    return { integrated, shortTermMax, peakDb: 20 * Math.log10(Math.max(peak, 1e-9)) };
};

self.onmessage = (e) => {
    const { id, segments } = e.data;
    try {
        self.postMessage({ id, result: measure(segments) });
    } catch (err) {
        self.postMessage({ id, error: String(err) });
    }
};
