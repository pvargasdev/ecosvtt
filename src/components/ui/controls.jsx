import React, { useContext } from 'react';
import { X } from 'lucide-react';
import { WindowDragContext } from './windowDrag';

// Controles compartilhados por janelas e painéis, para cada tipo de controle ter uma
// única aparência no app. A cor só aparece onde o modo ativo pede (`accent`).

const NEUTRAL_ON = '#ededee';

// Trilho + bolinha do interruptor. Anima com transform, não com left.
export const Knob = ({ checked, accent = NEUTRAL_ON }) => (
    <span
        className="relative inline-block h-4 w-7 shrink-0 rounded-full transition-colors"
        style={{ background: checked ? accent : 'rgba(255,255,255,0.14)' }}
    >
        <span
            className="absolute left-0.5 top-0.5 h-3 w-3 rounded-full transition-transform"
            style={{ background: checked ? '#0d0d0f' : NEUTRAL_ON, transform: checked ? 'translateX(12px)' : 'none' }}
        />
    </span>
);

// Rótulo de campo: frase normal, discreto.
export const FieldLabel = ({ children, value }) => (
    <div className="mb-2 flex items-center justify-between text-xs text-text-secondary">
        <span>{children}</span>
        {value !== undefined && <span className="font-mono tabular-nums text-text-main">{value}</span>}
    </div>
);

export const Slider = ({ label, value, display, min, max, step = 1, onChange }) => (
    <div>
        <FieldLabel value={display}>{label}</FieldLabel>
        <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} className="w-full" />
    </div>
);

export const Toggle = ({ label, checked, onChange, accent }) => (
    <button
        onClick={() => onChange(!checked)}
        aria-pressed={checked}
        className="flex w-full items-center justify-between rounded-md text-xs text-text-secondary transition-colors hover:text-text-main"
    >
        {label}
        <Knob checked={checked} accent={accent} />
    </button>
);

// Paleta de cores (pincel, luz, pin): círculos de 24px, anel na cor escolhida.
export const Swatches = ({ colors, value, onChange, custom = true, customTitle }) => {
    const current = (value || '').toLowerCase();
    const isPreset = colors.some(c => c.hex.toLowerCase() === current);
    return (
        <div className="flex flex-wrap items-center gap-2">
            {colors.map(c => (
                <button
                    key={c.hex}
                    onClick={() => onChange(c.hex)}
                    title={c.label}
                    aria-pressed={current === c.hex.toLowerCase()}
                    className={`h-6 w-6 rounded-full border border-white/15 transition-shadow ${current === c.hex.toLowerCase() ? 'ring-2 ring-white ring-offset-2 ring-offset-surface' : 'hover:border-white/40'}`}
                    style={{ background: c.hex }}
                />
            ))}
            {custom && (
                <label
                    title={customTitle}
                    className={`relative flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-white/30 text-xs text-text-secondary ${!isPreset ? 'ring-2 ring-white ring-offset-2 ring-offset-surface' : ''}`}
                    style={{ background: isPreset ? 'transparent' : value }}
                >
                    <input type="color" value={value || '#ffffff'} onChange={e => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
                    {isPreset && <span className="pointer-events-none">+</span>}
                </label>
            )}
        </div>
    );
};

// Seletor de poucas opções dentro de painéis (ex.: Pontual / Holofote).
export const Segmented = ({ items, value, onChange }) => (
    <div className="grid gap-1 rounded-lg bg-white/5 p-1" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map(({ id, label, icon }) => {
            const Icon = icon;
            const active = id === value;
            return (
                <button
                    key={id}
                    onClick={() => onChange(id)}
                    aria-pressed={active}
                    className={`flex h-7 items-center justify-center gap-2 rounded-md text-xs transition-colors ${active ? 'bg-white/10 text-text-main' : 'text-text-muted hover:text-text-main'}`}
                >
                    {Icon && <Icon size={14} />}
                    {label}
                </button>
            );
        })}
    </div>
);

// Botão só de ícone (ações no cabeçalho das janelas).
export const IconButton = ({ icon, label, onClick, danger, active, disabled, className = '' }) => {
    const Icon = icon;
    return (
        <button
            onClick={onClick}
            disabled={disabled}
            title={label}
            aria-label={label}
            className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors disabled:pointer-events-none disabled:opacity-30 ${active ? 'bg-white/10 text-text-main' : danger ? 'text-text-muted hover:bg-red-500/15 hover:text-red-400' : 'text-text-muted hover:bg-white/10 hover:text-text-main'} ${className}`}
        >
            <Icon size={16} />
        </button>
    );
};

// Cabeçalho comum das janelas flutuantes (ver WINDOW_CLASS em styles.js).
export const WindowHeader = ({ icon, title, meta, children, onClose, closeLabel }) => {
    const Icon = icon;
    // Dentro de uma janela arrastável, o cabeçalho é a alça de arrastar.
    const drag = useContext(WindowDragContext);
    return (
        <div {...(drag || {})} className={`flex h-12 shrink-0 items-center gap-2 border-b border-glass-border px-4 ${drag ? 'cursor-grab select-none active:cursor-grabbing' : ''}`}>
            {Icon && <Icon size={16} className="shrink-0 text-text-secondary" />}
            <h3 className="truncate text-sm font-medium text-text-main">{title}</h3>
            {meta && <span className="ml-1 truncate text-xs text-text-muted">{meta}</span>}
            <div className="ml-auto flex items-center gap-1">
                {children}
                {onClose && <IconButton icon={X} label={closeLabel} onClick={onClose} />}
            </div>
        </div>
    );
};
