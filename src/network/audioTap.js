import { Howler } from 'howler';
import { ensureMixer, mixerOutput, routeMediaElement } from '../audio/mixer';

// Captura tudo que o mestre está ouvindo (músicas + efeitos) em um MediaStream,
// transmitido aos jogadores como faixa de áudio WebRTC. Assim os jogadores não
// precisam baixar nenhum arquivo de áudio e ouvem tudo sincronizado.
//
// A captura sai do fim do mixer (depois do nivelamento de volume e do limitador),
// então os jogadores ouvem exatamente o que sai nos alto-falantes do mestre.

let destination = null;
let currentMusic = null;

export const audioTap = {
    // Chamado pelo motor de áudio sempre que uma música nova é criada.
    setCurrentMusic(howl) {
        currentMusic = howl;
        this.registerMusicHowl(howl);
    },

    registerMusicHowl(howl) {
        const node = howl?._sounds?.[0]?._node;
        if (node) routeMediaElement(node);
    },

    start() {
        const chain = ensureMixer();
        if (!chain) return null;
        const ctx = chain.ctx;
        // Se o AudioContext foi recriado, a captura antiga ficou presa ao contexto morto.
        if (destination && destination.context !== ctx) destination = null;
        if (!destination) {
            destination = ctx.createMediaStreamDestination();
            mixerOutput()?.connect(destination);
        }
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        if (currentMusic) this.registerMusicHowl(currentMusic);
        return destination.stream;
    },

    stop() {
        if (!destination) return;
        try { mixerOutput()?.disconnect(destination); } catch { /* já desconectado */ }
        destination = null;
        // O mixer mantém o contexto ativo (as músicas passam por ele), então não suspende.
        Howler.autoSuspend = false;
    }
};
