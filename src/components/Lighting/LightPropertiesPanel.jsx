import React from 'react';
import { Sun, Flashlight, Copy, Trash2, Power, Link2 } from 'lucide-react';
import { useTranslation } from '../../i18n';
import LightSettings from './LightSettings';
import { WindowHeader, IconButton, Segmented } from '../ui/controls';
import { WINDOW_CLASS, PANEL_TOP } from '../ui/styles';
import { useWindowDrag, WindowDragContext } from '../ui/windowDrag';

// Painel da luz selecionada (no mesmo padrão das outras janelas).
// Serve para luzes do mapa e para luzes presas a um token (`attached`): nessas o tipo
// é fixo (cada token tem uma vaga por tipo) e não há duplicar.
const LightPropertiesPanel = ({ light, onChange, onRemove, onDuplicate, onClose, attached = false, direction }) => {
    const t = useTranslation();
    const isSpot = light.type === 'spot';
    const drag = useWindowDrag('lightPanel');

    return (
        <div
            data-ecos-window="true"
            data-ecos-ui="true"
            className={`absolute ${PANEL_TOP} right-4 z-50 flex w-80 max-h-[calc(100vh-140px)] flex-col ${WINDOW_CLASS}`}
            style={drag.style}
            onMouseDown={e => e.stopPropagation()}
            onWheel={e => e.stopPropagation()}
        >
            <WindowDragContext.Provider value={drag.handle}>
            <WindowHeader icon={isSpot ? Flashlight : Sun} title={attached ? (isSpot ? t('lighting.spotLight') : t('lighting.pointLight')) : t('lighting.lightTitle')} onClose={onClose} closeLabel={t('common.close')}>
                <IconButton icon={Power} label={light.enabled ? t('lighting.turnOff') : t('lighting.turnOn')} active={light.enabled} onClick={() => onChange({ enabled: !light.enabled })} />
                {onDuplicate && <IconButton icon={Copy} label={t('common.duplicate')} onClick={onDuplicate} />}
                <IconButton icon={Trash2} label={attached ? t('lighting.token.detach') : t('common.delete')} onClick={onRemove} danger />
            </WindowHeader>

            <div className="space-y-4 overflow-y-auto p-4 scrollbar-thin">
                {attached ? (
                    <div className="flex items-start gap-2 rounded-lg bg-white/5 px-3 py-2 text-xs text-text-secondary">
                        <Link2 size={14} className="mt-0.5 shrink-0 text-text-muted" />
                        {isSpot ? t('lighting.token.spotAttachedHint') : t('lighting.token.pointAttachedHint')}
                    </div>
                ) : (
                    <Segmented
                        value={light.type}
                        onChange={type => onChange({ type })}
                        items={[
                            { id: 'point', label: t('lighting.point'), icon: Sun },
                            { id: 'spot', label: t('lighting.spot'), icon: Flashlight }
                        ]}
                    />
                )}

                <LightSettings light={light} update={onChange} direction={direction} />
            </div>
            </WindowDragContext.Provider>
        </div>
    );
};

export default LightPropertiesPanel;
