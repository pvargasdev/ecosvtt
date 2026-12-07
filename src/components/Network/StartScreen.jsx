import React, { useState, useEffect } from 'react';
import { Monitor, Wifi, LogIn, ArrowLeft, ArrowRight, Settings, Maximize, LogOut, Loader2 } from 'lucide-react';
import Logo from '../../assets/logo2.png';
import SettingsModal from '../MainMenu/SettingsModal';
import { useTranslation } from '../../i18n';
import { useNetwork } from '../../network';
import { normalizeRoomCode } from '../../network/protocol';
import NetworkCompatibility from './NetworkCompatibility';
import { APP_VERSION } from '../../config/app';

const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen();
};

const quitApp = () => {
    if (window.electron?.quit) window.electron.quit();
    else window.close();
};

// Card de modo de jogo. A parte de baixo tem altura fixa (título numa linha e
// descrição em até 3 linhas), então o título fica sempre na mesma posição,
// independente do tamanho do texto em cada idioma.
const OptionCard = ({ icon, tag, title, description, onClick }) => {
    const t = useTranslation();
    return (
        <button
            onClick={onClick}
            className="group relative flex h-[320px] w-[272px] shrink-0 flex-col rounded-xl border border-glass-border bg-surface p-6 text-left transition-colors hover:border-white/20 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
            <span className="text-xs text-text-muted">{tag}</span>
            <div className="flex flex-1 items-center justify-center text-text-secondary transition-colors group-hover:text-text-main">
                {icon}
            </div>
            <div className="flex h-[112px] flex-col">
                <h2 className="truncate text-lg font-medium leading-7 text-text-main">{title}</h2>
                <p className="mt-1 line-clamp-3 h-[56px] text-xs leading-[18px] text-text-muted">{description}</p>
                <span className="mt-auto flex items-center gap-2 text-xs text-text-secondary opacity-0 transition-opacity group-hover:opacity-100">
                    {t('start.choose')} <ArrowRight size={12} />
                </span>
            </div>
        </button>
    );
};

const JoinPanel = ({ onBack }) => {
    const t = useTranslation();
    const { joinRoom, playerName } = useNetwork();
    const [name, setName] = useState(playerName);
    const [code, setCode] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const normalized = normalizeRoomCode(code);
    const canJoin = !!normalized && name.trim().length > 0 && !isSubmitting;

    const handleCodeChange = (value) => {
        const clean = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
        setCode(clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean);
    };

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onBack(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onBack]);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!canJoin) return;
        setIsSubmitting(true);
        joinRoom(normalized, name);
    };

    return (
        <form onSubmit={handleSubmit} className="relative w-full max-w-md bg-surface border border-glass-border rounded-xl shadow-2xl p-8 animate-in fade-in duration-200">
            <button type="button" onClick={onBack} className="relative flex items-center gap-2 text-xs text-text-muted hover:text-white transition mb-6 font-medium">
                <ArrowLeft size={14} /> {t('common.back')}
            </button>
            <h2 className="text-xl font-medium text-text-main mb-1">{t('start.joinTitle')}</h2>
            <p className="text-xs text-text-muted mb-8">{t('start.joinSubtitle')}</p>

            <label className="text-xs text-text-secondary">{t('start.yourName')}</label>
            <input
                autoFocus={!name}
                value={name}
                maxLength={32}
                onChange={e => setName(e.target.value)}
                placeholder={t('start.namePlaceholder')}
                className="w-full bg-transparent border-b border-white/10 py-2 mb-6 text-lg font-medium text-white outline-none focus:border-white/30 transition-colors placeholder-white/10"
            />

            <label className="text-xs text-text-secondary">{t('start.roomCode')}</label>
            <input
                autoFocus={!!name}
                value={code}
                onChange={e => handleCodeChange(e.target.value)}
                placeholder="ABCD-1234"
                spellCheck={false}
                className="w-full bg-transparent border-b border-white/10 py-2 mb-8 text-3xl font-mono font-medium text-white outline-none focus:border-white/30 transition-colors placeholder-white/10 "
            />

            <button
                type="submit"
                disabled={!canJoin}
                className="w-full py-3 bg-white rounded-lg text-black font-medium hover:bg-white/90 transition-colors text-xs flex items-center justify-center gap-2 disabled:opacity-30 disabled:hover:bg-neon-green disabled:cursor-not-allowed"
            >
                {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <LogIn size={14} />} {t('start.join')}
            </button>

            <NetworkCompatibility compact className="mt-5" />
        </form>
    );
};

