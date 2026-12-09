import { WindowHeader, IconButton } from '../ui/controls';
import { WINDOW_CLASS, WINDOW_TOP } from '../ui/styles';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Trash2, Dices, Minus, Plus, RotateCcw } from 'lucide-react';
import { Die, DieSelector } from './DiceComponents';
import { useTranslation } from '../../i18n';
import { useGame } from '../../context/GameContext';
import { useNetwork } from '../../network';
import { DIE_TYPES, createRoll, describeRoll } from '../../dice/roll';

// O histórico sobrevive a fechar e abrir a janela durante a sessão.
let sessionHistory = [];
const HISTORY_LIMIT = 6;
const SETTLE_FALLBACK_MS = 7000;

const DiceStyles = () => (
    <style>{`
        @keyframes shake-blur {
            0% { transform: translate(0, 0) rotate(0deg); filter: blur(0px); }
            20% { transform: translate(-4px, 4px) rotate(-8deg); filter: blur(1px); }
            40% { transform: translate(4px, -4px) rotate(8deg); filter: blur(2px); }
            60% { transform: translate(-4px, -2px) rotate(-8deg); filter: blur(1px); }
            80% { transform: translate(2px, 2px) rotate(4deg); filter: blur(0.5px); }
            100% { transform: translate(0, 0) rotate(0deg); filter: blur(0px); }
        }
        @keyframes pop-in {
            0% { transform: scale(0.5); opacity: 0; }
            70% { transform: scale(1.15); opacity: 1; }
            100% { transform: scale(1); opacity: 1; }
        }
        .animate-shake-blur { animation: shake-blur 0.12s infinite linear; }
        .animate-pop-in { animation: pop-in 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; }
        @media (prefers-reduced-motion: reduce) { .animate-shake-blur, .animate-pop-in { animation: none; } }
    `}</style>
);

