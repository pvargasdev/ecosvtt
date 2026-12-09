import React, { useState } from 'react';
import { useGame } from '../../../context/GameContext';
import { useTranslation } from '../../../i18n';
import { WindowHeader, FieldLabel, Swatches, Toggle } from '../../ui/controls';
import { WINDOW_CLASS } from '../../ui/styles';
import { PIN_ICONS, PIN_COLORS, getPinIcon } from './pinIcons';
import { Trash2 } from 'lucide-react';

const INPUT = 'w-full rounded-lg border border-glass-border bg-black/30 px-3 py-2 text-sm text-text-main outline-none transition-colors placeholder:text-text-muted focus:border-white/25';

// Criação e edição de pins. Enter no título salva, Esc fecha.
const PinModal = ({ initialData, position, onSave, onDelete, onClose }) => {
    const { activeAdventure } = useGame();
    const t = useTranslation();

    const [form, setForm] = useState({
        title: initialData?.title || '',
        description: initialData?.description || '',
        icon: initialData?.icon || 'MapPin',
        color: initialData?.color || '#ffffff',
        linkedSceneId: initialData?.linkedSceneId || '',
        showLabel: !!initialData?.showLabel,
        gmOnly: !!initialData?.gmOnly,
        x: initialData ? initialData.x : position.x,
        y: initialData ? initialData.y : position.y,
        id: initialData?.id || null
    });
    const set = (changes) => setForm(f => ({ ...f, ...changes }));
    const isEditing = !!form.id;
    const scenes = (activeAdventure?.scenes || []).filter(s => s.type !== 'folder');
    const previewIcon = (size) => React.createElement(getPinIcon(form.icon), { size });

    const save = () => {
        onSave({ ...form, title: form.title.trim() || t('pins.newPin') });
        onClose();
    };

    return (
        <div
            className="absolute inset-0 z-[60] flex items-center justify-center bg-black/50 pointer-events-auto animate-in fade-in duration-150"
            onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
            onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}
        >
            <div className={`flex w-full max-w-sm flex-col ${WINDOW_CLASS}`} role="dialog" aria-label={isEditing ? t('pins.editPin') : t('pins.newPin')}>
                <WindowHeader icon={getPinIcon(form.icon)} title={isEditing ? t('pins.editPin') : t('pins.newPin')} onClose={onClose} closeLabel={t('common.cancel')} />

                <div className="space-y-4 p-4">
                    <div className="flex items-start gap-3">
                        <span
                            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 bg-black"
                            style={{ borderColor: form.color, color: form.color }}
                        >
                            {previewIcon(16)}
                        </span>
                        <input
                            autoFocus
                            placeholder={t('pins.newPin')}
                            className={INPUT}
                            value={form.title}
                            onChange={e => set({ title: e.target.value })}
                            onKeyDown={e => { if (e.key === 'Enter') save(); }}
                        />
                    </div>

                    <div>
                        <FieldLabel>{t('pins.description')}</FieldLabel>
                        <textarea
                            rows={3}
                            className={`${INPUT} resize-none`}
                            value={form.description}
                            onChange={e => set({ description: e.target.value })}
                        />
                    </div>

                    <div>
                        <FieldLabel>{t('pins.icon')}</FieldLabel>
                        <div className="grid grid-cols-8 gap-1">
                            {PIN_ICONS.map(({ name, Icon: icon, labelKey }) => (
                                <button
                                    key={name}
                                    onClick={() => set({ icon: name })}
                                    title={t(labelKey)}
                                    aria-pressed={form.icon === name}
                                    className={`flex h-8 items-center justify-center rounded-md transition-colors ${form.icon === name ? 'bg-white/15 text-text-main' : 'text-text-muted hover:bg-white/5 hover:text-text-main'}`}
                                >
                                    {React.createElement(icon, { size: 16 })}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div>
                        <FieldLabel>{t('pins.color')}</FieldLabel>
                        <Swatches colors={PIN_COLORS.map(c => ({ hex: c.hex, label: t(c.labelKey) }))} value={form.color} onChange={v => set({ color: v })} customTitle={t('toolbar.customColor')} />
                    </div>

                    <div>
                        <FieldLabel>{t('pins.sceneLink')}</FieldLabel>
                        <select className={INPUT} value={form.linkedSceneId} onChange={e => set({ linkedSceneId: e.target.value })}>
                            <option value="">{t('pins.none')}</option>
                            {scenes.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                    </div>

                    <div className="space-y-3">
                        <Toggle label={t('pins.showLabel')} checked={form.showLabel} onChange={v => set({ showLabel: v })} />
                        <Toggle label={t('pins.gmOnly')} checked={form.gmOnly} onChange={v => set({ gmOnly: v })} />
                    </div>
                </div>

                <div className="flex items-center gap-2 border-t border-glass-border p-4">
                    {isEditing && onDelete && (
                        <button
                            onClick={() => { onDelete(form.id); onClose(); }}
                            className="flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-text-muted transition-colors hover:bg-red-500/15 hover:text-red-400"
                        >
                            <Trash2 size={14} /> {t('common.delete')}
                        </button>
                    )}
                    <button onClick={onClose} className="ml-auto h-9 rounded-lg px-3 text-sm text-text-secondary transition-colors hover:bg-white/5 hover:text-text-main">
                        {t('common.cancel')}
                    </button>
                    <button onClick={save} className="h-9 rounded-lg bg-white px-4 text-sm font-medium text-black transition-colors hover:bg-white/90">
                        {isEditing ? t('pins.saveChanges') : t('pins.createPin')}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PinModal;