const StartScreen = () => {
    const t = useTranslation();
    const { chooseLocal, startHosting } = useNetwork();
    const [isJoining, setIsJoining] = useState(false);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);

    // Atalhos 1, 2 e 3 para escolher o modo.
    useEffect(() => {
        if (isJoining || isSettingsOpen) return;
        const onKey = (e) => {
            if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
            const actions = { 1: chooseLocal, 2: startHosting, 3: () => setIsJoining(true) };
            if (!actions[e.key]) return;
            // Evita que a tecla do atalho seja digitada no campo que recebe o foco em seguida.
            e.preventDefault();
            actions[e.key]();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isJoining, isSettingsOpen, chooseLocal, startHosting]);

    return (
        <div className="w-full h-screen bg-surface text-white overflow-hidden flex flex-col relative font-inter animate-in fade-in duration-700 select-none">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_#1f1f23_0%,_#000000_100%)] pointer-events-none" />
            <div
                className="absolute inset-0 opacity-[0.15] pointer-events-none"
                style={{
                    backgroundImage: 'radial-gradient(circle, #555 1px, transparent 1px)',
                    backgroundSize: '32px 32px',
                    maskImage: 'radial-gradient(ellipse at center, black 20%, transparent 70%)',
                    WebkitMaskImage: 'radial-gradient(ellipse at center, black 20%, transparent 70%)'
                }}
            />

            <div className="relative z-10 px-8 pt-8 pb-2 shrink-0">
                <img src={Logo} alt="EcosVTT" className="h-8" />
            </div>

            <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-8 overflow-y-auto scrollbar-thin">
                {isJoining ? (
                    <JoinPanel onBack={() => setIsJoining(false)} />
                ) : (
                    <div className="flex flex-col items-center animate-in fade-in slide-in-from-bottom-2 duration-500">
                        <h1 className="font-rajdhani font-medium text-3xl text-white mb-10 text-center">{t('start.howToPlay')}</h1>
                        <div className="flex flex-wrap justify-center gap-6">
                            <OptionCard icon={<Monitor size={32} strokeWidth={1.5} />} tag={t('start.tags.local')} title={t('start.localTitle')} description={t('start.localDesc')} onClick={chooseLocal} />
                            <OptionCard icon={<Wifi size={32} strokeWidth={1.5} />} tag={t('start.tags.host')} title={t('start.hostTitle')} description={t('start.hostDesc')} onClick={startHosting} />
                            <OptionCard icon={<LogIn size={32} strokeWidth={1.5} />} tag={t('start.tags.join')} title={t('start.joinCardTitle')} description={t('start.joinDesc')} onClick={() => setIsJoining(true)} />
                        </div>
                        <div className="h-12 flex items-start justify-center mt-6">
                            <NetworkCompatibility />
                        </div>
                    </div>
                )}
            </div>

            <div className="relative z-10 px-8 py-6 flex items-center justify-between shrink-0 text-text-muted">
                <span className="text-[11px] font-mono ">{APP_VERSION}</span>
                <div className="flex items-center gap-4">
                    <button onClick={() => setIsSettingsOpen(true)} className="p-2 rounded hover:text-white hover:bg-white/5 transition" title={t('settings.title')}><Settings size={14} /></button>
                    <button onClick={toggleFullscreen} className="p-2 rounded hover:text-white hover:bg-white/5 transition" title={t('mainMenu.fullscreen')}><Maximize size={14} /></button>
                    <button onClick={quitApp} className="p-2 rounded hover:text-red-500 hover:bg-red-500/10 transition" title={t('mainMenu.quit')}><LogOut size={14} /></button>
                </div>
            </div>

            {isSettingsOpen && <SettingsModal onClose={() => setIsSettingsOpen(false)} />}
        </div>
    );
};

export default StartScreen;
