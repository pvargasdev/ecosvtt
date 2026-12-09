import React, { useEffect, useRef, useState } from 'react';
import { toForcedNotation } from '../../dice/roll';
import { useTranslation } from '../../i18n';

// Camada de dados 3D sobre a tela inteira, presente em todas as telas (janela
// principal, janela do mestre e jogadores online). Recebe a rolagem já sorteada e
// joga os dados com física, forçados a parar nos valores sorteados, então todas as
// telas mostram o mesmo resultado. O tamanho dos dados acompanha o tamanho da tela.
//
// A biblioteca (three.js + cannon-es) só é carregada na primeira rolagem.

const STAGE_ID = 'ecos-dice-stage';
const SHOW_MS = 5000;
const EXIT_MS = 380;      // duração da saída de cada dado
const EXIT_STAGGER = 55;  // atraso entre um dado e o próximo

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Saída dos dados: um a um, cada dado dá um pequeno salto e encolhe girando até sumir.
// A física já parou; só a cena é redesenhada a cada quadro.
const animateOut = (box) => new Promise((resolve) => {
    box.running = false;
    const dice = [...box.diceList];
    if (!dice.length || reducedMotion()) { box.clearDice(); resolve(); return; }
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
    const boxRef = useRef(null);
    const currentRef = useRef(null);
    const hideTimerRef = useRef(null);
    const [active, setActive] = useState(false);
    const [result, setResult] = useState(null);
    const [leaving, setLeaving] = useState(false);

    useEffect(() => {
        const getBox = () => {
            if (!boxRef.current) {
                boxRef.current = (async () => {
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
                    await box.initialize();
                    return box;
                })().catch((e) => { boxRef.current = null; throw e; });
            }
            return boxRef.current;
        };

        const onRoll = async (e) => {
            const roll = e.detail;
            if (!roll?.dice?.length) return;
            currentRef.current = roll.id;
            clearTimeout(hideTimerRef.current);
            setResult(null);
            setLeaving(false);
            setActive(true);
            try {
                const box = await getBox();
                if (currentRef.current !== roll.id) return;
                await box.roll(toForcedNotation(roll));
            } catch (err) {
                console.warn('Dados 3D indisponíveis:', err);
            }
            if (currentRef.current !== roll.id) return;
            setResult(roll);
            window.dispatchEvent(new CustomEvent('ecos-dice-settled', { detail: { id: roll.id } }));
            hideTimerRef.current = setTimeout(async () => {
                if (currentRef.current !== roll.id) return;
                setLeaving(true);
                try { await animateOut(await getBox()); } catch { /* nada para limpar */ }
                if (currentRef.current !== roll.id) return;
                setActive(false);
                setResult(null);
                setLeaving(false);
            }, SHOW_MS);
        };

        window.addEventListener('ecos-dice-roll', onRoll);
        return () => {
            window.removeEventListener('ecos-dice-roll', onRoll);
            clearTimeout(hideTimerRef.current);
        };
    }, []);

    return (
        <div
            className={`pointer-events-none fixed inset-0 z-[85] transition-opacity duration-200 ${active ? 'opacity-100' : 'opacity-0'}`}
            aria-hidden={!result}
        >
            {/* Área de lançamento no centro da tela: as paredes invisíveis da física ficam
                nas bordas dela, então os dados sempre param perto do centro. */}
            <div id={STAGE_ID} className="absolute left-1/2 top-1/2 h-[min(64vh,620px)] w-[min(64vw,920px)] -translate-x-1/2 -translate-y-1/2" />
            {result && (
                <div className={`absolute inset-x-0 bottom-20 flex justify-center transition duration-300 ease-in ${leaving ? 'translate-y-3 opacity-0' : 'animate-in fade-in slide-in-from-bottom-2 duration-200'}`} role="status">
                    <div className="flex items-center gap-4 rounded-xl border border-glass-border bg-surface/95 px-4 py-3 shadow-2xl backdrop-blur-sm">
                        <div className="flex max-w-[50vw] flex-wrap items-center gap-1">
                            {result.dice.map((d, i) => {
                                const sides = parseInt(d.type.slice(1), 10);
                                const tone = d.value === sides ? 'text-accent' : d.value === 1 ? 'text-red-400' : 'text-text-main';
                                return (
                                    <span key={i} className="flex h-7 min-w-7 items-center justify-center gap-1 rounded-md bg-white/5 px-2 font-mono text-sm tabular-nums" title={d.type}>
                                        <span className="text-[11px] text-text-muted">{d.type}</span>
                                        <span className={tone}>{d.value}</span>
                                    </span>
                                );
                            })}
                            {!!result.modifier && (
                                <span className="px-1 font-mono text-sm tabular-nums text-text-secondary">
                                    {result.modifier > 0 ? `+${result.modifier}` : `−${Math.abs(result.modifier)}`}
                                </span>
                            )}
                        </div>
                        <div className="flex items-baseline gap-2 border-l border-glass-border pl-4">
                            <span className="text-xs text-text-muted">{t('dice.total')}</span>
                            <span className="font-mono text-2xl font-medium tabular-nums text-text-main">{result.total}</span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default DiceOverlay;
