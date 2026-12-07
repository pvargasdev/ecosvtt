import React, { useState, useEffect } from 'react';
import { WindowHeader, Segmented } from '../ui/controls';
import { WINDOW_CLASS, WINDOW_TOP } from '../ui/styles';
import { useGame } from '../../context/GameContext';
import { ListMusic, Grid, Speaker } from 'lucide-react';
import { useTranslation } from '../../i18n';
import PlaylistView from './PlaylistView';
import PlayerBar from './PlayerBar';
import SFXGrid from './SFXGrid';

const SoundboardWindow = ({ onClose, containerRef, WindowWrapperComponent, currentFolderId, setCurrentFolderId }) => {
    const { soundboard, addPlaylist } = useGame();
    const [activeTab, setActiveTab] = useState('music');
    const t = useTranslation();

    useEffect(() => {
        if (soundboard.playlists.length === 0) {
            addPlaylist(t('soundboard.defaultPlaylist'));
        }
    }, [soundboard.playlists.length, addPlaylist, t]);

    const renderContent = () => {
        if (activeTab === 'music') {
            return (
                <PlaylistView 
                    currentFolderId={currentFolderId} 
                    setCurrentFolderId={setCurrentFolderId} 
                />
            );
        }
        return <SFXGrid />;
    };

    const Wrapper = WindowWrapperComponent || 'div';

    return (
        <Wrapper containerRef={containerRef} dragId="soundboard"
            className={`absolute ${WINDOW_TOP} right-4 bottom-4 w-[448px] z-40 flex flex-col overflow-hidden ${WINDOW_CLASS}`}
        >
            <WindowHeader icon={Speaker} title={t('toolbar.soundboard')} onClose={onClose} closeLabel={t('common.close')} />
            <div className="shrink-0 border-b border-glass-border px-4 py-2">
                <Segmented
                    value={activeTab}
                    onChange={setActiveTab}
                    items={[
                        { id: 'music', label: t('soundboard.musicTab'), icon: ListMusic },
                        { id: 'sfx', label: t('soundboard.sfxTab'), icon: Grid }
                    ]}
                />
            </div>

            <div className="flex-1 overflow-hidden relative flex flex-col min-h-0">
                {renderContent()}
            </div>

            {activeTab === 'music' && (
                <PlayerBar />
            )}
        </Wrapper>
    );
};

export default SoundboardWindow;