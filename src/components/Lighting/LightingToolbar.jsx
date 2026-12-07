import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BrickWall, Flashlight, Sun, Eye, Contrast, Plus, X, Check, CircleUserRound } from 'lucide-react';
import { Switch, ToolbarButton, ToolbarDivider, TipButton } from '../VTT/Toolbar/ToolbarParts';
import { useTranslation } from '../../i18n';
import { AMBIENT_PRESETS } from '../../lighting/model';
import { MODE_ACCENTS } from '../VTT/Toolbar/theme';
import { WindowHeader, Slider, FieldLabel } from '../ui/controls';
import { WINDOW_CLASS } from '../ui/styles';

const LIGHT_ACCENT = MODE_ACCENTS.lighting;

const LIGHT_TYPES = [
    { id: 'point', icon: Sun, labelKey: 'lighting.tools.point', descKey: 'lighting.add.pointDesc', shortcut: 'L' },
    { id: 'spot', icon: Flashlight, labelKey: 'lighting.tools.spot', descKey: 'lighting.add.spotDesc', shortcut: 'H' }
];

// Posição de um popover abaixo da barra contextual (mesma distância usada entre as
// barras e as janelas), alinhado ao botão que o abriu.
const POPOVER_GAP = 16;
const popoverPosition = (el, width) => {
    const rect = el.getBoundingClientRect();
    const bar = el.closest('[data-context-bar]')?.getBoundingClientRect() || rect;
    return { top: bar.bottom + POPOVER_GAP, left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) };
};

// Popover preso a um botão da barra: fecha ao clicar fora dele e do botão.
const Popover = ({ anchorRef, position, width, onClose, children }) => {
    const panelRef = useRef(null);
    useEffect(() => {
        const onDown = (e) => {
            if (anchorRef.current?.contains(e.target) || panelRef.current?.contains(e.target)) return;
            onClose();
        };
        document.addEventListener('mousedown', onDown);
        return () => document.removeEventListener('mousedown', onDown);
    }, [anchorRef, onClose]);

    return createPortal(
        <div
            ref={panelRef}
            data-ecos-window="true"
            data-ecos-ui="true"
            onMouseDown={e => e.stopPropagation()}
            onWheel={e => e.stopPropagation()}
            style={{ position: 'fixed', top: position.top, left: position.left, width }}
            className={`z-[60] overflow-hidden ${WINDOW_CLASS}`}
        >
            {children}
        </div>,
        document.body
    );
};

// Iluminação base: atalhos, intensidade e cor.
const AmbientPopover = ({ anchorRef, position, lighting, setLighting, onClose }) => {
    const t = useTranslation();
    const level = Math.round(lighting.ambientLevel * 100);

    return (
        <Popover anchorRef={anchorRef} position={position} width={288} onClose={onClose}>
            <WindowHeader icon={Contrast} title={t('lighting.ambientTitle')} onClose={onClose} closeLabel={t('common.close')} />
            <div className="space-y-4 p-4">
                <div className="grid grid-cols-4 gap-1">
                    {AMBIENT_PRESETS.map(p => {
                        const active = Math.abs(lighting.ambientLevel - p.level) < 0.01 && lighting.ambientColor.toLowerCase() === p.color;
                        return (
                            <button
                                key={p.key}
                                onClick={() => setLighting(l => ({ ...l, ambientLevel: p.level, ambientColor: p.color }))}
                                aria-pressed={active}
                                className={`flex flex-col items-center gap-2 rounded-lg py-2 text-xs transition-colors ${active ? 'bg-white/10 text-text-main' : 'text-text-muted hover:bg-white/5 hover:text-text-main'}`}
                            >
                                <span className="h-4 w-4 rounded-full border border-white/20" style={{ background: p.color, opacity: 0.25 + p.level * 0.75 }} />
                                {t(`lighting.presets.${p.key}`)}
                            </button>
                        );
                    })}
                </div>
                <Slider label={t('lighting.ambientLevel')} value={level} display={`${level}%`} min={0} max={100} onChange={v => setLighting(l => ({ ...l, ambientLevel: v / 100 }))} />
                <label className="flex cursor-pointer items-center justify-between">
                    <FieldLabel>{t('lighting.ambientColor')}</FieldLabel>
                    <span className="relative h-6 w-6 overflow-hidden rounded-full border border-white/20" style={{ background: lighting.ambientColor }}>
                        <input type="color" value={lighting.ambientColor} onChange={e => setLighting(l => ({ ...l, ambientColor: e.target.value }))} className="absolute inset-0 cursor-pointer opacity-0" />
                    </span>
                </label>
            </div>
        </Popover>
    );
};

