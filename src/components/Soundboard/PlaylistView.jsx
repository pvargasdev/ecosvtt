import React, { useState, useRef } from 'react';
import { useGame } from '../../context/GameContext';
import { Music, Trash2, Plus, Loader2, Search, X, ArrowLeft, Link2Off, Folder, FolderPlus, CornerLeftUp, Check, Edit2 } from 'lucide-react';
import { useTranslation } from '../../i18n';
import AudioLibraryModal from './AudioLibraryModal';
import { useLoudnessStatus } from '../../audio/useLoudnessStatus';

const TrackItem = ({ track, isCurrent, isPlaying, isDeleting, onDeleteClick, onPlayClick, onCancelDelete, onConfirmDelete, playlistId, isMissing, onEnterFolder, onMove, onRename }) => {
    const [isDragOver, setIsDragOver] = useState(false);
    const [isRenaming, setIsRenaming] = useState(false);
    const [renameVal, setRenameVal] = useState(track.title);
    const t = useTranslation();
    const loudness = useLoudnessStatus(track.type === 'folder' ? null : track.fileId);
    
    const isFolder = track.type === 'folder';

    const handleDragStart = (e) => {
        if (isDeleting || isRenaming) {
            e.preventDefault();
            return;
        }
        e.dataTransfer.setData('application/json', JSON.stringify({ 
            type: 'playlist_item', 
            id: track.id,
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
        try {
            const data = JSON.parse(e.dataTransfer.getData('application/json'));
            if (data.type === 'playlist_item' && data.id !== track.id) {
                onMove(playlistId, data.id, track.id);
            }
        } catch (err) {
            console.error(err);
        }
    };

    const handleRenameSubmit = () => {
        if (renameVal.trim()) {
            onRename(playlistId, track.id, renameVal);
        } else {
            setRenameVal(track.title);
        }
        setIsRenaming(false);
    };

    const rowHeightClass = "h-[42px] mb-1 px-2";

    if (isDeleting) {
        return (
            <div className={`${rowHeightClass} rounded bg-red-900/30 border border-red-500/50 flex justify-between items-center animate-in fade-in select-none`}>
                <div className="flex items-center gap-2 min-w-0">
                    <Trash2 size={14} className="text-red-500 shrink-0" />
                    <span className="text-white text-xs font-medium truncate">
                        Excluir {isFolder ? 'pasta' : 'faixa'}?
                    </span>
                </div>
                <div className="flex gap-1 shrink-0 items-center">
                    <button 
                        onClick={(e)=>{e.stopPropagation(); onCancelDelete(e);}} 
                        className="p-1.5 rounded bg-black/40 hover:bg-white/20 text-text-muted hover:text-white flex items-center transition-colors"
                        title={t('common.cancel')}
                    >
                        <ArrowLeft size={14}/>
                    </button>
                    <button 
                        onClick={(e)=>{e.stopPropagation(); onConfirmDelete(e);}} 
                        className="p-1.5 rounded bg-red-600 hover:bg-red-500 text-white flex items-center transition-colors shadow-lg shadow-red-900/20"
                        title={t('common.confirm')}
                    >
                        <Check size={14}/>
                    </button>
                </div>
            </div>
        );
    }

    if (isRenaming) {
        return (
            <div className={`${rowHeightClass} rounded bg-white/10 border border-white/30 flex justify-between items-center animate-in fade-in select-none`}>
                <input 
                    autoFocus
                    className="bg-transparent border-none outline-none text-white text-sm font-medium w-full min-w-0 placeholder-text-muted"
                    value={renameVal}
                    onChange={(e) => setRenameVal(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRenameSubmit();
                        if (e.key === 'Escape') { setIsRenaming(false); setRenameVal(track.title); }
                    }}
                    onClick={(e) => e.stopPropagation()}
                />
                <div className="flex gap-1 shrink-0 items-center ml-2">
                    <button 
                        onClick={(e) => { e.stopPropagation(); setIsRenaming(false); setRenameVal(track.title); }} 
                        className="p-1.5 rounded bg-black/40 hover:bg-white/20 text-text-muted hover:text-white flex items-center transition-colors"
                        title={t('common.cancel')}
                    >
                        <ArrowLeft size={14}/>
                    </button>
                    <button 
                        onClick={(e) => { e.stopPropagation(); handleRenameSubmit(); }} 
                        className="p-1.5 rounded bg-white hover:bg-white/90 text-black flex items-center transition-colors"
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
                if (isFolder) onEnterFolder(track.id);
                else if (!isMissing) onPlayClick({ ...track, isPlaying: true }, playlistId);
            }}
            className={`
                ${rowHeightClass} flex items-center cursor-pointer border-l-2 group rounded select-none relative gap-2 transition
                ${isDragOver 
                    ? 'bg-white/10 border-white/30 z-10' 
                    : isCurrent 
                        ? 'border-white/30 bg-white/5' 
                        : 'border-transparent hover:bg-white/5 hover:border-white/20'
                }
                ${isMissing ? 'opacity-60 bg-red-900/10' : ''}
            `}
        >

            <div className="w-5 flex justify-center shrink-0">
                {isFolder ? (
                    <Folder size={18} className={`${isDragOver ? 'text-white' : 'text-text-secondary'}`} fill={isDragOver ? "currentColor" : "none"}/>
                ) : isMissing ? (
                    <Link2Off size={16} className="text-red-500" />
                ) : isPlaying ? (
                    <div className="flex gap-[2px] h-3 items-end">
                        <div className="w-[2px] bg-accent animate-[bounce_1s_infinite] h-2"></div>
                        <div className="w-[2px] bg-accent animate-[bounce_1.2s_infinite] h-3"></div>
                        <div className="w-[2px] bg-accent animate-[bounce_0.8s_infinite] h-1"></div>
                    </div>
                ) : (
                    <Music size={14} className="text-text-muted group-hover:text-white"/>
                )}
            </div>

            <div className={`flex flex-col min-w-0 flex-1 justify-center ${isFolder ? 'pr-16' : ''}`}>
                <span className={`text-sm font-medium truncate leading-tight ${isCurrent && !isFolder ? 'text-accent' : 'text-text-secondary group-hover:text-white'} ${isFolder ? 'font-medium text-white' : ''}`}>
                    {track.title}
                </span>
                {loudness === 'pending' && (
                    <span className="mt-0.5 flex items-center gap-1 text-[11px] leading-tight text-text-muted" title={t('soundboard.levelingTip')}>
                        <Loader2 size={10} className="animate-spin" /> {t('soundboard.leveling')}
                    </span>
                )}
            </div>

            {!isFolder && (
                <div className="text-[12px] text-text-muted font-mono shrink-0 w-10 text-right group-hover:opacity-0 transition-opacity">
                     {Math.floor(track.duration / 60)}:{(Math.floor(track.duration % 60)).toString().padStart(2, '0')}
                </div>
            )}

            <div className="h-8 flex items-center justify-end shrink-0 gap-1 absolute right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                {isFolder && (
                    <button 
                        onClick={(e) => { e.stopPropagation(); setIsRenaming(true); }}
                        className="p-1.5 text-text-muted hover:text-white hover:bg-white/10 rounded-md transition-colors"
                        title={t('soundboard.renameFolder')}
                    >
                        <Edit2 size={14} />
                    </button>
                )}
                
                <button 
                    onClick={(e) => { e.stopPropagation(); onDeleteClick(e); }}
                    className="p-1.5 text-text-muted hover:text-red-500 hover:bg-white/10 rounded-md transition-colors"
                    title={isFolder ? t('soundboard.deleteFolder') : t('soundboard.deleteTrack')}
                >
                    <Trash2 size={14} />
                </button>
            </div>
        </div>
    );
};

