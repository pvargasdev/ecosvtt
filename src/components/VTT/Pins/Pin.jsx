import React, { useState } from 'react';
import { useTranslation } from '../../../i18n';
import { useGame } from '../../../context/GameContext';
import { ArrowRight, EyeOff } from 'lucide-react';
import { getPinIcon } from './pinIcons';

const Pin = ({ data, viewScale, onMouseDown, onDoubleClick, isGM, isSelected, isGhost = false, interactive = true }) => {
    const { setActiveScene, activeAdventure } = useGame();
    const [isHovered, setIsHovered] = useState(false);
    const t = useTranslation();

    const linkedScene = data.linkedSceneId ? activeAdventure?.scenes?.find(s => s.id === data.linkedSceneId) : null;
    const inverseScale = Math.max(0.5, 1 / (viewScale || 1)); 

    let baseZ;
    if (isGM) { 
        baseZ = 18;
    } else {    
        baseZ = 12;
    }
    
    const zIndex = isHovered ? 1000 : (isSelected ? baseZ + 10 : baseZ);

    const handleLinkClick = (e) => {
        e.stopPropagation();
        if (data.linkedSceneId) {
            setActiveScene(data.linkedSceneId);
        }
    };

    const showTooltip = isHovered && !isSelected && !isGhost;

    const ghostStyles = isGhost ? {
        animation: 'ghost-fade-simple 1.5s ease-out forwards',
        pointerEvents: 'none',
    } : {};

    return (
        <>
            {isGhost && (
                <style>{`
                    @keyframes ghost-fade-simple {
                        from { 
                            opacity: 0.7; 
                        }
                        to { 
                            opacity: 0; 
                        }
                    }
                `}</style>
            )}

            <div
                className="absolute flex flex-col items-center group"
                style={{
                    left: data.x,
                    top: data.y,
                    transform: `translate(-50%, -100%) scale(${inverseScale})`,
                    cursor: isGhost ? 'default' : 'pointer',
                    zIndex: zIndex,
                    ...ghostStyles,
                    ...(data.gmOnly && !isGM ? { opacity: 0.6 } : {}),
                    ...(interactive ? {} : { pointerEvents: 'none' })
                }}
                onMouseDown={(e) => { 
                    if (isGhost) return;
                    if (e.button === 1) return;
                    e.stopPropagation();
                    onMouseDown(e, data.id);
                }}
                onDoubleClick={(e) => { 
                    if (isGhost) return;
                    e.stopPropagation();
                    onDoubleClick(data);
                }}
                onMouseEnter={() => !isGhost && setIsHovered(true)}
                onMouseLeave={() => !isGhost && setIsHovered(false)}
            >
                {/* tamanho do pin (p-1.5) */}
                <div 
                    className={`relative p-1.5 rounded-full shadow-lg border-2 transition-transform ${
                        isSelected 
                        ? 'ring-2 ring-white' 
                        : ''
                    } ${isGhost ? '' : 'opacity-90'}`}
                    style={{
                        backgroundColor: isGhost ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0,0,0,1)',
                        borderColor: isGhost ? 'rgba(255, 255, 255, 0.3)' : (data.color || '#fff'),
                        color: isGhost ? 'white' : (data.color || '#fff'),
                        boxShadow: isGhost ? '0 0 15px rgba(255,255,255,0.2)' : undefined,
                        backdropFilter: isGhost ? 'blur(2px)' : undefined
                    }}
                >
                    {React.createElement(getPinIcon(data.icon), { size: 18 })}
                    {data.gmOnly && !isGhost && (
                        <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-glass-border bg-raised text-text-secondary" title={t('pins.gmOnly')}>
                            <EyeOff size={10} />
                        </span>
                    )}
                </div>

                {data.showLabel && data.title && !showTooltip && (
                    <span className="pointer-events-none absolute top-full mt-1 max-w-[180px] truncate whitespace-nowrap rounded-md bg-black/70 px-2 py-0.5 text-xs text-text-main">
                        {data.title}
                    </span>
                )}

                {showTooltip && (
                    <div 
                        className="absolute bottom-full pb-2 w-48 animate-in fade-in slide-in-from-bottom-2 cursor-default"
                        style={{ zIndex: 100 }}
                        onMouseDown={(e) => {
                            if (e.button === 1) return;
                            e.stopPropagation();
                        }}
                    >
                        <div className="bg-raised border border-glass-border p-3 rounded-lg shadow-2xl text-left">
                            <h4 className="text-sm font-medium text-text-main">{data.title}</h4>
                            {data.description && (
                                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-text-secondary">{data.description}</p>
                            )}
                            
                            {linkedScene && (
                                <button 
                                    onClick={handleLinkClick}
                                    className="mt-1 flex w-full items-center justify-between gap-2 rounded-md bg-white/10 px-2 py-1.5 text-xs text-text-main transition-colors hover:bg-white/15"
                                >
                                    <span className="truncate">{t('pins.goTo', { scene: linkedScene.name })}</span>
                                    <ArrowRight size={12} className="shrink-0" />
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </>
    );
};

export default Pin;