// Escolha do tipo de luz a adicionar. Depois de escolher, o cursor entra no modo de
// posicionamento (clique no mapa = luz solta; clique num token = luz presa ao token).
const AddLightPopover = ({ anchorRef, position, onPick, onClose }) => {
    const t = useTranslation();
    return (
        <Popover anchorRef={anchorRef} position={position} width={288} onClose={onClose}>
            <div className="space-y-1 p-2">
                {LIGHT_TYPES.map(({ id, icon, labelKey, descKey, shortcut }) => {
                    const Icon = icon;
                    return (
                        <button key={id} onClick={() => onPick(id)} className="flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-white/5">
                            <Icon size={16} className="mt-0.5 shrink-0 text-text-secondary" />
                            <span className="flex-1">
                                <span className="flex items-center justify-between text-sm text-text-main">
                                    {t(labelKey)}
                                    <kbd className="rounded border border-white/15 bg-white/5 px-1 font-mono text-[11px] text-text-muted">{shortcut}</kbd>
                                </span>
                                <span className="mt-1 block text-xs leading-snug text-text-muted">{t(descKey)}</span>
                            </span>
                        </button>
                    );
                })}
            </div>
        </Popover>
    );
};

// Luzes do token selecionado: cada tipo é uma vaga. Vaga vazia = adicionar;
// ocupada = abrir as configurações daquela luz.
const TokenLightSlots = ({ token, activeType, onSlot }) => {
    const t = useTranslation();
    return (
        <div className="flex items-center gap-1 pl-1">
            <CircleUserRound size={16} className="text-text-muted" />
            <span className="mr-1 text-[13px] text-text-secondary">{t('lighting.token.selected')}</span>
            {LIGHT_TYPES.map(({ id, icon, labelKey }) => {
                const Icon = icon;
                const attached = !!token.lights?.[id];
                const active = activeType === id;
                return (
                    <TipButton
                        key={id}
                        onClick={() => onSlot(id)}
                        aria-pressed={active}
                        tip={attached ? t('lighting.token.editLight', { light: t(labelKey) }) : t('lighting.token.addLight', { light: t(labelKey) })}
                        className={`flex h-7 items-center gap-1 rounded-md px-2 transition-colors ${
                            active ? 'bg-white/10 text-text-main'
                                : attached ? 'text-text-main hover:bg-white/5'
                                    : 'border border-dashed border-white/15 text-text-muted hover:border-white/30 hover:text-text-main'
                        }`}
                    >
                        <Icon size={16} />
                        {attached ? <Check size={12} /> : <Plus size={12} />}
                    </TipButton>
                );
            })}
        </div>
    );
};

