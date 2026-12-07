import React from 'react';
import { Square, Eraser } from 'lucide-react';
import { useTranslation } from '../../../i18n';
import { TipButton, ToolbarDivider } from './ToolbarParts';

const ActionButton = ({ icon, label, tip, onClick, disabled }) => {
    const Icon = icon;
    return (
        <TipButton
            onClick={onClick}
            disabled={disabled}
            tip={tip}
            className="flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] text-text-secondary transition-colors hover:bg-white/5 hover:text-text-main disabled:pointer-events-none disabled:opacity-40"
        >
            <Icon size={16} />
            {label}
        </TipButton>
    );
};

// Barra contextual do modo de névoa: ações sobre a névoa da cena inteira. Cobrir
// e remover podem ser desfeitos com Ctrl+Z.
const FogToolbar = ({ count, canCover, onCoverMap, onClearAll }) => {
    const t = useTranslation();
    return (
        <div className="flex items-center gap-1">
            <ActionButton icon={Square} label={t('fog.coverMap')} tip={canCover ? t('fog.coverMapTip') : t('fog.coverMapNeedsMap')} onClick={onCoverMap} disabled={!canCover} />
            <ToolbarDivider />
            <ActionButton icon={Eraser} label={t('fog.clearAll')} tip={t('fog.clearAllTip')} onClick={onClearAll} disabled={!count} />
            <span className="px-2 font-mono text-xs tabular-nums text-text-muted">{t('fog.count', { count })}</span>
        </div>
    );
};

export default FogToolbar;
