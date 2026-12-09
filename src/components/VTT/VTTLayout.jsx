import React, { useState, useRef, useEffect, useCallback, memo } from 'react';
import { WindowHeader, IconButton, FieldLabel, Slider, Toggle, Swatches } from '../ui/controls';
import { getGrid } from './grid';
import { WINDOW_CLASS, WINDOW_TOP } from '../ui/styles';
import { useGame } from '../../context/GameContext';
import { Music, Settings, Image as ImageIcon, ArrowLeft, Map, Plus, Trash2, X, ChevronDown, LogOut, Edit2, RotateCcw, Check, Search, Square, MousePointer, AlertTriangle, Folder, FolderPlus, CornerLeftUp, Copy, HelpCircle, Import, Speaker, Dices, MapPin, MapPinOff, File as FileIcon, PenTool, Eraser, Lightbulb, MousePointer2, CloudFog, Pencil, Hexagon, Grid3x3, Loader2, Minus } from 'lucide-react';
import { imageDB } from '../../context/db';
import SoundboardWindow from '../Soundboard/SoundboardWindow';
import HostControls from '../Network/HostControls';
import LightingToolbar from '../Lighting/LightingToolbar';
import FogToolbar from './Toolbar/FogToolbar';
import DrawingToolbar from './Toolbar/DrawingToolbar';
import { SegmentedControl, ToolbarButton, ToolbarDivider, TipButton, ContextBar } from './Toolbar/ToolbarParts';
import { MODE_ACCENTS } from './Toolbar/theme';
import { useNetwork } from '../../network';
import DiceWindow from '../DiceRoller/DiceWindow';
import { useTranslation } from '../../i18n';


let currentDraggingId = null;

// Janelas da barra superior: posição fixa (abaixo da barra, à direita).
const WindowWrapper = ({ children, className, containerRef }) => (
    <div
        ref={containerRef}
        data-ecos-window="true"
        data-ecos-ui="true"
        className={`pointer-events-auto cursor-default ${className}`}
        onMouseDown={e => e.stopPropagation()} 
        onClick={e => e.stopPropagation()} 
        onWheel={e => e.stopPropagation()}
        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onDrop={(e) => { e.preventDefault(); e.stopPropagation(); }}
    >
        {children}
    </div>
);

const SceneThumbnail = memo(({ imageId, thumbnailId }) => {
    const [src, setSrc] = useState(null);
    const [isVisible, setIsVisible] = useState(false);
    const containerRef = useRef(null);
    const activeId = thumbnailId || imageId;

    useEffect(() => {
        if (!activeId) return;

        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting) {
                setIsVisible(true);
                observer.disconnect();
            }
        }, {
            root: null,
            rootMargin: '100px',
            threshold: 0.1
        });

        if (containerRef.current) {
            observer.observe(containerRef.current);
        }

        return () => {
            if (observer) observer.disconnect();
        };
    }, [activeId]);

    useEffect(() => {
        if (!isVisible || !activeId) return;

        let isMounted = true;
        let objectUrl = null;

        const load = async () => {
            try {
                const blob = await imageDB.getImage(activeId);
                
                if (isMounted && blob) {
                    objectUrl = URL.createObjectURL(blob);
                    setSrc(objectUrl);
                } else if (isMounted && !blob && thumbnailId) {
                    const fallbackBlob = await imageDB.getImage(imageId);
                    if (isMounted && fallbackBlob) {
                        objectUrl = URL.createObjectURL(fallbackBlob);
                        setSrc(objectUrl);
                    }
                }
            } catch (error) {
                console.error("Erro ao carregar thumb", error);
            }
        };

        load();

        return () => {
            isMounted = false;
            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
            }
        };
    }, [isVisible, activeId, imageId, thumbnailId]);

    if (!activeId) {
        return (
            <div className="w-16 h-9 bg-black/50 rounded flex items-center justify-center border border-white/10 shrink-0">
                <HelpCircle size={14} className="text-text-muted opacity-50" />
            </div>
        );
    }

    return (
        <div 
            ref={containerRef}
            className="w-16 h-9 bg-black rounded overflow-hidden border border-glass-border shrink-0 relative"
        >
            {src ? (
                <img 
                    src={src} 
                    alt="Scene Preview" 
                    className="w-full h-full object-cover opacity-80 animate-in fade-in duration-500"
                />
            ) : (
                <div className="w-full h-full flex items-center justify-center bg-white/5">
                    {isVisible && <div className="w-3 h-3 border-2 border-glass-border border-t-neon-green rounded-full animate-spin"/>}
                </div>
            )}
        </div>
    );
});

