import React, { useEffect, useState } from 'react';
import { Hand } from 'lucide-react';
import { toForcedNotation } from '../../dice/roll';
import { keepDiceReadable, releaseDice, d4Marks } from '../../dice/readable';
import { useTranslation } from '../../i18n';
import { useGame } from '../../context/GameContext';
import { useNetwork } from '../../network';

// Camada de dados 3D, presente em todas as telas (janela principal, janela do mestre e
// jogadores online). Recebe a rolagem já sorteada e joga os dados com física, forçados a
// parar nos valores sorteados, então todas as telas mostram o mesmo resultado.
//
// Camadas: os dados ficam acima do mapa (tokens, névoa, luz, desenho) e abaixo da
// interface: barra superior, janelas e caixas de diálogo continuam por cima e legíveis.
//
// O resultado fica na mesa até alguém recolher os dados (botão no cartão). Recolher no
// mestre limpa todas as telas; um jogador online recolhe só a própria tela.
// Rolagens seguidas entram numa fila: uma nova rolagem recolhe a anterior depois de um
// instante, para o resultado dela ainda ser lido.
//
// A biblioteca (three.js + cannon-es) só é carregada na primeira rolagem.

const STAGE_ID = 'ecos-dice-stage';
const SHOW_QUEUED_MS = 1600; // tempo mínimo do resultado quando há outra rolagem na fila
const MAX_QUEUE = 4;      // rolagens esperando; as mais antigas além disso são descartadas
const EXIT_MS = 380;      // duração da saída de cada dado
const EXIT_STAGGER = 55;  // atraso entre um dado e o próximo

// As paredes invisíveis da física ocupam só o centro da tela (fração da largura e da
// altura), mas o desenho ocupa a tela toda: um dado que voa alto ou passa da parede
// continua visível em vez de aparecer cortado na borda do desenho.
const ARENA_X = 0.55;
const ARENA_Y = 0.5;

// Na biblioteca, containerWidth/Height definem as paredes e de onde os dados são
// lançados; a câmera é calculada antes, com a tela inteira. Encolher só esses dois
// valores (e refazer as paredes) mantém a câmera em tela cheia e traz a mesa para o centro.
const centerArena = (box) => {
    const setDimensions = box.setDimensions.bind(box);
    box.setDimensions = (dims) => {
        setDimensions(dims);
        box.display.containerWidth *= ARENA_X;
        box.display.containerHeight *= ARENA_Y;
        box.makeWorldBox();
    };
};

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Saída dos dados: um a um, cada dado dá um pequeno salto e encolhe girando até sumir.
// A física já parou; só a cena é redesenhada a cada quadro.
const animateOut = (box) => new Promise((resolve) => {
    box.running = false;
    const dice = [...box.diceList];
    if (!dice.length || reducedMotion()) { box.clearDice(); resolve(); return; }
    releaseDice(box);
    const base = dice.map(d => ({ scale: d.scale.clone(), rotZ: d.rotation.z }));
    const total = EXIT_MS + EXIT_STAGGER * (dice.length - 1);
    // ease-in-back: passa um pouco de 1 antes de cair a 0 (o "saltinho").
    const backIn = (x) => 2.70158 * x * x * x - 1.70158 * x * x;
    const start = performance.now();
    const frame = (now) => {
        dice.forEach((d, i) => {
            const p = Math.min(1, Math.max(0, (now - start - i * EXIT_STAGGER) / EXIT_MS));
            d.scale.copy(base[i].scale).multiplyScalar(Math.max(0.0001, 1 - backIn(p)));
            d.rotation.z = base[i].rotZ + p * p * 1.6;
        });
        box.renderer.render(box.scene, box.camera);
        if (now - start < total) requestAnimationFrame(frame);
        else { box.clearDice(); resolve(); }
    };
    requestAnimationFrame(frame);
});

