import React from 'react';
import { Brush, Eraser, Trash2 } from 'lucide-react';
import { useTranslation } from '../../../i18n';
import { SegmentedControl, ToolbarDivider, ActionButton } from './ToolbarParts';
import { MODE_ACCENTS } from './theme';
import { Swatches } from '../../ui/controls';

// Conteúdo da barra contextual do modo de desenho.
const DrawingToolbar = ({ activeTool, setActiveTool, brushColor, setBrushColor, brushSize, setBrushSize, setIsResizingBrush, colors, canClear, onClear }) => {
    const t = useTranslation();
    const isBrush = activeTool === 'brush';

    return (
        <div className="flex items-center gap-1">
            <SegmentedControl
                value={activeTool}
                onChange={setActiveTool}
                showAllLabels
                items={[
                    { id: 'brush', icon: Brush, label: t('toolbar.brush'), accent: MODE_ACCENTS.draw },
                    { id: 'eraser', icon: Eraser, label: t('toolbar.eraser'), accent: MODE_ACCENTS.draw }
                ]}
            />

            {isBrush && (
                <>
                    <ToolbarDivider />
                    <div className="px-2">
                        <Swatches colors={colors} value={brushColor} onChange={setBrushColor} customTitle={t('toolbar.customColor')} />
                    </div>
                </>
            )}

            <ToolbarDivider />
            <div className="flex items-center gap-3 px-2">
                <span className="text-xs text-text-secondary">{t('toolbar.size')}</span>
                <input
                    type="range" min="2" max="150" step="2"
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    onMouseDown={() => setIsResizingBrush(true)}
                    onMouseUp={() => setIsResizingBrush(false)}
                    onTouchStart={() => setIsResizingBrush(true)}
                    onTouchEnd={() => setIsResizingBrush(false)}
                    className="w-36"
                />
                <span className="w-12 text-right font-mono text-xs tabular-nums text-text-main">{brushSize} px</span>
            </div>

            <ToolbarDivider />
            <ActionButton icon={Trash2} label={t('draw.clearAll')} tip={t('draw.clearAllTip')} onClick={onClear} disabled={!canClear} danger />
        </div>
    );
};

export default DrawingToolbar;