// Monta a rolagem (dados + modificador) e a joga em 3D na tela de todos.
const DiceWindow = ({ onClose, WindowWrapperComponent }) => {
    const t = useTranslation();
    const { broadcastDiceRoll } = useGame();
    const { isHost, shareDiceRoll } = useNetwork();

    const [pool, setPool] = useState([]); // [{ id, type, value }]
    const [modifier, setModifier] = useState(0);
    const [rollingId, setRollingId] = useState(null);
    const [lastRoll, setLastRoll] = useState(null);
    const [history, setHistory] = useState(sessionHistory);
    const fallbackRef = useRef(null);
    const scrollRef = useRef(null);

    const isRolling = !!rollingId;
    const showResult = !!lastRoll && !isRolling;

    const counts = useMemo(() => {
        const c = {};
        pool.forEach(d => { c[d.type] = (c[d.type] || 0) + 1; });
        return c;
    }, [pool]);

    // O resultado aparece aqui quando os dados param na tela (ou depois de um limite).
    useEffect(() => {
        const finish = (id) => {
            setRollingId(current => (current === id ? null : current));
            clearTimeout(fallbackRef.current);
        };
        const onSettled = (e) => finish(e.detail?.id);
        window.addEventListener('ecos-dice-settled', onSettled);
        return () => { window.removeEventListener('ecos-dice-settled', onSettled); clearTimeout(fallbackRef.current); };
    }, []);

    const addDie = (type) => {
        if (isRolling) return;
        setPool(prev => [...prev.map(d => ({ ...d, value: null })), { id: crypto.randomUUID(), type, value: null }]);
        setLastRoll(null);
        setTimeout(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, 10);
    };

    const removeDie = (id) => {
        if (isRolling) return;
        setPool(prev => prev.filter(d => d.id !== id).map(d => ({ ...d, value: null })));
        setLastRoll(null);
    };

    const clear = () => {
        if (isRolling) return;
        setPool([]);
        setModifier(0);
        setLastRoll(null);
    };

    const roll = (types = pool.map(d => d.type), mod = modifier) => {
        if (!types.length || isRolling) return;
        const r = createRoll(types, mod);
        // Ordena do maior para o menor para facilitar a leitura do resultado.
        const ordered = r.dice.map((d, i) => ({ id: pool[i]?.id || crypto.randomUUID(), ...d })).sort((a, b) => b.value - a.value);
        setPool(ordered);
        setModifier(mod);
        setLastRoll(r);
        setRollingId(r.id);
        sessionHistory = [r, ...sessionHistory].slice(0, HISTORY_LIMIT);
        setHistory(sessionHistory);
        clearTimeout(fallbackRef.current);
        fallbackRef.current = setTimeout(() => setRollingId(cur => (cur === r.id ? null : cur)), SETTLE_FALLBACK_MS);
        broadcastDiceRoll(r);
        if (isHost) shareDiceRoll(r);
    };

    const values = pool.map(d => d.value).filter(v => v != null);
    const max = values.length > 1 ? Math.max(...values) : null;
    const min = values.length > 1 ? Math.min(...values) : null;

    return (
        <WindowWrapperComponent className={`absolute ${WINDOW_TOP} right-4 w-80 flex flex-col z-50 overflow-hidden max-h-[calc(100vh-140px)] ${WINDOW_CLASS}`}>
            <DiceStyles />

            <WindowHeader icon={Dices} title={t('dice.title')} onClose={onClose} closeLabel={t('common.close')}>
                {showResult && (
                    <span className="mr-1 flex items-baseline gap-2 text-xs text-text-muted animate-in fade-in">
                        {t('dice.total')}
                        <span className="font-mono text-base tabular-nums text-text-main">{lastRoll.total}</span>
                    </span>
                )}
            </WindowHeader>

            <div ref={scrollRef} className="relative min-h-[112px] flex-1 overflow-y-auto scrollbar-thin p-4">
                {pool.length === 0 ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-6 text-center pointer-events-none select-none">
                        <span className="text-sm text-text-secondary">{t('dice.emptyTable')}</span>
                        <span className="text-xs text-text-muted">{t('dice.emptyHint')}</span>
                    </div>
                ) : (
                    <div className={`flex flex-wrap justify-center gap-3 ${pool.length > 8 ? 'content-start' : 'content-center h-full'}`}>
                        {pool.map((die, idx) => (
                            <Die
                                key={die.id}
                                type={die.type}
                                value={isRolling ? null : die.value}
                                isRolling={isRolling}
                                index={idx}
                                onRemove={() => removeDie(die.id)}
                                showResult={showResult}
                                isMax={die.value === max}
                                isMin={die.value === min}
                            />
                        ))}
                    </div>
                )}
            </div>

            <div className="z-20 shrink-0 space-y-3 border-t border-glass-border p-4">
                <div className="flex justify-between gap-1">
                    {DIE_TYPES.map(type => (
                        <DieSelector key={type} type={type} count={counts[type] || 0} onClick={() => addDie(type)} />
                    ))}
                </div>

                <div className="flex items-center justify-between">
                    <span className="text-xs text-text-secondary">{t('dice.modifier')}</span>
                    <div className="flex items-center gap-1">
                        <IconButton icon={Minus} label={t('dice.modifierDown')} onClick={() => !isRolling && setModifier(m => Math.max(-99, m - 1))} />
                        <span className="w-10 text-center font-mono text-sm tabular-nums text-text-main">{modifier > 0 ? `+${modifier}` : modifier < 0 ? `−${Math.abs(modifier)}` : '0'}</span>
                        <IconButton icon={Plus} label={t('dice.modifierUp')} onClick={() => !isRolling && setModifier(m => Math.min(99, m + 1))} />
                    </div>
                </div>

                <div className="flex gap-2">
                    <button
                        onClick={clear}
                        disabled={isRolling || (pool.length === 0 && modifier === 0)}
                        className="flex h-10 w-10 items-center justify-center rounded-lg border border-glass-border text-text-muted transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:pointer-events-none disabled:opacity-40"
                        title={t('dice.clearTable')}
                        aria-label={t('dice.clearTable')}
                    >
                        <Trash2 size={16} />
                    </button>
                    <button
                        onClick={() => roll()}
                        disabled={isRolling || pool.length === 0}
                        className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors ${isRolling ? 'bg-white/10 text-text-secondary cursor-wait' : 'bg-white text-black hover:bg-white/90 active:scale-[0.98]'} disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-text-muted`}
                    >
                        {isRolling ? <><RotateCcw className="animate-spin" size={16} /> {t('dice.rolling')}</> : t('dice.roll')}
                    </button>
                </div>
            </div>

            {history.length > 0 && (
                <div className="shrink-0 border-t border-glass-border px-2 py-2">
                    <div className="px-2 pb-1 text-xs text-text-muted">{t('dice.history')}</div>
                    <ul>
                        {history.map(h => (
                            <li key={h.id}>
                                <button
                                    onClick={() => roll(h.dice.map(d => d.type), h.modifier)}
                                    disabled={isRolling}
                                    title={t('dice.rollAgain')}
                                    className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-xs transition-colors hover:bg-white/5 disabled:pointer-events-none"
                                >
                                    <span className="truncate text-text-secondary">{describeRoll(h)}</span>
                                    <span className="font-mono tabular-nums text-text-main">{h.total}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </WindowWrapperComponent>
    );
};

export default DiceWindow;