const PlaylistView = ({ currentFolderId, setCurrentFolderId }) => {
    const { soundboard, addTrackToPlaylist, addTrackFolder, moveTrackItem, playTrack, removeTrack, availableFiles, renameTrackItem } = useGame();
    const [isLibraryOpen, setIsLibraryOpen] = useState(false);
    const t = useTranslation();
    const [isUploading, setIsUploading] = useState(false);
    const [deletingId, setDeletingId] = useState(null); 
    const [searchQuery, setSearchQuery] = useState(""); 
    
    const [isBreadcrumbActive, setIsBreadcrumbActive] = useState(false);
    
    const activePlaylist = soundboard.playlists[0] || { id: 'default', name: t('soundboard.generalPlaylist'), tracks: [] };
    const playlistId = activePlaylist.id;

    const getAudioDuration = (file) => {
        return new Promise((resolve) => {
            const objectUrl = URL.createObjectURL(file);
            const audio = new Audio(objectUrl);
            audio.onloadedmetadata = () => { URL.revokeObjectURL(objectUrl); resolve(audio.duration); };
            audio.onerror = () => { URL.revokeObjectURL(objectUrl); resolve(0); };
        });
    };

    const handleAddAudio = async (items) => {
        setIsUploading(true);
        try {
            for (const item of items) {
                if (item instanceof File) {
                    const duration = await getAudioDuration(item);
                    await addTrackToPlaylist(playlistId, item, duration, currentFolderId); 
                } 
                else if (typeof item === 'string') {
                    await addTrackToPlaylist(playlistId, item, 0, currentFolderId);
                }
            }
        } catch (error) {
            console.error(error);
        } finally {
            setIsUploading(false);
        }
    };

    const handleCreateFolder = () => {
        addTrackFolder(playlistId, t('common.newFolder'), currentFolderId);
    };

    const handleDropOnBreadcrumb = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsBreadcrumbActive(false);

        try {
            const data = JSON.parse(e.dataTransfer.getData('application/json'));
            if (data.type === 'playlist_item') {
                const currentFolder = activePlaylist.tracks.find(t => t.id === currentFolderId);
                const targetId = currentFolder ? (currentFolder.parentId || null) : null;
                
                if (data.id !== targetId) {
                    moveTrackItem(playlistId, data.id, targetId);
                }
            }
        } catch (err) {
            console.error(err);
        }
    };

    const normalizeText = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    
    let displayTracks = [];
    if (searchQuery) {
        displayTracks = activePlaylist.tracks.filter(track => normalizeText(track.title).includes(normalizeText(searchQuery)));
    } else {
        displayTracks = activePlaylist.tracks.filter(track => {
            const pId = track.parentId || null;
            return pId === currentFolderId;
        });
    }

    displayTracks.sort((a, b) => {
        if (a.type === 'folder' && b.type !== 'folder') return -1;
        if (a.type !== 'folder' && b.type === 'folder') return 1;
        return a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' });
    });

    const currentFolderName = currentFolderId 
        ? activePlaylist.tracks.find(track => track.id === currentFolderId)?.title || t('common.folder')
        : "";

    const showBreadcrumb = currentFolderId !== null && !searchQuery;

    return (
        <>
            <div className="flex flex-col h-full overflow-hidden" onClick={() => setDeletingId(null)}>
                <div className="flex flex-col border-b border-white/5 shrink-0">
                    <div className="p-4 pb-2 flex justify-between items-center">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-white/5 border border-white/10 rounded flex items-center justify-center">
                                <Music size={20} className="text-white/50" />
                            </div>
                            <div>
                                <h3 className="text-sm font-medium text-text-main leading-none">{t('soundboard.soundtrack')}</h3>
                                <p className="mt-1 text-xs text-text-muted">{t('soundboard.itemCount', { count: activePlaylist.tracks.length })}</p>
                            </div>
                        </div>
                        
                        <div className="flex gap-1">
                            <button 
                                onClick={(e) => { e.stopPropagation(); handleCreateFolder(); }}
                                className="px-2 py-1.5 bg-white/5 text-text-secondary border border-white/10 rounded hover:bg-white/10 hover:text-white transition flex items-center gap-2 text-xs font-medium"
                                title={t('common.newFolder')}
                            >
                                <FolderPlus size={14} />
                            </button>
                            <button 
                                onClick={(e) => { e.stopPropagation(); setIsLibraryOpen(true); }}
                                disabled={isUploading}
                                className={`px-3 py-1.5 bg-white/5 text-white border border-white/10 rounded hover:bg-white/10 transition flex items-center gap-2 text-xs font-medium ${isUploading ? 'opacity-50 cursor-wait' : ''}`}
                            >
                                {isUploading ? <Loader2 size={14} className="animate-spin"/> : <Plus size={14} />} 
                                {isUploading ? t('common.loading') : t('soundboard.add')}
                            </button>
                        </div>
                    </div>

                    <div className="px-4 pb-3">
                        <div className="relative group">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <Search size={14} className="text-text-muted group-focus-within:text-white transition-colors"/>
                            </div>
                            <input 
                                type="text"
                                placeholder={t('soundboard.searchTrack')}
                                className="block w-full pl-9 pr-8 py-1.5 bg-black/40 border border-white/10 rounded-lg text-xs text-white placeholder-text-muted focus:border-white/30 focus:bg-black/60 focus:ring-1 focus:ring-white/10 outline-none transition"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                            {searchQuery && (
                                <button onClick={() => setSearchQuery("")} className="absolute inset-y-0 right-0 pr-2 flex items-center text-text-muted hover:text-white">
                                    <X size={12} />
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                <div 
                    className={`
                        border-b shrink-0 z-10 flex items-center px-2 gap-2 text-xs relative overflow-hidden
                        ${showBreadcrumb ? 'max-h-12 opacity-100 py-2 translate-y-0' : 'max-h-0 opacity-0 py-0 -translate-y-2 pointer-events-none'}
                        ${isBreadcrumbActive 
                            ? 'bg-white/10 border-white/30' 
                            : 'bg-black/40 border-white/5'
                        }
                    `}
                    onDragOver={(e) => { 
                        e.preventDefault(); 
                        e.stopPropagation(); 
                        setIsBreadcrumbActive(true); 
                    }}
                    onDragLeave={() => setIsBreadcrumbActive(false)}
                    onDrop={handleDropOnBreadcrumb}
                >
                    <div className={`absolute inset-0 flex items-center justify-center bg-black/80 backdrop-blur-[1px] z-30 transition-opacity duration-200 pointer-events-none ${isBreadcrumbActive ? 'opacity-100' : 'opacity-0'}`}>
                        <div className="flex items-center gap-2 text-text-secondary font-medium">
                            <CornerLeftUp size={18} strokeWidth={3} />
                            <span className=" text-[11px]">{t('common.moveToParentFolder')}</span>
                        </div>
                    </div>

                    <button 
                        onClick={() => {
                            const curr = activePlaylist.tracks.find(t => t.id === currentFolderId);
                            setCurrentFolderId(curr?.parentId || null);
                        }}
                        className="p-1.5 bg-white/10 rounded hover:bg-white/20 text-white flex items-center gap-1 transition-colors shrink-0 z-10"
                        title={t('common.back')}
                    >
                        <CornerLeftUp size={14}/>
                    </button>
                    <div className="flex-1 min-w-0 z-10">
                        <div className="text-[11px] text-accent font-medium leading-none mb-0.5">{t('common.currentFolder')}</div>
                        <div className="font-mono text-white truncate leading-none font-medium">{currentFolderName}</div>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2 scrollbar-thin">
                    {activePlaylist.tracks.length === 0 && !searchQuery ? (
                        <div className="flex flex-col items-center justify-center h-40 text-text-muted opacity-50">
                            <Music size={48} className="mb-2 stroke-1"/>
                            <p className="text-sm">{t('soundboard.noMusic')}</p>
                        </div>
                    ) : displayTracks.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-20 text-text-muted opacity-50">
                            <p className="text-xs">{searchQuery ? t('soundboard.nothingFound', { query: searchQuery }) : t('soundboard.emptyFolder')}</p>
                        </div>
                    ) : (
                        <div className="flex flex-col">
                            {displayTracks.map((track) => {
                                const isCurrent = soundboard.activeTrack?.id === track.id;
                                const isPlaying = isCurrent && soundboard.activeTrack?.isPlaying;
                                const isDeleting = deletingId === track.id;
                                const isMissing = track.type !== 'folder' && track.fileId && availableFiles && !availableFiles.has(track.fileId);

                                return (
                                    <TrackItem 
                                        key={track.id} 
                                        track={track} 
                                        isCurrent={isCurrent} 
                                        isPlaying={isPlaying} 
                                        isDeleting={isDeleting} 
                                        playlistId={playlistId} 
                                        isMissing={isMissing} 
                                        onPlayClick={playTrack} 
                                        onEnterFolder={setCurrentFolderId}
                                        onMove={moveTrackItem}
                                        onRename={renameTrackItem}
                                        onDeleteClick={(e) => { e.stopPropagation(); setDeletingId(track.id); }} 
                                        onCancelDelete={(e) => { e.stopPropagation(); setDeletingId(null); }} 
                                        onConfirmDelete={(e) => { e.stopPropagation(); removeTrack(playlistId, track.id); setDeletingId(null); }} 
                                    />
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            <AudioLibraryModal 
                isOpen={isLibraryOpen}
                category="music"
                onClose={() => setIsLibraryOpen(false)}
                onSelect={handleAddAudio}
                acceptMultiple={true}
            />
        </>
    );
};

export default PlaylistView;