// Conteúdo da barra contextual do modo de iluminação.
const LightingToolbar = ({
    lighting, setLighting, tool, setTool, previewAsPlayer, setPreviewAsPlayer,
    selectedToken, activeTokenLightType, onTokenLightSlot, selectionKey, onPopoverOpen
}) => {
    const t = useTranslation();
    const [popover, setPopover] = useState(null); // { kind: 'ambient' | 'add', top, left }
    const ambientRef = useRef(null);
    const addRef = useRef(null);
    const enabled = lighting.enabled;
    // Fora da edição normal, a barra mostra o que está sendo criado (parede ou luz).
    const placing = tool === 'wall'
        ? { icon: BrickWall, text: t('lighting.add.drawingWalls') }
        : LIGHT_TYPES.filter(l => l.id === tool).map(l => ({ icon: l.icon, text: t('lighting.add.placing', { light: t(l.labelKey) }) }))[0];

    // Popovers e o painel do item selecionado ocupam o mesmo canto da tela, então nunca
    // ficam abertos juntos: abrir um popover limpa a seleção, e selecionar algo fecha
    // o popover (comparação durante a renderização, sem efeito).
    const [seenSelection, setSeenSelection] = useState(selectionKey);
    if (seenSelection !== selectionKey) {
        setSeenSelection(selectionKey);
        if (selectionKey && popover) setPopover(null);
    }

    const togglePopover = (kind, ref, width) => {
        if (popover?.kind === kind) { setPopover(null); return; }
        onPopoverOpen?.();
        setPopover({ kind, ...popoverPosition(ref.current, width) });
    };
    const closePopover = useCallback(() => setPopover(null), []);

    const PlacingIcon = placing?.icon;

    return (
        <div className="flex items-center gap-1">
            <Switch
                checked={enabled}
                onChange={(v) => setLighting(l => ({ ...l, enabled: v }))}
                label={enabled ? t('lighting.on') : t('lighting.off')}
                accent={LIGHT_ACCENT}
                title={enabled ? t('lighting.disableTitle') : t('lighting.enableTitle')}
            />

            {!enabled ? (
                <>
                    <ToolbarDivider />
                    <span className="max-w-[280px] truncate px-2 text-xs text-text-muted">{t('lighting.offHint')}</span>
                </>
            ) : (
                <>
                    <ToolbarDivider />
                    {placing ? (
                        // Criando algo: mostra o quê e um jeito óbvio de parar (Esc ou X).
                        <div className="flex h-8 items-center gap-2 rounded-lg pl-2 pr-1 text-[13px]" style={{ color: LIGHT_ACCENT, background: `${LIGHT_ACCENT}1a` }}>
                            <PlacingIcon size={16} />
                            <span className="whitespace-nowrap">{placing.text}</span>
                            <TipButton onClick={() => setTool('select')} tip={t('common.done')} shortcut="Esc" className="flex h-6 w-6 items-center justify-center rounded-md text-text-secondary hover:bg-black/30 hover:text-text-main">
                                <X size={14} />
                            </TipButton>
                        </div>
                    ) : (
                        <>
                            <TipButton
                                onClick={() => { onPopoverOpen?.(); setPopover(null); setTool('wall'); }}
                                tip={t('lighting.add.wallTitle')}
                                shortcut="W"
                                className="flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] text-text-secondary transition-colors hover:bg-white/5 hover:text-text-main"
                            >
                                <BrickWall size={16} />
                                {t('lighting.add.wall')}
                            </TipButton>
                            <div ref={addRef}>
                                <TipButton
                                    onClick={() => togglePopover('add', addRef, 288)}
                                    aria-pressed={popover?.kind === 'add'}
                                    tip={popover?.kind === 'add' ? null : t('lighting.add.title')}
                                    shortcut="L / H"
                                    className={`flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] transition-colors ${popover?.kind === 'add' ? 'bg-white/10 text-text-main' : 'text-text-secondary hover:bg-white/5 hover:text-text-main'}`}
                                >
                                    <Plus size={16} />
                                    {t('lighting.add.button')}
                                </TipButton>
                            </div>
                        </>
                    )}

                    {selectedToken && (
                        <>
                            <ToolbarDivider />
                            <TokenLightSlots token={selectedToken} activeType={activeTokenLightType} onSlot={onTokenLightSlot} />
                        </>
                    )}

                    <ToolbarDivider />
                    <div ref={ambientRef}>
                        <TipButton
                            onClick={() => togglePopover('ambient', ambientRef, 288)}
                            aria-pressed={popover?.kind === 'ambient'}
                            tip={popover?.kind === 'ambient' ? null : t('lighting.ambientTitle')}
                            className={`flex h-8 items-center gap-2 rounded-lg px-2 transition-colors ${popover?.kind === 'ambient' ? 'bg-white/10 text-text-main' : 'text-text-secondary hover:bg-white/5 hover:text-text-main'}`}
                        >
                            <Contrast size={16} />
                            <span className="text-[13px]">{t('lighting.ambientShort')}</span>
                            <span className="font-mono text-xs tabular-nums text-text-main">{Math.round(lighting.ambientLevel * 100)}%</span>
                            <span className="h-3 w-3 rounded-full border border-white/30" style={{ background: lighting.ambientColor }} />
                        </TipButton>
                    </div>

                    <ToolbarButton
                        icon={Eye}
                        label={previewAsPlayer ? t('lighting.previewOn') : t('lighting.previewAsPlayer')}
                        active={previewAsPlayer}
                        onClick={() => setPreviewAsPlayer(p => !p)}
                        tooltipAlign="right"
                    />
                </>
            )}

            {popover?.kind === 'ambient' && enabled && (
                <AmbientPopover anchorRef={ambientRef} position={popover} lighting={lighting} setLighting={setLighting} onClose={closePopover} />
            )}
            {popover?.kind === 'add' && enabled && (
                <AddLightPopover anchorRef={addRef} position={popover} onPick={(type) => { setPopover(null); setTool(type); }} onClose={closePopover} />
            )}
        </div>
    );
};

export default LightingToolbar;
