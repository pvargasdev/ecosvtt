import React from 'react';
import { Eraser, Square, Lasso, Eye, EyeOff, Trash2 } from 'lucide-react';
import { useTranslation } from '../../../i18n';
import { SegmentedControl, ToolbarDivider, ActionButton } from './ToolbarParts';
import { MODE_ACCENTS } from './theme';

// Barra contextual do modo de névoa: forma da área nova, ações sobre as áreas
// selecionadas e sobre a névoa da cena inteira (tudo pode ser desfeito com Ctrl+Z).
const FogToolbar = ({ shape, setShape, selectedCount, selectionRevealed, onToggleReveal, onDeleteSelected, count, onClearAll }) => {
    const t = useTranslation();
    return (
        <div className="flex items-center gap-1">
            <SegmentedControl
                value={shape}
                onChange={setShape}
                showAllLabels
                items={[
                    { id: 'rect', icon: Square, label: t('fog.shapeRect'), hint: t('fog.shapeRectTip'), shortcut: 'F', accent: MODE_ACCENTS.fog },
                    { id: 'free', icon: Lasso, label: t('fog.shapeFree'), hint: t('fog.shapeFreeTip'), shortcut: 'F', accent: MODE_ACCENTS.fog }
                ]}
            />
            <ToolbarDivider />
            {selectedCount > 0 ? (
                <>
                    <span className="px-2 text-[13px] text-text-secondary">{t('fog.selected', { count: selectedCount })}</span>
                    <ActionButton
                        icon={selectionRevealed ? EyeOff : Eye}
                        label={selectionRevealed ? t('fog.cover') : t('fog.reveal')}
                        tip={selectionRevealed ? t('fog.coverTip') : t('fog.revealTip')}
                        shortcut="R"
                        onClick={onToggleReveal}
                    />
                    <ActionButton icon={Trash2} label={t('common.delete')} shortcut="Delete" onClick={onDeleteSelected} danger />
                </>
            ) : (
                <>
                    <ActionButton icon={Eraser} label={t('fog.clearAll')} tip={t('fog.clearAllTip')} onClick={onClearAll} disabled={!count} danger />
                    <span className="px-2 font-mono text-xs tabular-nums text-text-muted">{t('fog.count', { count })}</span>
                </>
            )}
        </div>
    );
};

export default FogToolbar;
