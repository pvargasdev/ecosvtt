import React from 'react';
import { useTranslation } from '../../i18n';
import HintBar from '../ui/HintBar';

// Dicas contextuais do modo de iluminação: mudam com a ferramenta e com o que está
// selecionado. Numa cena sem luzes nem paredes, a dica diz por onde começar.
const LightingHints = ({ tool, selection, visible, isEmpty, panelOpen }) => {
    const t = useTranslation();
    let hint = tool;
    const editsWalls = tool === 'select' || tool === 'wall';
    if (tool === 'select' && isEmpty && !selection) hint = 'empty';
    if (editsWalls && selection?.kind === 'segment') hint = 'segmentSelected';
    if (editsWalls && selection?.kind === 'vertex') hint = 'vertexSelected';
    if (tool === 'select' && (selection?.kind === 'token' || selection?.kind === 'tokenLight')) hint = 'tokenSelected';
    if (tool === 'select' && selection?.kind === 'light') hint = 'lightSelected';
    return <HintBar text={t(`lighting.hints.${hint}`)} visible={visible} avoidRightPanel={panelOpen} />;
};

export default LightingHints;