const LibraryThumb = React.memo(({ token, onRename, onDelete, moveItem }) => {
    const [src, setSrc] = useState(null);
    const [isRenaming, setIsRenaming] = useState(false);
    const [renameVal, setRenameVal] = useState(token.name || "");
    const t = useTranslation();
    const [isConfirmingDelete, setIsConfirmingDelete] = useState(false); 
    
    const [isDragOver, setIsDragOver] = useState(false);
    const [isDragging, setIsDragging] = useState(false);

    useEffect(() => {
        let isMounted = true;
        let objectUrl = null;

        if (token.type === 'token') {
             if(token.imageId) {
                imageDB.getImage(token.imageId).then(blob => { 
                    if(blob && isMounted) {
                        objectUrl = URL.createObjectURL(blob);
                        setSrc(objectUrl); 
                    }
                });
            } else if (token.imageSrc) { 
                setSrc(token.imageSrc); 
            }
        }

        return () => { 
            isMounted = false; 
            if(objectUrl) URL.revokeObjectURL(objectUrl); 
        }
    }, [token.imageId, token.imageSrc, token.type]);

    const handleMouseLeave = () => {
        if (isConfirmingDelete) setIsConfirmingDelete(false);
    };

    const handleDragStart = (e) => {
        if (isRenaming || isConfirmingDelete) {
            e.preventDefault();
            return;
        }

        currentDraggingId = token.id;
        setIsDragging(true);
        
        const payload = { type: 'library_item', id: token.id };
        if (token.type === 'token') {
            e.dataTransfer.setData('application/json', JSON.stringify({ 
                ...payload, 
                type: 'library_token', 
                libraryId: token.id, 
                imageId: token.imageId, 
                imageSrc: token.imageSrc 
            }));
        } else {
             e.dataTransfer.setData('application/json', JSON.stringify(payload));
        }
        
        const unifiedPayload = {
            type: token.type === 'token' ? 'library_token' : 'library_folder', 
            libraryId: token.id,
            imageId: token.imageId,
            imageSrc: token.imageSrc
        };
        e.dataTransfer.setData('application/json', JSON.stringify(unifiedPayload));
    };

    const handleDragEnd = () => {
        currentDraggingId = null;
        setIsDragging(false);
        setIsDragOver(false);
    };

    const handleDragEnter = (e) => {
        e.preventDefault();
        e.stopPropagation();
        
        if (currentDraggingId === token.id) return;

        if (token.type === 'folder') {
            setIsDragOver(true);
        }
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        e.stopPropagation();
        
        if (e.currentTarget.contains(e.relatedTarget)) return;

        setIsDragOver(false);
    };

    const handleDropOnFolder = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false); 

        if (currentDraggingId === token.id) return;

        const dataString = e.dataTransfer.getData('application/json');
        if (!dataString) return;
        
        const data = JSON.parse(dataString);
        if (data.libraryId && data.libraryId !== token.id) {
            moveItem(data.libraryId, token.id);
        }
    };

    const renderActions = () => {
        if (isConfirmingDelete) {
            return (
                <div className="absolute top-1 right-1 flex gap-1 z-20 animate-in fade-in zoom-in duration-200">
                    <button 
                        onClick={(e) => { e.stopPropagation(); onDelete(token.id); }} 
                        className="p-1 bg-red-600 rounded text-white hover:bg-red-500 transition shadow-lg shadow-red-900/50"
                        title={t('common.confirmDelete')}
                    >
                        <Check size={10} strokeWidth={3}/>
                    </button>
                </div>
            );
        }

        return (
            <div className={`absolute top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10 ${isDragging ? 'hidden' : ''}`}>
                {token.type === 'folder' && (
                    <button onClick={(e) => { e.stopPropagation(); setIsRenaming(true); }} className="p-1 bg-black/60 rounded text-white hover:text-yellow-400 backdrop-blur-sm"><Edit2 size={10}/></button>
                )}
                <button onClick={(e) => { e.stopPropagation(); setIsConfirmingDelete(true); }} className="p-1 bg-red-600/80 rounded text-white hover:bg-red-600 backdrop-blur-sm"><Trash2 size={10}/></button>
            </div>
        );
    };

    const confirmOverlay = isConfirmingDelete ? (
        <div className="absolute inset-0 bg-red-900/30 border-2 border-red-500/50 rounded-xl pointer-events-none z-0" />
    ) : null;

    if (token.type === 'folder') {
        return (
            <div 
                draggable 
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                onDragEnter={handleDragEnter}
                onDragOver={(e) => { 
                    e.preventDefault(); 
                    if(currentDraggingId !== token.id) e.dataTransfer.dropEffect = "move"; 
                }}
                onDragLeave={handleDragLeave}
                onDrop={handleDropOnFolder}
                onMouseLeave={handleMouseLeave}
                onClick={() => !isRenaming && !isConfirmingDelete && token.onEnter()}
                className={`
                    aspect-square rounded-xl border transition-colors duration-200 
                    group relative flex flex-col items-center justify-center cursor-pointer h-full w-full select-none
                    ${isDragging ? 'opacity-40 grayscale border-dashed border-white/30 scale-95' : ''} 
                    ${isDragOver && !isDragging
                        ? 'bg-white/10 border-white/30 z-10' 
                        : 'bg-white/5 border-glass-border hover:border-white/20' 
                    }
                `}
            >
                {confirmOverlay}
                
                <Folder 
                    size={32} 
                    className={`mb-1 transition-colors duration-200 ${
                        isConfirmingDelete ? 'text-red-400' : 
                        (isDragOver && !isDragging) ? 'text-text-main' : 'text-text-muted group-hover:text-text-secondary'
                    }`} 
                    fill={isConfirmingDelete ? "rgba(248, 113, 113, 0.15)" : "none"}
                />
                
                {isRenaming ? (
                    <input 
                        autoFocus 
                        className="w-[90%] bg-black/50 border border-white/50 text-xs text-white text-center rounded px-1 outline-none z-20"
                        value={renameVal}
                        onChange={(e) => setRenameVal(e.target.value)}
                        onKeyDown={(e) => { if(e.key === 'Enter') { onRename(token.id, renameVal); setIsRenaming(false); } }}
                        onBlur={() => { onRename(token.id, renameVal); setIsRenaming(false); }}
                        onClick={(e) => e.stopPropagation()}
                    />
                ) : (
                    <span className={`text-xs truncate w-full text-center px-1 select-none relative z-10 transition-colors ${(isDragOver && !isDragging) ? 'text-white font-medium' : 'text-text-muted'}`}>
                        {token.name}
                    </span>
                )}

                {!isRenaming && renderActions()}
            </div>
        );
    }
    
    return (
        <div 
            draggable 
            onDragStart={handleDragStart} 
            onDragEnd={handleDragEnd}
            onMouseLeave={handleMouseLeave}
             className={`
                aspect-square bg-raised rounded-xl border overflow-hidden cursor-grab active:cursor-grabbing transition group relative h-full w-full select-none 
                ${isDragging ? 'opacity-40 grayscale border-dashed border-white/30 scale-95' : ''}
                ${isConfirmingDelete ? 'border-red-500' : 'border-glass-border hover:border-white/20'}
             `}
        >
            {confirmOverlay}
            {src && <img src={src} className={`w-full h-full object-cover pointer-events-none transition-opacity ${isConfirmingDelete ? 'opacity-50 grayscale' : ''}`} alt="token"/>}
            {renderActions()}
        </div>
    );
}, (prev, next) => prev.token === next.token);