const diceScale = () => Math.round(Math.max(50, Math.min(120, Math.min(window.innerWidth, window.innerHeight) / 9)));

const DiceOverlay = () => {
    const t = useTranslation();
    const [active, setActive] = useState(false);
    const [result, setResult] = useState(null);
    const [marks, setMarks] = useState([]); // valor escrito sobre cada d4
    const [leaving, setLeaving] = useState(false);
    const { broadcastDiceClear } = useGame();
    const { isPlayer, isHost, shareDiceClear } = useNetwork();

    const gather = () => {
        if (!result || leaving) return;
        if (isPlayer) { window.dispatchEvent(new CustomEvent('ecos-dice-clear', { detail: { id: result.id } })); return; }
        broadcastDiceClear(result.id);
        if (isHost) shareDiceClear(result.id);
    };

    useEffect(() => {
        let alive = true;
        let boxPromise = null;
        const queue = [];
        let busy = false;
        let wake = null; // acorda a espera do resultado (nova rolagem ou dados recolhidos)
        let currentId = null;
        const gathered = new Set(); // rolagens que alguém mandou recolher

        const getBox = () => {
            if (!boxPromise) {
                boxPromise = (async () => {
                    const { default: DiceBox } = await import('@3d-dice/dice-box-threejs');
                    const box = new DiceBox(`#${STAGE_ID}`, {
                        assetPath: './dice/',
                        sounds: true,
                        volume: 45,
                        theme_surface: 'taverntable',
                        shadows: true,
                        light_intensity: 0.9,
                        baseScale: diceScale(),
                        strength: 1.1,
                        gravity_multiplier: 400,
                        theme_customColorset: {
                            name: 'ecos',
                            foreground: '#0d0d0f',
                            background: '#ededee',
                            outline: 'none',
                            texture: 'none',
                            material: 'plastic'
                        }
                    });
                    centerArena(box);
                    await box.initialize();
                    keepDiceReadable(box);
                    return box;
                })().catch((e) => { boxPromise = null; throw e; });
            }
            return boxPromise;
        };

        // Espera até `ms` (ou sem limite, com null) ou até alguém chamar wake().
        const sleep = (ms) => new Promise((resolve) => {
            let timer = null;
            const done = () => { clearTimeout(timer); wake = null; resolve(); };
            if (ms != null) timer = setTimeout(done, ms);
            wake = done;
        });

        // O resultado fica até ser recolhido, ou até SHOW_QUEUED_MS se outra rolagem chegar.
        const holdResult = async (id) => {
            const shownAt = performance.now();
            for (;;) {
                if (!alive || gathered.has(id)) return;
                const left = queue.length ? SHOW_QUEUED_MS - (performance.now() - shownAt) : null;
                if (left != null && left <= 0) return;
                await sleep(left);
            }
        };

        const run = async () => {
            busy = true;
            setActive(true);
            while (queue.length && alive) {
                const roll = queue.shift();
                currentId = roll.id;
                setMarks([]);
                setResult(null);
                setLeaving(false);
                let box = null;
                let landed = false;
                try {
                    box = await getBox();
                    if (!alive) return;
                    await box.roll(toForcedNotation(roll));
                    landed = true;
                } catch (err) {
                    console.warn('Dados 3D indisponíveis:', err);
                }
                if (!alive) return;
                setResult(roll);
                if (landed) setMarks(d4Marks(box));
                window.dispatchEvent(new CustomEvent('ecos-dice-settled', { detail: { id: roll.id } }));
                await holdResult(roll.id);
                gathered.delete(roll.id);
                if (!alive) return;
                setLeaving(true);
                if (box) { try { await animateOut(box); } catch { /* nada para limpar */ } }
                if (!alive) return;
                setResult(null);
                setMarks([]);
                setLeaving(false);
            }
            currentId = null;
            setActive(false);
            busy = false;
        };

        const onGather = (e) => {
            const id = e.detail?.id || currentId;
            if (!id) return;
            const queued = queue.findIndex(r => r.id === id);
            if (queued >= 0) { queue.splice(queued, 1); return; }
            if (id !== currentId) return;
            gathered.add(id);
            wake?.();
        };

        const onRoll = (e) => {
            const roll = e.detail;
            if (!roll?.dice?.length) return;
            queue.push(roll);
            if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
            wake?.();
            if (!busy) run();
        };

        window.addEventListener('ecos-dice-roll', onRoll);
        window.addEventListener('ecos-dice-clear', onGather);
        return () => {
            alive = false;
            wake?.();
            window.removeEventListener('ecos-dice-roll', onRoll);
            window.removeEventListener('ecos-dice-clear', onGather);
            // Libera o contexto WebGL ao sair do tabuleiro (senão eles se acumulam).
            boxPromise?.then((box) => {
                box.running = false;
                box.setDimensions = () => {}; // o ouvinte de resize da biblioteca não sai da janela
                box.renderer.dispose();
                box.renderer.forceContextLoss?.();
                box.renderer.domElement.remove();
            }).catch(() => {});
        };
    }, []);

    return (
        <div
            className={`pointer-events-none absolute inset-0 z-[45] transition-opacity duration-200 ${active ? 'opacity-100' : 'opacity-0'}`}
            aria-hidden={!result}
        >
            {/* Desenho em tela cheia; a mesa (paredes da física) fica no centro, entre a
                barra superior e o cartão de resultado. */}
            <div id={STAGE_ID} className="absolute inset-0" />
            {/* O d4 para com a ponta para cima e os números pequenos em volta dela: o valor
                é escrito por cima, na cor do próprio dado. */}
            {marks.map(m => (
                <div
                    key={m.index}
                    className="absolute"
                    style={{ left: `calc(50% + ${m.x}px)`, top: `calc(50% + ${m.y}px)`, transform: 'translate(-50%, -50%)' }}
                >
                    <span
                        className={`flex items-center justify-center rounded-full bg-[#f3f0dc] font-semibold leading-none tabular-nums text-[#0d0d0f] shadow-[0_1px_4px_rgba(0,0,0,0.45)] transition duration-200 ease-in ${leaving ? 'scale-0 opacity-0' : 'animate-in fade-in zoom-in-50 duration-200'}`}
                        style={{ width: m.size * 0.8, height: m.size * 0.8, fontSize: m.size * 0.56, transitionDelay: leaving ? `${m.index * EXIT_STAGGER}ms` : undefined }}
                    >
                        {m.value}
                    </span>
                </div>
            ))}
            {result && (
                <div className={`absolute inset-x-0 bottom-32 flex justify-center transition duration-300 ease-in ${leaving ? 'translate-y-3 opacity-0' : 'animate-in fade-in slide-in-from-bottom-2 duration-200'}`} role="status">
                    <div
                        className="pointer-events-auto flex items-center gap-4 rounded-xl border border-glass-border bg-surface/95 py-2 pl-4 pr-2 shadow-2xl backdrop-blur-sm"
                        onMouseDown={(e) => e.stopPropagation()}
                        onMouseUp={(e) => e.stopPropagation()}
                        onDoubleClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-baseline gap-2">
                            <span className="text-xs text-text-muted">{t('dice.total')}</span>
                            <span className="font-mono text-2xl font-medium tabular-nums text-text-main">{result.total}</span>
                        </div>
                        <button
                            onClick={gather}
                            disabled={leaving}
                            title={isPlayer ? t('dice.gatherTipLocal') : t('dice.gatherTip')}
                            className="flex h-10 items-center gap-2 rounded-lg bg-white/[0.06] px-3 text-sm text-text-main transition-colors hover:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 active:scale-[0.98] disabled:opacity-50"
                        >
                            <Hand size={15} className="text-text-secondary" />
                            {t('dice.gather')}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default DiceOverlay;
