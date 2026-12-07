import React from 'react';

// Faixa de dicas no rodapé, usada pelos modos (névoa, desenho, iluminação) para as
// ferramentas serem descobertas sem manual. O texto separa itens com "|" e marca as
// ações com [colchetes]. Com um painel aberto à direita, a faixa ocupa só o espaço à
// esquerda dele, para não ficar por baixo.
const HintBar = ({ text, visible = true, avoidRightPanel = false }) => {
    if (!text) return null;
    const parts = text.split('|');
    return (
        <div
            className={`pointer-events-none absolute bottom-4 left-0 z-40 flex justify-center px-4 transition-[opacity,transform] duration-300 ${avoidRightPanel ? 'right-[352px]' : 'right-0'} ${visible ? 'opacity-100' : 'translate-y-4 opacity-0'}`}
        >
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl border border-glass-border bg-surface/95 px-4 py-2 text-xs text-text-muted backdrop-blur-sm">
                {parts.map((p, i) => (
                    <React.Fragment key={i}>
                        {i > 0 && <span className="h-1 w-1 rounded-full bg-white/20" />}
                        <span>
                            {p.trim().split(/(\[[^\]]+\])/).map((chunk, j) => (
                                chunk.startsWith('[') ? <b key={j} className="font-medium text-text-main">{chunk.slice(1, -1)}</b> : chunk
                            ))}
                        </span>
                    </React.Fragment>
                ))}
            </div>
        </div>
    );
};

export default HintBar;
