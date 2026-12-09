import { WindowHeader, IconButton } from '../ui/controls';
import { WINDOW_CLASS, WINDOW_TOP } from '../ui/styles';
import React, { useState, useRef, useEffect } from 'react';
import { Trash2, Dices, Minus, Plus, RotateCcw } from 'lucide-react';
import { DieIcon } from './DiceComponents';
import { useTranslation } from '../../i18n';
import { useGame } from '../../context/GameContext';
import { useNetwork } from '../../network';
import { DIE_TYPES, createRoll, describeRoll } from '../../dice/roll';

// O histórico sobrevive a fechar e abrir a janela durante a sessão.
let sessionHistory = [];
const HISTORY_LIMIT = 6;
const pushHistory = (r) => (sessionHistory = [r, ...sessionHistory].slice(0, HISTORY_LIMIT));
const SETTLE_FALLBACK_MS = 7000;
const MAX_PER_TYPE = 20;

const EMPTY_COUNTS = Object.fromEntries(DIE_TYPES.map(type => [type, 0]));
const formatModifier = (m) => (m > 0 ? `+${m}` : m < 0 ? `−${Math.abs(m)}` : '0');

// Lista de dados: quantos de cada tipo e o modificador. "Rolar" joga todos em 3D na tela de todos.
const DiceWindow = ({ onClose, WindowWrapperComponent }) => {
    const t = useTranslation();
    const { broadcastDiceRoll } = useGame();
    const { isHost, shareDiceRoll } = useNetwork();

    const [counts, setCounts] = useState(EMPTY_COUNTS);
    const [modifier, setModifier] = useState(0);
    const [rollingId, setRollingId] = useState(null);
    const [lastRoll, setLastRoll] = useState(null);
    const [history, setHistory] = useState(sessionHistory);
    const fallbackRef = useRef(null);

    const isRolling = !!rollingId;
    const types = DIE_TYPES.flatMap(type => Array(counts[type]).fill(type));
    const summary = types.length ? describeRoll({ dice: types.map(type => ({ type })), modifier }) : '';

    // A rolagem termina quando os dados param na tela (ou depois de um limite).
    useEffect(() => {
        const onSettled = (e) => {
            setRollingId(current => (current === e.detail?.id ? null : current));
            clearTimeout(fallbackRef.current);
        };
        window.addEventListener('ecos-dice-settled', onSettled);
        return () => { window.removeEventListener('ecos-dice-settled', onSettled); clearTimeout(fallbackRef.current); };
    }, []);

    const change = (type, delta) => {
        if (isRolling) return;
        setCounts(prev => ({ ...prev, [type]: Math.max(0, Math.min(MAX_PER_TYPE, prev[type] + delta)) }));
    };

    const clear = () => {
        if (isRolling) return;
        setCounts(EMPTY_COUNTS);
        setModifier(0);
    };

    const roll = (pool = types, mod = modifier) => {
        if (!pool.length || isRolling) return;
        const r = createRoll(pool, mod);
        setLastRoll(r);
        setRollingId(r.id);
        setHistory(pushHistory(r));
        clearTimeout(fallbackRef.current);
        fallbackRef.current = setTimeout(() => setRollingId(cur => (cur === r.id ? null : cur)), SETTLE_FALLBACK_MS);
        broadcastDiceRoll(r);
        if (isHost) shareDiceRoll(r);
    };

    // Rolar de novo uma rolagem do histórico também a carrega na lista.
    const reroll = (h) => {
        if (isRolling) return;
        const next = { ...EMPTY_COUNTS };
        h.dice.forEach(d => { next[d.type] += 1; });
        setCounts(next);
        setModifier(h.modifier);
        roll(h.dice.map(d => d.type), h.modifier);
    };

    return (
        <WindowWrapperComponent className={`absolute ${WINDOW_TOP} right-4 w-72 flex flex-col z-50 overflow-hidden max-h-[calc(100vh-140px)] ${WINDOW_CLASS}`}>
            <WindowHeader icon={Dices} title={t('dice.title')} onClose={onClose} closeLabel={t('common.close')}>
                {lastRoll && !isRolling && (
                    <span className="mr-1 flex items-baseline gap-2 text-xs text-text-muted animate-in fade-in">
                        {t('dice.total')}
                        <span className="font-mono text-base tabular-nums text-text-main">{lastRoll.total}</span>
                    </span>
                )}
            </WindowHeader>

            <ul className="shrink-0 px-2 pt-2">
                {DIE_TYPES.map(type => {
                    const n = counts[type];
                    return (
                        <li key={type} className="flex items-center gap-1 rounded-lg pr-1 transition-colors hover:bg-white/[0.03]">
                            <button
                                onClick={() => change(type, 1)}
                                disabled={isRolling}
                                title={t('dice.add', { type })}
                                className="flex h-9 flex-1 items-center gap-3 px-2 text-left disabled:pointer-events-none"
                            >
                                <DieIcon type={type} className={`h-5 w-5 transition-colors ${n ? 'text-text-main' : 'text-text-muted'}`} />
                                <span className={`font-mono text-sm transition-colors ${n ? 'text-text-main' : 'text-text-secondary'}`}>{type}</span>
                            </button>
                            <IconButton icon={Minus} label={t('dice.remove', { type })} disabled={isRolling || n === 0} onClick={() => change(type, -1)} />
                            <span className={`w-6 text-center font-mono text-sm tabular-nums ${n ? 'text-text-main' : 'text-text-muted'}`}>{n}</span>
                            <IconButton icon={Plus} label={t('dice.add', { type })} disabled={isRolling || n >= MAX_PER_TYPE} onClick={() => change(type, 1)} />
                        </li>
                    );
                })}
                <li className="mt-1 flex items-center gap-1 border-t border-glass-border pr-1 pt-1">
                    <span className="flex h-9 flex-1 items-center px-2 text-sm text-text-secondary">{t('dice.modifier')}</span>
                    <IconButton icon={Minus} label={t('dice.modifierDown')} disabled={isRolling || modifier <= -99} onClick={() => setModifier(m => Math.max(-99, m - 1))} />
                    <span className={`w-6 text-center font-mono text-sm tabular-nums ${modifier ? 'text-text-main' : 'text-text-muted'}`}>{formatModifier(modifier)}</span>
                    <IconButton icon={Plus} label={t('dice.modifierUp')} disabled={isRolling || modifier >= 99} onClick={() => setModifier(m => Math.min(99, m + 1))} />
                </li>
            </ul>

            <div className="flex shrink-0 gap-2 p-3">
                <button
                    onClick={clear}
                    disabled={isRolling || (types.length === 0 && modifier === 0)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-glass-border text-text-muted transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:pointer-events-none disabled:opacity-40"
                    title={t('dice.clearTable')}
                    aria-label={t('dice.clearTable')}
                >
                    <Trash2 size={16} />
                </button>
                <button
                    onClick={() => roll()}
                    disabled={isRolling || types.length === 0}
                    className={`flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors ${isRolling ? 'bg-white/10 text-text-secondary cursor-wait' : 'bg-white text-black hover:bg-white/90 active:scale-[0.98]'} disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-text-muted`}
                >
                    {isRolling
                        ? <><RotateCcw className="animate-spin" size={16} /> {t('dice.rolling')}</>
                        : <>
                            {t('dice.roll')}
                            {summary && <span className="truncate font-mono text-xs font-normal opacity-60">{summary}</span>}
                          </>}
                </button>
            </div>

            {history.length > 0 && (
                <div className="min-h-0 overflow-y-auto scrollbar-thin border-t border-glass-border px-2 py-2">
                    <div className="px-2 pb-1 text-xs text-text-muted">{t('dice.history')}</div>
                    <ul>
                        {history.map(h => (
                            <li key={h.id}>
                                <button
                                    onClick={() => reroll(h)}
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