const InternalAlert = ({ message, clearAlert }) => {
    const [isVisible, setIsVisible] = useState(false);
    useEffect(() => {
        if (message) {
            const timer = setTimeout(() => setIsVisible(true), 10);
            return () => clearTimeout(timer);
        }
    }, [message]);
    const handleClose = useCallback(() => { setIsVisible(false); }, []);
    useEffect(() => {
        if (message && isVisible) {
            const timer = setTimeout(handleClose, 5000); 
            return () => clearTimeout(timer);
        }
    }, [message, isVisible, handleClose]);
    if (!message) return null;
    return (
        <div className="absolute bottom-12 left-0 w-full flex justify-center z-[100] pointer-events-none">
            <div
                className={`pointer-events-auto flex items-center gap-3 rounded-xl border border-glass-border bg-raised px-4 py-3 shadow-2xl cursor-default transition-[opacity,transform] duration-300 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
                onTransitionEnd={() => { if (!isVisible) { clearAlert(); } }}
            >
                <AlertTriangle size={16} className="text-yellow-400 shrink-0"/>
                <span className="text-sm text-text-main">{message}</span>
                <button onClick={handleClose} className="ml-2 shrink-0 text-text-muted hover:text-text-main"><X size={16}/></button>
            </div>
        </div>
    );
};

const AssetDock = ({ isOpen, onClose }) => {
    const { 
        activeAdventure, activeScene, resizeAllTokens,
        addTokenToLibrary, removeTokenFromLibrary, 
        addFolder, moveLibraryItem, renameLibraryItem 
    } = useGame();
    const tokenScale = activeScene?.tokenScale || 1;
    
    const [currentFolderId, setCurrentFolderId] = useState(null);
    const [isBreadcrumbActive, setIsBreadcrumbActive] = useState(false);
    
    const tokenInputRef = useRef(null);
    const t = useTranslation();
    const libraryRef = useRef(null);

    useEffect(() => { if (!isOpen) setCurrentFolderId(null); }, [isOpen]);

    const handleMultiTokenUpload = async (event) => {
        const files = event.target.files;
        if (!files || files.length === 0) return;
        for (let i = 0; i < files.length; i++) {
            addTokenToLibrary(files[i], currentFolderId); 
        }
        event.target.value = ''; 
    };

    const handleDropToParent = (e) => {
        const data = JSON.parse(e.dataTransfer.getData('application/json'));
        if (!data.libraryId) return;
        
        const currentFolder = activeAdventure?.tokenLibrary?.find(t => t.id === currentFolderId);
        const targetId = currentFolder ? (currentFolder.parentId || null) : null;
        
        moveLibraryItem(data.libraryId, targetId);
    };

    const handleBreadcrumbDragEnter = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsBreadcrumbActive(true);
    };

    const handleBreadcrumbDragLeave = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.currentTarget.contains(e.relatedTarget)) return;
        setIsBreadcrumbActive(false);
    };

    const handleBreadcrumbDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsBreadcrumbActive(false);
        handleDropToParent(e);
    };

    if (!isOpen) return null;

    const currentItems = activeAdventure?.tokenLibrary?.filter(t => {
        const pId = t.parentId || null;
        return pId === currentFolderId;
    }) || [];
    
    currentItems.sort((a, b) => {
        if (a.type === 'folder' && b.type !== 'folder') return -1;
        if (a.type !== 'folder' && b.type === 'folder') return 1;
        return 0;
    });

    const currentFolderName = currentFolderId 
        ? activeAdventure?.tokenLibrary?.find(item => item.id === currentFolderId)?.name || t('common.folder')
        : "";

    const showBreadcrumb = currentFolderId !== null;

    return (
        <WindowWrapper containerRef={libraryRef} className={`absolute ${WINDOW_TOP} right-4 w-80 flex flex-col max-h-[60vh] z-40 ${WINDOW_CLASS}`}>
            <WindowHeader icon={Hexagon} title={t('library.title')} onClose={onClose} closeLabel={t('common.close')}>
                <IconButton icon={FolderPlus} label={t('common.createFolder')} onClick={() => addFolder(t('common.folder'), currentFolderId)} />
            </WindowHeader>

            <div 
                className={`
                    border-b transition duration-200 ease-in-out shrink-0 z-10 flex items-center px-2 gap-2 text-xs relative overflow-hidden
                    ${showBreadcrumb ? 'max-h-12 opacity-100 py-2 translate-y-0' : 'max-h-0 opacity-0 py-0 -translate-y-2 pointer-events-none'}
                    ${isBreadcrumbActive 
                        ? 'bg-white/10 border-white/30 cursor-copy' 
                        : 'bg-black/40 border-glass-border' 
                    }
                `}
                onDragEnter={handleBreadcrumbDragEnter}
                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }} 
                onDragLeave={handleBreadcrumbDragLeave}
                onDrop={handleBreadcrumbDrop}
            >
                <div className={`absolute inset-0 flex items-center justify-center bg-black/80 backdrop-blur-sm z-30 transition-opacity duration-200 pointer-events-none ${isBreadcrumbActive ? 'opacity-100' : 'opacity-0'}`}>
                    <div className="flex items-center gap-2 text-text-secondary font-medium">
                        <CornerLeftUp size={20} strokeWidth={3} />
                        <span className=" text-[11px]">{t('common.moveToParentFolder')}</span>
                    </div>
                </div>

                <button 
                    onClick={() => {
                            const curr = activeAdventure?.tokenLibrary?.find(t => t.id === currentFolderId);
                            setCurrentFolderId(curr?.parentId || null);
                    }}
                    className="p-1.5 bg-white/10 rounded hover:bg-white/20 text-white flex items-center gap-1 transition-colors shrink-0 z-10"
                    title={t('common.back')}
                >
                    <CornerLeftUp size={14}/>
                </button>
                <div className="flex-1 min-w-0 z-10">
                    <div className="text-[11px] text-text-muted font-medium leading-none mb-0.5">{t('common.currentFolder')}</div>
                    <div className="font-mono text-white truncate leading-none">{currentFolderName}</div>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto scrollbar-thin min-h-0 p-3 bg-black/20">
                <div className="grid grid-cols-4 gap-2 pb-2">
                    <div onClick={() => tokenInputRef.current?.click()} className="aspect-square border border-dashed border-glass-border rounded-xl hover:bg-white/10 flex flex-col items-center justify-center cursor-pointer text-text-muted hover:text-white transition h-full w-full">
                        <Plus size={24}/>
                    </div>
                    <input ref={tokenInputRef} type="file" className="hidden" accept="image/*" multiple onChange={handleMultiTokenUpload}/>
                    
                    {currentItems.map(t => (
                        <LibraryThumb 
                          key={t.id} 
                          token={{ ...t, onEnter: () => setCurrentFolderId(t.id) }} 
                          onDelete={removeTokenFromLibrary} 
                          onRename={renameLibraryItem}
                          moveItem={moveLibraryItem}
                        />
                    ))}
                </div>
            </div>

            {activeScene && (
                <div className="shrink-0 border-t border-glass-border px-3 py-2.5 flex items-center gap-3" title={t('library.tokenSizeTip')}>
                    <span className="text-[12px] text-text-secondary flex-1 min-w-0 truncate">{t('library.tokenSize')}</span>
                    <div className="flex items-center gap-1">
                        <IconButton icon={Minus} label={t('library.tokenSmaller')} disabled={tokenScale <= 0.1} onClick={() => resizeAllTokens(activeScene.id, -0.1)} />
                        <span className="w-11 text-center font-mono text-[12px] text-white tabular-nums">{Math.round(tokenScale * 100)}%</span>
                        <IconButton icon={Plus} label={t('library.tokenBigger')} disabled={tokenScale >= 5} onClick={() => resizeAllTokens(activeScene.id, 0.1)} />
                    </div>
                </div>
            )}
        </WindowWrapper>
    );
};

const SceneItem = ({ item, isActive, onSelect, onRename, onDelete, onDuplicate, onMove, onEnterFolder, activeSceneId }) => {
    const [isRenaming, setIsRenaming] = useState(false);
    const [renameVal, setRenameVal] = useState(item.name);
    const t = useTranslation();
    const [isDeleting, setIsDeleting] = useState(false);
    const [isDragOver, setIsDragOver] = useState(false);

    const isFolder = item.type === 'folder';

    const handleDragStart = (e) => {
        if (isRenaming) { e.preventDefault(); return; }
        e.dataTransfer.setData('application/json', JSON.stringify({ 
            type: 'scene_item', 
            id: item.id,
            isFolder: isFolder 
        }));
        e.dataTransfer.effectAllowed = 'move';
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (isFolder) setIsDragOver(true);
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
        
        if (!isFolder) return;

        const data = JSON.parse(e.dataTransfer.getData('application/json'));
        if (data.type === 'scene_item' && data.id !== item.id) {
            onMove(data.id, item.id);
        }
    };

    if (isDeleting) {
        return (
            <div className="h-12 px-2 mb-1 rounded bg-red-900/30 border border-red-500/50 flex justify-between items-center animate-in fade-in select-none">
                <span className="text-white text-xs font-medium pl-1 truncate">{isFolder ? t('scenes.deleteFolderQuestion') : t('scenes.deleteSceneQuestion')}</span>
                <div className="flex gap-1 shrink-0 items-center">
                    <button onClick={(e)=>{e.stopPropagation(); setIsDeleting(false);}} className="p-1 rounded bg-black/40 hover:bg-white/20 text-text-muted hover:text-white flex items-center"><ArrowLeft size={14}/></button>
                    <button onClick={(e)=>{e.stopPropagation(); onDelete(item.id);}} className="p-1 rounded bg-red-600 hover:bg-red-500 text-white flex items-center"><Trash2 size={14}/></button>
                </div>
            </div>
        );
    }

    if (isRenaming) {
        return (
            <div className="h-12 px-2 mb-1 rounded bg-white/10 border border-white/30 flex items-center justify-between animate-in fade-in">
                <input 
                    autoFocus 
                    onFocus={(e) => e.target.select()} 
                    className="flex-1 bg-transparent border-none text-white text-sm outline-none placeholder-text-muted min-w-0" 
                    value={renameVal} 
                    onChange={e => setRenameVal(e.target.value)} 
                    onKeyDown={e => { 
                        if (e.key === 'Enter') { onRename(item.id, renameVal); setIsRenaming(false); }
                        if (e.key === 'Escape') { setIsRenaming(false); setRenameVal(item.name); } 
                    }} 
                />
                <div className="flex gap-1 shrink-0 items-center ml-2">
                    <button 
                        onClick={(e) => { 
                            e.stopPropagation(); 
                            setIsRenaming(false); 
                            setRenameVal(item.name); 
                        }} 
                        className="p-1 rounded bg-black/40 hover:bg-white/20 text-text-muted hover:text-white flex items-center"
                        title={t('common.cancel')}
                    >
                        <ArrowLeft size={14}/>
                    </button>
                    <button 
                        onClick={(e) => { 
                            e.stopPropagation(); 
                            onRename(item.id, renameVal); 
                            setIsRenaming(false); 
                        }} 
                        className="p-1 rounded bg-white hover:bg-white/90 text-black flex items-center"
                        title={t('common.save')}
                    >
                        <Check size={14}/>
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div 
            draggable
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={(e) => { 
                e.stopPropagation(); 
                if (isFolder) onEnterFolder(item.id);
                else onSelect(item.id);
            }} 
            className={`
                flex items-center p-1.5 mb-1 cursor-pointer border-l-2 group rounded select-none relative gap-3 min-h-[0px]
                ${isDragOver ? 'bg-white/10 border-white/30 z-10' : ''}
                ${!isDragOver && isActive ? 'border-neon-green bg-white/5' : (!isDragOver && 'border-transparent hover:bg-white/5')}
            `}
        >
            {!isFolder && (
                <SceneThumbnail 
                    imageId={item.mapImageId || item.mapImage} 
                    thumbnailId={item.mapThumbnailId}
                />
            )}

            <div className="flex items-center gap-2 min-w-0 min-h-9 flex-1">
                {isFolder && (
                    <Folder size={20} className={`shrink-0 ${isDragOver ? 'text-text-main' : 'text-text-secondary'}`} fill={isDragOver ? "currentColor" : "none"}/>
                )}
                
                <div className="flex flex-col min-w-0 justify-center">
                    <span className={`text-sm font-medium truncate leading-tight ${isActive ? 'text-neon-green' : 'text-white'}`}>
                        {item.name}
                    </span>
                </div>
            </div>

            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity items-center absolute right-2 bg-black/60 rounded px-1 backdrop-blur-sm">
                {!isFolder && (
                    <button onClick={(e) => { e.stopPropagation(); onDuplicate(item.id); }} className="text-text-muted hover:text-text-main p-1.5 flex items-center" title={t('common.duplicate')}><Copy size={12}/></button>
                )}
                <button onClick={(e) => { e.stopPropagation(); setIsRenaming(true); }} className="text-text-muted hover:text-text-main p-1.5 flex items-center" title={t('common.rename')}><Edit2 size={12}/></button>
                <button onClick={(e) => { e.stopPropagation(); setIsDeleting(true); }} className="text-text-muted hover:text-red-500 p-1.5 flex items-center" title={t('common.delete')}><Trash2 size={12}/></button>
            </div>
        </div>
    );
};

const SceneSelector = ({ isOpen, onClose, currentFolderId, setCurrentFolderId }) => {
    const { activeAdventure, addScene, addSceneFolder, moveSceneItem, setActiveScene, updateScene, deleteScene, duplicateScene, activeScene } = useGame();
    
    const [searchQuery, setSearchQuery] = useState("");
    const [isBreadcrumbActive, setIsBreadcrumbActive] = useState(false);
    
    const [isCreating, setIsCreating] = useState(false);
    const [createMode, setCreateMode] = useState('scene');
    const [newItemName, setNewItemName] = useState("");

    const sceneRef = useRef(null);
    const t = useTranslation();
    

    if (!isOpen) return null;

    const handleCreate = () => {
        const name = newItemName.trim();
        if (createMode === 'folder') {
            addSceneFolder(name || t('common.newFolder'), currentFolderId);
        } else {
            addScene(name || t('scenes.newScene'), currentFolderId);
        }
        setNewItemName("");
        setIsCreating(false);
    };

    const handleRename = (id, newName) => {
        if (!newName.trim()) return;
        updateScene(id, { name: newName });
    };

    const handleDropOnBreadcrumb = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsBreadcrumbActive(false);

        const data = JSON.parse(e.dataTransfer.getData('application/json'));
        if (data.type === 'scene_item') {
            const currentFolder = activeAdventure?.scenes.find(s => s.id === currentFolderId);
            const targetId = currentFolder ? (currentFolder.parentId || null) : null;
            if (data.id !== targetId) {
                moveSceneItem(data.id, targetId);
            }
        }
    };

    const normalizeText = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    
    let displayItems = [];
    
    if (searchQuery) {
        displayItems = activeAdventure?.scenes.filter(s => 
            normalizeText(s.name).includes(normalizeText(searchQuery))
        ) || [];
    } else {
        displayItems = activeAdventure?.scenes.filter(s => {
            const pId = s.parentId || null;
            return pId === currentFolderId;
        }) || [];
    }

    displayItems.sort((a, b) => {
        if (a.type === 'folder' && b.type !== 'folder') return -1;
        if (a.type !== 'folder' && b.type === 'folder') return 1;
        return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    });

    const currentFolderName = currentFolderId 
        ? activeAdventure?.scenes.find(s => s.id === currentFolderId)?.name || t('common.folder')
        : t('scenes.root');

    return (
        <WindowWrapper containerRef={sceneRef} className={`absolute ${WINDOW_TOP} right-4 w-80 z-50 overflow-hidden flex flex-col max-h-[60vh] ${WINDOW_CLASS}`}>
            <WindowHeader icon={Map} title={t('scenes.title')} onClose={onClose} closeLabel={t('common.close')}>
                <IconButton icon={FolderPlus} label={t('common.createFolder')} onClick={() => { setCreateMode('folder'); setIsCreating(true); }} />
                <IconButton icon={Plus} label={t('scenes.createScene')} onClick={() => { setCreateMode('scene'); setIsCreating(true); }} />
            </WindowHeader>
            
            <div className="px-3 py-2 bg-black/20 border-b border-white/5 shrink-0">
                <div className="flex items-center gap-2 bg-black/40 rounded px-2 py-1.5 border border-transparent focus-within:border-glass-border transition-colors">
                    <Search size={12} className="text-text-muted"/>
                    <input 
                        className="bg-transparent border-none outline-none text-xs text-white placeholder-text-muted w-full"
                        placeholder={t('common.searchPlaceholder')}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                        <button onClick={() => setSearchQuery("")} className="text-text-muted hover:text-white"><X size={12}/></button>
                    )}
                </div>
            </div>

            {!searchQuery && currentFolderId && (
                <div 
                    className={`
                        px-2 py-1.5 border-b transition duration-200 flex items-center gap-2 text-xs relative overflow-hidden shrink-0
                        ${isBreadcrumbActive 
                            ? 'bg-white/10 border-white/30' 
                            : 'bg-black/40 border-white/5' 
                        }
                    `}
                    onDragOver={(e) => { e.preventDefault(); setIsBreadcrumbActive(true); }}
                    onDragLeave={() => setIsBreadcrumbActive(false)}
                    onDrop={handleDropOnBreadcrumb}
                >
                    <button 
                        onClick={() => {
                            const curr = activeAdventure?.scenes.find(s => s.id === currentFolderId);
                            setCurrentFolderId(curr?.parentId || null);
                        }}
                        className="p-1 bg-white/10 rounded hover:bg-white/20 text-white shrink-0"
                        title={t('scenes.goUp')}
                    >
                        <CornerLeftUp size={12}/>
                    </button>
                    <div className="flex flex-col min-w-0">
                        <span className="text-[11px] text-text-muted leading-none font-medium">{t('common.currentFolder')}</span>
                        <span className="text-white font-mono truncate font-medium leading-tight">{currentFolderName}</span>
                    </div>
                    {isBreadcrumbActive && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/60 font-medium text-neon-green text-[11px] pointer-events-none backdrop-blur-[1px]">
                            {t('scenes.dropToMoveUp')}
                        </div>
                    )}
                </div>
            )}

            <div className="overflow-y-auto scrollbar-thin flex-1 relative min-h-[100px] p-2 bg-black/20">
                {displayItems.length === 0 && !isCreating && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none opacity-40">
                        <Folder size={32} className="text-text-muted mb-2"/>
                        <p className="text-text-muted text-xs">{t('scenes.empty')}</p>
                    </div>
                )}
                
                {isCreating && (
                    <div className="p-2 bg-white/5 border border-glass-border rounded mb-2 animate-in fade-in">
                        <div className="flex items-center gap-2 mb-2 text-xs text-neon-green font-medium ">
                            {createMode === 'folder' ? <Folder size={12}/> : <Map size={12}/>}
                            {createMode === 'folder' ? t('common.newFolder') : t('scenes.newScene')}
                        </div>
                        <input 
                            autoFocus 
                            placeholder={t('scenes.namePlaceholder')} 
                            className="w-full bg-black/50 border border-glass-border rounded px-2 py-1 text-sm text-white mb-2 outline-none focus:border-white/30" 
                            value={newItemName} 
                            onChange={e => setNewItemName(e.target.value)} 
                            onKeyDown={e => { 
                                if (e.key === 'Enter') handleCreate(); 
                                if (e.key === 'Escape') setIsCreating(false); 
                            }} 
                        />
                        <div className="flex gap-2">
                            <button onClick={() => setIsCreating(false)} className="flex-1 py-1 text-[11px] text-text-muted hover:text-white bg-white/5 rounded">{t('common.cancel')}</button>
                            <button onClick={handleCreate} className="flex-1 py-1 text-[11px] bg-white text-black font-medium rounded hover:bg-white/90 ">{t('common.create')}</button>
                        </div>
                    </div>
                )}

                {displayItems.map(item => (
                    <SceneItem 
                        key={item.id}
                        item={item}
                        isActive={activeScene?.id === item.id}
                        activeSceneId={activeScene?.id}
                        onSelect={setActiveScene}
                        onEnterFolder={(id) => {
                            setCurrentFolderId(id);
                            setSearchQuery("");
                        }}
                        onRename={handleRename}
                        onDelete={deleteScene}
                        onDuplicate={duplicateScene}
                        onMove={moveSceneItem}
                    />
                ))}
            </div>
        </WindowWrapper>
    );
};

// Miniatura do mapa atual na janela de fundo.
const MapPreview = ({ imageId, thumbnailId }) => {
    const [src, setSrc] = useState(null);
    useEffect(() => {
        const id = thumbnailId || imageId;
        if (!id) return;
        let url = null, alive = true;
        imageDB.getImage(id).then(blob => {
            if (!alive || !blob) return;
            url = URL.createObjectURL(blob);
            setSrc(url);
        });
        return () => { alive = false; if (url) URL.revokeObjectURL(url); };
    }, [imageId, thumbnailId]);
    return (
        <div className="aspect-video w-full overflow-hidden rounded-lg border border-glass-border bg-black/40">
            {src && <img src={src} alt="" className="h-full w-full object-cover animate-in fade-in duration-300" />}
        </div>
    );
};

const GRID_COLORS = [
    { hex: '#ffffff', label: 'colors.white' },
    { hex: '#000000', label: 'colors.black' },
    { hex: '#facc15', label: 'colors.yellow' },
    { hex: '#38bdf8', label: 'colors.blue' },
];

const MapConfigModal = ({ isOpen, onClose }) => {
    const { activeScene, updateScene, updateSceneMap } = useGame();
    const mapInputRef = useRef(null);
    const t = useTranslation();
    const mapConfigRef = useRef(null);
    const [uploading, setUploading] = useState(false);

    if (!isOpen || !activeScene) return null;

    const hasMap = !!(activeScene.mapImageId || activeScene.mapImage);
    const scale = Math.round((activeScene.mapScale || 1) * 100);
    const grid = getGrid(activeScene);
    const setGrid = (changes) => updateScene(activeScene.id, { grid: { ...grid, ...changes } });

    const pickImage = async (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        setUploading(true);
        try { await updateSceneMap(activeScene.id, f); } finally { setUploading(false); }
    };

    // Remove a imagem da cena (o desenho é feito sobre ela, então sai junto).
    const removeImage = () => updateScene(activeScene.id, {
        mapImageId: null, mapImage: null, mapThumbnailId: null, mapNaturalSize: null,
        mapOriginalSize: null, mapResolutionScale: 1, mapScale: 1, drawingLayer: null
    });

    return (
        <WindowWrapper containerRef={mapConfigRef} className={`absolute ${WINDOW_TOP} right-4 w-80 flex max-h-[calc(100vh-140px)] flex-col z-50 ${WINDOW_CLASS}`}>
            <WindowHeader icon={ImageIcon} title={t('mapConfig.title')} onClose={onClose} closeLabel={t('common.close')} />
            <input ref={mapInputRef} type="file" className="hidden" accept="image/*" onChange={pickImage} />
            <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
                <section className="space-y-3 p-4">
                    {hasMap ? (
                        <>
                            <MapPreview key={activeScene.mapThumbnailId || activeScene.mapImageId} imageId={activeScene.mapImageId} thumbnailId={activeScene.mapThumbnailId} />
                            <div className="flex gap-2">
                                <button onClick={() => mapInputRef.current?.click()} disabled={uploading} className="flex h-8 flex-1 items-center justify-center gap-2 rounded-lg bg-white/5 text-[13px] text-text-main transition-colors hover:bg-white/10 disabled:opacity-50">
                                    {uploading ? <Loader2 size={14} className="animate-spin" /> : <ImageIcon size={14} />}
                                    {t('common.changeImage')}
                                </button>
                                <button onClick={removeImage} title={t('mapConfig.removeTip')} className="flex h-8 items-center justify-center gap-2 rounded-lg px-3 text-[13px] text-text-muted transition-colors hover:bg-red-500/15 hover:text-red-400">
                                    <Trash2 size={14} />
                                    {t('mapConfig.remove')}
                                </button>
                            </div>
                        </>
                    ) : (
                        <button onClick={() => mapInputRef.current?.click()} disabled={uploading} className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-glass-border text-[13px] text-text-secondary transition-colors hover:border-white/20 hover:bg-white/5 hover:text-text-main disabled:opacity-50">
                            {uploading ? <Loader2 size={20} className="animate-spin" /> : <ImageIcon size={20} />}
                            {t('common.chooseImage')}
                        </button>
                    )}
                    {hasMap && (
                        <div>
                            <FieldLabel value={`${scale}%`}>{t('mapConfig.scale')}</FieldLabel>
                            <div className="flex items-center gap-2">
                                <input type="range" min={10} max={400} step={5} value={scale} onChange={e => updateScene(activeScene.id, { mapScale: Number(e.target.value) / 100 })} className="flex-1" />
                                <IconButton icon={RotateCcw} label={t('mapConfig.resetTitle')} onClick={() => updateScene(activeScene.id, { mapScale: 1 })} />
                            </div>
                        </div>
                    )}
                    {activeScene.mapOriginalSize && (
                        <p className="text-[11px] leading-snug text-text-muted">
                            {t('mapConfig.optimizedNotice', { width: activeScene.mapOriginalSize.width, height: activeScene.mapOriginalSize.height })}
                        </p>
                    )}
                </section>

                <section className="space-y-4 border-t border-glass-border p-4">
                    <Toggle label={<span className="flex items-center gap-2 text-[13px] text-text-main"><Grid3x3 size={14} className="text-text-secondary" />{t('mapConfig.grid')}</span>} checked={grid.enabled} onChange={v => setGrid({ enabled: v })} />
                    {grid.enabled && (
                        <div className="space-y-4 animate-in fade-in duration-150">
                            <Slider label={t('mapConfig.gridSize')} value={grid.size} display={`${grid.size} px`} min={20} max={300} onChange={v => setGrid({ size: v, offsetX: grid.offsetX % v, offsetY: grid.offsetY % v })} />
                            <div className="grid grid-cols-2 gap-3">
                                <Slider label={t('mapConfig.gridOffsetX')} value={grid.offsetX} display={grid.offsetX} min={0} max={grid.size - 1} onChange={v => setGrid({ offsetX: v })} />
                                <Slider label={t('mapConfig.gridOffsetY')} value={grid.offsetY} display={grid.offsetY} min={0} max={grid.size - 1} onChange={v => setGrid({ offsetY: v })} />
                            </div>
                            <Slider label={t('mapConfig.gridOpacity')} value={Math.round(grid.opacity * 100)} display={`${Math.round(grid.opacity * 100)}%`} min={5} max={100} onChange={v => setGrid({ opacity: v / 100 })} />
                            <div>
                                <FieldLabel>{t('mapConfig.gridColor')}</FieldLabel>
                                <Swatches colors={GRID_COLORS.map(c => ({ hex: c.hex, label: t(c.label) }))} value={grid.color} onChange={v => setGrid({ color: v })} customTitle={t('toolbar.customColor')} />
                            </div>
                            <Toggle label={t('mapConfig.gridSnap')} checked={grid.snap} onChange={v => setGrid({ snap: v })} />
                            <p className="text-[11px] leading-snug text-text-muted">{t('mapConfig.gridSnapHint')}</p>
                        </div>
                    )}
                </section>
            </div>
        </WindowWrapper>
    );
};

const HelpWindow = ({ isOpen, onClose }) => {
    const helpRef = useRef(null);
    const t = useTranslation();
    if (!isOpen) return null;

    // Atalhos agrupados por modo: { group } abre uma seção.
    const shortcuts = [
        { group: t('help.groups.general') },
        { key: "1 / 2 / 3 / 4", desc: t('help.switchMode') },
        { key: "Ctrl + Z", desc: t('help.undo') },
        { key: "Ctrl + Shift + Z", desc: t('help.redo') },
        { key: t('help.keys.dragEmpty'), desc: t('help.panView') },
        { key: t('help.keys.middleClickSpace'), desc: t('help.panView') },
        { key: t('help.keys.scroll'), desc: t('help.zoom') },
        { key: t('help.keys.touchpadTwoFingers'), desc: t('help.panView') },
        { key: t('help.keys.touchpadPinch'), desc: t('help.zoom') },
        { key: "↑ / ↓", desc: t('help.keyboardZoom') },
        { key: "G", desc: t('help.fitView') },
        { key: "F11", desc: t('help.fullscreen') },
        { key: "Tab", desc: t('help.hideUi') },
        { group: t('toolbar.modes.select') },
        { key: t('help.keys.doubleClick'), desc: t('help.pin') },
        { key: t('help.keys.ctrlClick'), desc: t('help.multiSelect') },
        { key: "Ctrl + C / V / D", desc: t('help.copyPaste') },
        { key: "F", desc: t('help.mirror') },
        { key: "Q / E", desc: t('help.rotate') },
        { key: "Shift + Q / E", desc: t('help.rotateTokenLight') },
        { key: "+ / -", desc: t('help.resize') },
        { key: "Delete", desc: t('help.deleteSelection') },
        { group: t('toolbar.modes.fog') },
        { key: t('help.keys.drag'), desc: t('help.fogCreate') },
        { key: t('help.keys.click'), desc: t('help.fogSelect') },
        { key: "F", desc: t('help.fogShape') },
        { key: "R", desc: t('help.fogReveal') },
        { group: t('toolbar.modes.draw') },
        { key: t('help.keys.drag'), desc: t('help.drawStroke') },
        { key: "Shift + " + t('help.keys.drag'), desc: t('help.drawLine') },
        { key: "[ / ]", desc: t('help.brushSize') },
        { group: t('toolbar.modes.lighting') },
        { key: "W", desc: t('help.lightWalls') },
        { key: "L / H", desc: t('help.lightAdd') },
        { key: "Shift", desc: t('help.wallSnap') },
        { key: t('help.keys.doubleClick'), desc: t('help.wallSplit') },
        { key: "Enter / Esc", desc: t('help.wallFinish') },
    ];

    return (
        <WindowWrapper containerRef={helpRef} className={`absolute ${WINDOW_TOP} right-4 w-80 max-h-[70vh] flex flex-col z-50 ${WINDOW_CLASS}`}>
            <WindowHeader icon={HelpCircle} title={t('help.title')} onClose={onClose} closeLabel={t('common.close')} />
            <div className="p-4 space-y-2 overflow-y-auto scrollbar-thin">
                {shortcuts.map((item, i) => (item.group ? (
                    <div key={i} className="pt-3 text-xs font-medium text-text-main first:pt-0">{item.group}</div>
                ) : (
                    <div key={i} className="flex items-center justify-between gap-4 border-b border-white/5 pb-2">
                        <span className="text-xs text-text-secondary">{item.desc}</span>
                        <kbd className="shrink-0 rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-text-main">{item.key}</kbd>
                    </div>
                )))}
            </div>
        </WindowWrapper>
    );
};


export const VTTLayout = ({ zoomValue, onZoomChange, activeTool, setActiveTool, showUI, setIsResizingBrush, alertMessage, setAlertMessage, clearAlert, lightingControls, fogControls }) => {
  const { 
      activeAdventure, 
      activeScene, 
      setActiveAdventureId, 
      isGMWindow, 
      toggleAdventurePinVisibility,
      brushSize, setBrushSize,
      brushColor, setBrushColor,
      updateSceneDrawing,
  } = useGame();
  const { isHost } = useNetwork();
  const seesAsGM = isGMWindow || isHost;

  useEffect(() => {
      setBrushColor('#ffffff');
  }, []);

  const [uiState, setUiState] = useState({ 
      menuOpen: false, 
      libraryOpen: false, 
      mapConfigOpen: false, 
      helpOpen: false, 
      soundboardOpen: false,
      diceOpen: false 
  });
  
  const [sceneFolderId, setSceneFolderId] = useState(null);
  const [soundboardFolderId, setSoundboardFolderId] = useState(null);

  const [confirmModal, setConfirmModal] = useState({ open: false, message: '', onConfirm: null });
  const headerRef = useRef(null);      
  const t = useTranslation();

  const closeAllMenus = useCallback(() => {
      setUiState(prev => {
          if (prev.menuOpen || prev.libraryOpen || prev.mapConfigOpen || prev.helpOpen || prev.soundboardOpen || prev.diceOpen) {
              return { 
                  menuOpen: false, 
                  libraryOpen: false, 
                  mapConfigOpen: false, 
                  helpOpen: false, 
                  soundboardOpen: false,
                  diceOpen: false 
              };
          }
          return prev;
      });
  }, []);

  const isDrawingMode = activeTool === 'brush' || activeTool === 'eraser';
  const isLightingMode = activeTool === 'lighting' && !!lightingControls;

  // Modo atual da barra (cada modo pode ter mais de uma ferramenta, ex.: pincel/borracha).
  const currentMode = activeTool === 'fogOfWar' ? 'fog' : isDrawingMode ? 'draw' : activeTool === 'lighting' ? 'lighting' : 'select';
  const lastDrawToolRef = useRef('brush');
  useEffect(() => { if (isDrawingMode) lastDrawToolRef.current = activeTool; }, [isDrawingMode, activeTool]);
  const selectMode = (mode) => {
      const toolByMode = { select: 'select', fog: 'fogOfWar', draw: lastDrawToolRef.current, lighting: 'lighting' };
      setActiveTool(toolByMode[mode]);
      closeAllMenus();
  };
  const hasContextBar = currentMode === 'draw' || isLightingMode || (currentMode === 'fog' && !!fogControls);

  // Teclas 1–4 trocam de modo (fora de campos de texto e sem modificadores).
  useEffect(() => {
      const modes = { '1': 'select', '2': 'fog', '3': 'draw', '4': 'lighting' };
      const onKey = (e) => {
          const el = document.activeElement;
          if (e.ctrlKey || e.metaKey || e.altKey || !modes[e.key]) return;
          if (el && (el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type !== 'range' && el.type !== 'checkbox'))) return;
          e.preventDefault();
          selectMode(modes[e.key]);
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
      if (isDrawingMode || isLightingMode) {
          closeAllMenus();
      }
  }, [isDrawingMode, isLightingMode, closeAllMenus]);

  useEffect(() => {
      const handleOutsideInteraction = (event) => {
          if (headerRef.current && headerRef.current.contains(event.target)) return;
          if (event.target.closest('[data-ecos-window="true"]')) return;
          if (uiState.menuOpen || uiState.libraryOpen || uiState.mapConfigOpen || uiState.helpOpen || uiState.soundboardOpen || uiState.diceOpen) closeAllMenus();
      };
      
      const handleKeyDown = (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') closeAllMenus(); };
      
      document.addEventListener("mousedown", handleOutsideInteraction, { capture: true });
      window.addEventListener("keydown", handleKeyDown);
      return () => {
          document.removeEventListener("mousedown", handleOutsideInteraction, { capture: true });
          window.removeEventListener("keydown", handleKeyDown);
      };
  }, [uiState, closeAllMenus]);

  const BRUSH_COLORS = [
    { hex: '#ffffff', label: t('colors.white') },
    { hex: '#000000', label: t('colors.black') },
    { hex: '#ef4444', label: t('colors.red') },
    { hex: '#3b82f6', label: t('colors.blue') },
    { hex: '#22c55e', label: t('colors.green') },
    { hex: '#eab308', label: t('colors.yellow') },
  ];

  // Os botões da barra a partir do seletor de cenas (janelas, pins, ajuda, sair) voltam
  // ao modo Selecionar: a barra contextual some e nada do modo anterior (painéis de luz,
  // pincel...) fica por cima das janelas.
  const backToSelect = () => { if (activeTool !== 'select') setActiveTool('select'); };

  const toggle = (key, e) => {
    if (e) e.stopPropagation();
    backToSelect();
    setUiState(prev => ({
        menuOpen: key === 'menuOpen' ? !prev.menuOpen : false,
        libraryOpen: key === 'libraryOpen' ? !prev.libraryOpen : false,
        mapConfigOpen: key === 'mapConfigOpen' ? !prev.mapConfigOpen : false,
        helpOpen: key === 'helpOpen' ? !prev.helpOpen : false,
        soundboardOpen: key === 'soundboardOpen' ? !prev.soundboardOpen : false,
        diceOpen: key === 'diceOpen' ? !prev.diceOpen : false,
    }));
  };

  const ConfirmationModal = () => { 
      if (!confirmModal.open) return null; 
      return ( 
          <div data-ecos-ui="true" className="absolute inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm pointer-events-auto" onMouseDown={e=>e.stopPropagation()}>
              <div className="bg-ecos-bg border border-glass-border p-6 rounded-xl shadow-2xl max-w-sm w-full mx-4">
                  <h3 className="text-xl font-medium text-white mb-2">{t('common.confirmation')}</h3>
                  <p className="text-text-muted mb-6">{confirmModal.message}</p>
                  <div className="flex gap-3">
                      <button onClick={()=>setConfirmModal({open:false,message:'',onConfirm:null})} className="flex-1 py-2 bg-glass rounded text-white hover:bg-white/10">{t('common.cancel')}</button>
                      <button onClick={()=>{confirmModal.onConfirm();setConfirmModal({open:false,message:'',onConfirm:null})}} className="flex-1 py-2 bg-red-600 rounded text-white font-medium hover:bg-red-500">{t('common.confirm')}</button>
                  </div>
              </div>
          </div> 
      ); 
  };
  
  const arePinsVisible = activeAdventure?.pinSettings 
      ? (seesAsGM ? activeAdventure.pinSettings.gm : activeAdventure.pinSettings.main)
      : true; 

  return (
      <div data-ecos-ui="true" className="absolute inset-0 pointer-events-none z-50">
          
          <InternalAlert message={alertMessage} clearAlert={clearAlert} />

          {/* Barra superior: a linha principal é sempre a mesma (botões nunca mudam de
              lugar) e uma barra contextual aparece logo abaixo com as ferramentas do
              modo atual (desenho, névoa, iluminação). */}
          <div
             ref={headerRef}
             data-ecos-ui="true"
             className={`absolute top-4 right-4 z-[60] flex flex-col items-end gap-2 transition-[opacity,transform] duration-300 cursor-default ${showUI ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-10 pointer-events-none'}`}
             onClick={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}
          >
              <div className="flex items-center gap-1 rounded-xl border border-glass-border bg-surface/95 p-1 shadow-lg backdrop-blur-sm pointer-events-auto">
                {isHost && (
                    <>
                        <HostControls />
                        <ToolbarDivider />
                    </>
                )}

                <SegmentedControl
                    value={currentMode}
                    showAllLabels
                    onChange={selectMode}
                    items={[
                        { id: 'select', icon: MousePointer2, label: t('toolbar.modes.select'), shortcut: '1', hint: t('toolbar.modes.select'), accent: MODE_ACCENTS.select },
                        { id: 'fog', icon: CloudFog, label: t('toolbar.modes.fog'), shortcut: '2', hint: t('toolbar.modes.fog'), accent: MODE_ACCENTS.fog },
                        { id: 'draw', icon: Pencil, label: t('toolbar.modes.draw'), shortcut: '3', hint: t('toolbar.modes.draw'), accent: MODE_ACCENTS.draw },
                        { id: 'lighting', icon: Lightbulb, label: t('toolbar.modes.lighting'), shortcut: '4', hint: t('toolbar.modes.lighting'), accent: MODE_ACCENTS.lighting }
                    ]}
                />

                <ToolbarDivider />

                <TipButton onClick={(e) => toggle('menuOpen', e)} aria-pressed={uiState.menuOpen} tip={uiState.menuOpen ? null : t('toolbar.scenes')} className={`flex h-8 items-center gap-2 rounded-lg px-2 transition-colors ${uiState.menuOpen ? 'bg-white/10 text-text-main' : 'text-text-main hover:bg-white/5'}`}>
                    <Map size={16} className="text-text-secondary"/>
                    <span className="text-[13px] font-medium truncate max-w-[160px]">
                        {activeScene?.name || t('toolbar.noScene')}
                    </span>
                    <ChevronDown size={14} className={`text-text-muted transition-transform ${uiState.menuOpen ? 'rotate-180' : ''}`}/>
                </TipButton>

                <ToolbarDivider />

                <ToolbarButton icon={ImageIcon} label={t('toolbar.background')} active={uiState.mapConfigOpen} onClick={(e) => toggle('mapConfigOpen', e)} />
                <ToolbarButton icon={Hexagon} label={t('toolbar.library')} active={uiState.libraryOpen} onClick={(e) => toggle('libraryOpen', e)} />
                <ToolbarButton icon={Music} label={t('toolbar.soundboard')} active={uiState.soundboardOpen} onClick={(e) => toggle('soundboardOpen', e)} />
                <ToolbarButton icon={Dices} label={t('toolbar.dice')} active={uiState.diceOpen} onClick={(e) => toggle('diceOpen', e)} />

                <ToolbarDivider />

                <ToolbarButton icon={arePinsVisible ? MapPin : MapPinOff} active={arePinsVisible} label={arePinsVisible ? t('toolbar.hidePins') : t('toolbar.showPins')} onClick={() => { backToSelect(); toggleAdventurePinVisibility(seesAsGM); }} />
                <ToolbarButton icon={HelpCircle} label={t('toolbar.help')} active={uiState.helpOpen} onClick={(e) => toggle('helpOpen', e)} tooltipAlign="right" />
                <ToolbarDivider />
                <ToolbarButton icon={LogOut} label={t('toolbar.leave')} danger tooltipAlign="right" onClick={(e) => { e.stopPropagation(); backToSelect(); closeAllMenus(); setConfirmModal({ open: true, message: t('toolbar.leaveAdventureQuestion'), onConfirm: () => setActiveAdventureId(null) }); }} />
              </div>

              {currentMode === 'fog' && fogControls && (
                  <div className="pointer-events-auto">
                      <ContextBar accent={MODE_ACCENTS.fog}>
                          <FogToolbar {...fogControls} />
                      </ContextBar>
                  </div>
              )}
              {currentMode === 'draw' && (
                  <div className="pointer-events-auto">
                      <ContextBar accent={MODE_ACCENTS.draw}>
                          <DrawingToolbar
                              activeTool={activeTool}
                              setActiveTool={setActiveTool}
                              brushColor={brushColor}
                              setBrushColor={setBrushColor}
                              brushSize={brushSize}
                              setBrushSize={setBrushSize}
                              setIsResizingBrush={setIsResizingBrush}
                              colors={BRUSH_COLORS}
                              canClear={!!activeScene?.drawingLayer}
                              onClear={() => activeScene && updateSceneDrawing(activeScene.id, null)}
                          />
                      </ContextBar>
                  </div>
              )}
              {currentMode === 'lighting' && isLightingMode && (
                  <div className="pointer-events-auto">
                      <ContextBar accent={MODE_ACCENTS.lighting}>
                          <LightingToolbar {...lightingControls} />
                      </ContextBar>
                  </div>
              )}
          </div>

          {showUI && (
            <div className="absolute inset-0 pointer-events-none transition-transform duration-200" style={{ transform: hasContextBar ? 'translateY(50px)' : 'none' }}>
              <MapConfigModal isOpen={uiState.mapConfigOpen} onClose={() => setUiState(p => ({...p, mapConfigOpen: false}))} />
              <AssetDock isOpen={uiState.libraryOpen} onClose={() => setUiState(p => ({...p, libraryOpen: false}))} />
              
              <SceneSelector 
                isOpen={uiState.menuOpen} 
                onClose={() => setUiState(p => ({...p, menuOpen: false}))}
                currentFolderId={sceneFolderId} 
                setCurrentFolderId={setSceneFolderId} 
              />
              
              <HelpWindow isOpen={uiState.helpOpen} onClose={() => setUiState(p => ({...p, helpOpen: false}))} />
              {uiState.soundboardOpen && (
                  <SoundboardWindow 
                      onClose={() => setUiState(p => ({...p, soundboardOpen: false}))} 
                      WindowWrapperComponent={WindowWrapper}
                      currentFolderId={soundboardFolderId}
                      setCurrentFolderId={setSoundboardFolderId}
                  />
              )}
              {uiState.diceOpen && <DiceWindow onClose={() => setUiState(p => ({...p, diceOpen: false}))} WindowWrapperComponent={WindowWrapper} />}
            </div>
          )}
          {showUI && <ConfirmationModal />}
      </div>
  );
};