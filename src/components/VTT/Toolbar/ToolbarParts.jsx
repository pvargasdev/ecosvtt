import React from 'react';
import { useHoverTip } from './useHoverTip';
import { Knob } from '../../ui/controls';

// Peças visuais compartilhadas pela barra superior e pela barra contextual.
// Controles de 32px; a única cor é a do modo ativo (segmentado de modos, interruptor e
// borda da barra contextual). Botões de janela ativos usam só um passo de superfície.

export const ToolbarDivider = () => <div className="mx-1 h-5 w-px shrink-0 bg-white/10" />;

// Dica abaixo do botão (título + atalho). A visibilidade vem de useHoverTip (some ao clicar).
export const Tooltip = ({ label, shortcut, align = 'center', visible }) => {
    if (!label) return null;
    const pos = align === 'right' ? 'right-0' : align === 'left' ? 'left-0' : 'left-1/2 -translate-x-1/2';
    return (
        <span className={`pointer-events-none absolute top-full mt-2 ${pos} z-[70] flex items-center gap-2 whitespace-nowrap rounded-md border border-glass-border bg-raised px-2 py-1 text-xs font-normal text-text-main shadow-lg transition-[opacity,transform] duration-150 ${visible ? 'translate-y-0 opacity-100' : '-translate-y-1 opacity-0'}`}>
            {label}
            {shortcut && <kbd className="rounded border border-white/15 bg-white/5 px-1 font-mono text-[11px] text-text-secondary">{shortcut}</kbd>}
        </span>
    );
};

// Botão com dica, para casos que não se encaixam no ToolbarButton.
export const TipButton = ({ tip, shortcut, tipAlign, className, style, children, ...props }) => {
    const { visible, handlers } = useHoverTip();
    return (
        <button
            {...props}
            {...handlers}
            onMouseUp={e => e.currentTarget.blur()}
            className={`relative outline-none focus-visible:ring-1 focus-visible:ring-white/40 ${className || ''}`}
            style={style}
        >
            {children}
            <Tooltip label={tip} shortcut={shortcut} align={tipAlign} visible={visible} />
        </button>
    );
};

// Ação com ícone e rótulo nas barras contextuais (ex.: apagar tudo).
export const ActionButton = ({ icon, label, tip, shortcut, onClick, disabled, danger }) => {
    const Icon = icon;
    return (
        <TipButton
            onClick={onClick}
            disabled={disabled}
            tip={tip}
            shortcut={shortcut}
            className={`flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] text-text-secondary transition-colors disabled:pointer-events-none disabled:opacity-40 ${danger ? 'hover:bg-red-500/15 hover:text-red-400' : 'hover:bg-white/5 hover:text-text-main'}`}
        >
            <Icon size={16} />
            {label}
        </TipButton>
    );
};

// Botão de ícone padrão da barra.
export const ToolbarButton = ({ icon, label, shortcut, active = false, onClick, disabled, danger, tooltipAlign, children }) => {
    const Icon = icon;
    return (
        <TipButton
            onClick={onClick}
            disabled={disabled}
            aria-label={label}
            aria-pressed={active}
            tip={label}
            shortcut={shortcut}
            tipAlign={tooltipAlign}
            className={`flex h-8 min-w-8 items-center justify-center gap-2 rounded-lg px-2 transition-colors disabled:pointer-events-none disabled:opacity-30 ${
                active ? 'bg-white/10 text-text-main '
                    : danger ? 'text-text-muted hover:bg-red-500/15 hover:text-red-400'
                        : 'text-text-muted hover:bg-white/5 hover:text-text-main'
            }`}
        >
            {Icon && <Icon size={16} />}
            {children}
        </TipButton>
    );
};

const SegmentItem = ({ item, active, showLabel, onChange }) => {
    const Icon = item.icon;
    return (
        <TipButton
            onClick={() => onChange(item.id)}
            disabled={item.disabled}
            aria-pressed={active}
            aria-label={item.label}
            tip={showLabel ? (item.shortcut ? item.hint || item.label : null) : item.label}
            shortcut={item.shortcut}
            className={`flex h-7 items-center gap-2 rounded-md px-2 text-[13px] transition-colors disabled:pointer-events-none disabled:opacity-30 ${active ? '' : 'text-text-muted hover:bg-white/5 hover:text-text-main'}`}
            style={active ? { color: item.accent, background: `${item.accent}1a` } : undefined}
        >
            <Icon size={16} className="shrink-0" />
            {showLabel && <span className="whitespace-nowrap">{item.label}</span>}
        </TipButton>
    );
};

// Grupo segmentado: o item ativo mostra o rótulo; os outros só o ícone (com dica).
export const SegmentedControl = ({ items, value, onChange, showAllLabels = false }) => (
    <div className="flex items-center gap-0.5 rounded-lg bg-white/5 p-0.5">
        {items.map(item => {
            const active = item.id === value;
            return <SegmentItem key={item.id} item={item} active={active} showLabel={active || showAllLabels} onChange={onChange} />;
        })}
    </div>
);

// Interruptor com rótulo (liga/desliga), na cor do modo.
export const Switch = ({ checked, onChange, label, accent, title }) => (
    <TipButton
        onClick={() => onChange(!checked)}
        aria-pressed={checked}
        tip={title}
        tipAlign="left"
        className="flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] text-text-secondary transition-colors hover:bg-white/5 hover:text-text-main"
    >
        <Knob checked={checked} accent={accent} />
        <span>{label}</span>
    </TipButton>
);

// Barra contextual (abaixo da principal) com as ferramentas do modo atual. Não repete
// o nome do modo; a borda na cor do modo liga visualmente as duas barras.
export const ContextBar = ({ accent, children }) => (
    <div
        data-context-bar=""
        className="relative flex items-center gap-1 rounded-xl border bg-surface/95 p-1 shadow-lg backdrop-blur-sm animate-in fade-in slide-in-from-top-1 duration-150"
        style={{ borderColor: `${accent}40` }}
    >
        {children}
    </div>
);
