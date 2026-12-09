import React, { createContext, useState, useContext, useEffect, useCallback, useRef } from 'react';
import { imageDB } from './db';
import { audioDB } from './audioDb'; 
import JSZip from 'jszip'; 
import { saveAs } from 'file-saver'; 
import { getSystemDefaultState } from '../systems';
import { translate } from '../i18n'; 
import { getLighting } from '../lighting/model';

const STORAGE_CHARACTERS_KEY = 'ecos_vtt_chars_v6';
const STORAGE_ADVENTURES_KEY = 'ecos_vtt_adventures_v3'; 
const PRESETS_KEY = 'ecos_vtt_presets_v1';
const ACTIVE_PRESET_KEY = 'ecos_vtt_active_preset_id';
const ACTIVE_TOOL_KEY = 'ecos_vtt_active_tool';
const STORAGE_CUSTOM_SYSTEMS_KEY = 'ecos_vtt_custom_systems_v1';

// Exportado para a camada de rede poder fornecer uma versão do jogo vista pelo jogador.
// eslint-disable-next-line react-refresh/only-export-components
export const GameContext = createContext({});

export const GameProvider = ({ children }) => {
  const queryParams = new URLSearchParams(window.location.search);
  const isGMWindow = queryParams.get('mode') === 'gm';
  const urlAdvId = queryParams.get('advId');

  const [isDataLoaded, setIsDataLoaded] = useState(false);
  
  const [characters, setCharacters] = useState([]);
  const [presets, setPresets] = useState([]);
  const [adventures, setAdventures] = useState([]);
  const [customSystems, setCustomSystems] = useState([]);
  
  const [activePresetId, setActivePresetId] = useState(null);
  const [activeTool, setActiveTool] = useState('select');
  
  const [internalActiveAdventureId, setInternalActiveAdventureId] = useState(null);
  const [isGMWindowOpen, setIsGMWindowOpen] = useState(false);
  
  const [isSystemBuilderOpen, setIsSystemBuilderOpen] = useState(false);

  const [availableFiles, setAvailableFiles] = useState(new Set());

  const broadcastChannel = useRef(null);
  const isRemoteUpdate = useRef(false); 
  // Sincronização entre janelas (principal ↔ Janela do Mestre). Desligada quando este
  // app é um jogador numa sala online, que não deve ler nem alterar os dados locais.
  const crossWindowSyncRef = useRef(true);
  const setCrossWindowSyncEnabled = useCallback((enabled) => { crossWindowSyncRef.current = enabled; }, []);

  // Modo arquivo (Electron): cada aventura vive num arquivo .ecosvtt e o menu
  // guarda só ponteiros para eles. No navegador continua o armazenamento antigo.
  const fileApi = !isGMWindow ? window.electron?.adventures : null;
  const fileMode = !!fileApi;
  const [library, setLibrary] = useState([]);
  const [libraryNotice, setLibraryNotice] = useState(null);
  const [autoOpenEntryId, setAutoOpenEntryId] = useState(null);
  const activeEntryIdRef = useRef(null);
  const lastSavedAdventureRef = useRef(null);
  const saveTimerRef = useRef(null);
  const pendingFilesRef = useRef([]);

  const [brushSize, setBrushSize] = useState(5);
  const [brushColor, setBrushColor] = useState('#ffffffff');
  
  const stateRef = useRef({ adventures, characters, presets, customSystems, activeAdventureId: internalActiveAdventureId, isDataLoaded });

  useEffect(() => {
    stateRef.current = { adventures, characters, presets, customSystems, activeAdventureId: internalActiveAdventureId, isDataLoaded };
  }, [adventures, characters, presets, customSystems, internalActiveAdventureId, isDataLoaded]);

  const handleIncomingMessage = useCallback((type, data) => {
      if (!crossWindowSyncRef.current) return;
      if (type === 'REQUEST_FULL_SYNC') {
          const current = stateRef.current;
          if (!isGMWindow && current.isDataLoaded) {
              const payload = { 
                  adventures: current.adventures, 
                  characters: current.characters, 
                  presets: current.presets, 
                  customSystems: current.customSystems,
                  activeAdventureId: current.activeAdventureId
              };
              if (window.electron) {
                  window.electron.sendSync('FULL_SYNC_RESPONSE', payload);
              } else if (broadcastChannel.current) {
                  broadcastChannel.current.postMessage({ type: 'FULL_SYNC_RESPONSE', data: payload, from: isGMWindow ? 'gm' : 'main' });
              }
          }
          return;
      }

      if (type === 'FULL_SYNC_RESPONSE') {
          if (isGMWindow) {
              isRemoteUpdate.current = true;
              setAdventures(data.adventures || []);
              setCharacters(data.characters || []);
              setPresets(data.presets || []);
              setCustomSystems(data.customSystems || []);
              setInternalActiveAdventureId(urlAdvId || data.activeAdventureId);
              setIsDataLoaded(true); 
              setTimeout(() => { isRemoteUpdate.current = false; }, 100);
          }
          return;
      }

      isRemoteUpdate.current = true;
      switch (type) {
          case 'SYNC_ADVENTURES': setAdventures(data); break;
          case 'SYNC_CHARACTERS': setCharacters(data); break;
          case 'SYNC_PRESETS': setPresets(data); break;
          case 'SYNC_CUSTOM_SYSTEMS': setCustomSystems(data); break;
          case 'SYNC_ACTIVE_ADV_ID': setInternalActiveAdventureId(data); break;
          case 'TRIGGER_SFX': window.dispatchEvent(new CustomEvent('ecos-sfx-trigger', { detail: data })); break;
          case 'DICE_ROLL': window.dispatchEvent(new CustomEvent('ecos-dice-roll', { detail: data })); break;
          case 'DICE_CLEAR': window.dispatchEvent(new CustomEvent('ecos-dice-clear', { detail: data })); break;
      }
      setTimeout(() => { isRemoteUpdate.current = false; }, 50);
  }, [isGMWindow, urlAdvId]); 

  useEffect(() => {
      broadcastChannel.current = new BroadcastChannel('ecos_vtt_sync');
      const ownRole = isGMWindow ? 'gm' : 'main';
      broadcastChannel.current.onmessage = (event) => {
          // A sincronização é entre a janela principal e a Janela do Mestre; duas abas
          // principais abertas ao mesmo tempo não devem sobrescrever uma à outra.
          if (event.data.from === ownRole) return;
          handleIncomingMessage(event.data.type, event.data.data);
      };

      if (window.electron && window.electron.onSync) {
          window.electron.onSync(({ type, data }) => {
              handleIncomingMessage(type, data);
          });
      }

      if (isGMWindow) {
          if (window.electron && window.electron.sendSync) {
              window.electron.sendSync('REQUEST_FULL_SYNC', null);
          } else {
              broadcastChannel.current.postMessage({ type: 'REQUEST_FULL_SYNC', from: 'gm' });
          }
      }

      if (!isGMWindow && window.electron?.onGMStatusChange) {
          window.electron.onGMStatusChange((isOpen) => setIsGMWindowOpen(isOpen));
      }

      return () => {
          if (broadcastChannel.current) broadcastChannel.current.close();
      };
  }, [handleIncomingMessage, isGMWindow]); 

  const broadcast = (type, data) => {
      if (!isRemoteUpdate.current && isDataLoaded && crossWindowSyncRef.current) {
          if (window.electron && window.electron.sendSync) {
              window.electron.sendSync(type, data);
          } 
          else if (broadcastChannel.current) {
              broadcastChannel.current.postMessage({ type, data, from: isGMWindow ? 'gm' : 'main' });
          }
      }
  };

  const loadData = async (key) => {
      if (window.electron) {
          try { return await window.electron.readJson(key); } catch { return null; }
      } else {
          try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
      }
  };

  const saveData = async (key, data) => {
      if (!isDataLoaded) return; 
      if (isGMWindow) return;

      let dataToSave = data;
      if (key === STORAGE_ADVENTURES_KEY && Array.isArray(data)) {
          dataToSave = data.map(adv => {
              if (adv.soundboard && adv.soundboard.activeTrack) {
                  return {
                      ...adv,
                      soundboard: {
                          ...adv.soundboard,
                          activeTrack: null 
                      }
                  };
              }
              return adv;
          });
      }

      if (window.electron) {
          const cleanData = JSON.parse(JSON.stringify(dataToSave));
          await window.electron.writeJson(key, cleanData);
      } else {
          try { localStorage.setItem(key, JSON.stringify(dataToSave)); } 
          catch (e) { if (e.name === 'QuotaExceededError') console.error("LocalStorage cheio."); }
      }
  };

  const renameTrackItem = useCallback((playlistId, trackId, newName) => {
      if (!internalActiveAdventureId) return;
      if (!newName || !newName.trim()) return;

      setActiveAdvSoundboard(prev => ({
          ...prev,
          playlists: prev.playlists.map(pl => {
              if (pl.id !== playlistId) return pl;
              return {
                  ...pl,
                  tracks: pl.tracks.map(t => t.id === trackId ? { ...t, title: newName } : t)
              };
          })
      }));
  }, [internalActiveAdventureId]);

  useEffect(() => {
      if (isGMWindow) return;

      const init = async () => {
          const loadedChars = await loadData(STORAGE_CHARACTERS_KEY) || [];
          const loadedPresets = await loadData(PRESETS_KEY) || [];
          let loadedAdventures = fileMode ? [] : (await loadData(STORAGE_ADVENTURES_KEY) || []);
          if (fileMode) {
              const res = await fileApi.list();
              setLibrary(res.entries || []);
              if (res.notice) setLibraryNotice({ type: 'migration', ...res.notice });
              pendingFilesRef.current = res.pendingFiles || [];
          }
          const loadedSystems = await loadData(STORAGE_CUSTOM_SYSTEMS_KEY) || [];
          
          loadedAdventures = loadedAdventures.map(adv => {
              if (adv.soundboard) {
                  return {
                      ...adv,
                      soundboard: {
                          ...adv.soundboard,
                          activeTrack: null, 
                          playlists: adv.soundboard.playlists.map(pl => ({
                             ...pl,
                             tracks: pl.tracks.map(t => ({ ...t, isPlaying: false })) 
                          }))
                      }
                  };
              }
              return adv;
          });

          let loadedTool = 'select';
          let loadedActivePreset = null;

          if (window.electron) {
              const settings = await window.electron.readJson('ecos_settings') || {};
              loadedTool = settings.activeTool || 'select';
              loadedActivePreset = settings.activePresetId || null;
          } else {
              loadedTool = localStorage.getItem(ACTIVE_TOOL_KEY) || 'select';
              loadedActivePreset = localStorage.getItem(ACTIVE_PRESET_KEY) || null;
          }

          setCharacters(loadedChars);
          setPresets(loadedPresets);
          setAdventures(loadedAdventures);
          setActiveTool(loadedTool);
          setActivePresetId(loadedActivePreset);
          setCustomSystems(loadedSystems);

          setIsDataLoaded(true);
      };

      init();
  }, [isGMWindow]);
  
  useEffect(() => { 
      saveData(STORAGE_CHARACTERS_KEY, characters);
      broadcast('SYNC_CHARACTERS', characters); 
  }, [characters, isDataLoaded]);

  useEffect(() => { 
      saveData(PRESETS_KEY, presets);
      broadcast('SYNC_PRESETS', presets);
  }, [presets, isDataLoaded]);

  useEffect(() => { 
    saveData(STORAGE_CUSTOM_SYSTEMS_KEY, customSystems);
    broadcast('SYNC_CUSTOM_SYSTEMS', customSystems); 
  }, [customSystems, isDataLoaded]);

  useEffect(() => {
      if (!fileMode) saveData(STORAGE_ADVENTURES_KEY, adventures);
      broadcast('SYNC_ADVENTURES', adventures);
  }, [adventures, isDataLoaded]);

  // --- Aventuras em arquivo -------------------------------------------------
  const refreshLibrary = useCallback(async () => {
      if (!fileMode) return;
      const res = await fileApi.list();
      setLibrary(res.entries || []);
      if (res.notice) setLibraryNotice({ type: 'migration', ...res.notice });
  }, [fileMode]);

  // Salva a aventura aberta no seu arquivo. Só a "cauda" do arquivo é reescrita,
  // então dá para salvar com frequência mesmo em aventuras grandes.
  const persistActiveAdventure = useCallback(async () => {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
      const entryId = activeEntryIdRef.current;
      const { adventures: advs, activeAdventureId } = stateRef.current;
      const adv = advs.find(a => a.id === activeAdventureId) || advs[0];
      if (!fileMode || !entryId || !adv || adv === lastSavedAdventureRef.current) return;
      lastSavedAdventureRef.current = adv;
      const clean = adv.soundboard ? { ...adv, soundboard: { ...adv.soundboard, activeTrack: null } } : adv;
      const res = await fileApi.save(entryId, clean);
      if (res?.error) setLibraryNotice({ type: 'error', key: res.error === 'missing' ? 'files.errors.saveMissing' : 'files.errors.saveFailed' });
  }, [fileMode]);

  useEffect(() => {
      if (!fileMode || !isDataLoaded || !activeEntryIdRef.current) return;
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(persistActiveAdventure, 800);
  }, [adventures, isDataLoaded, fileMode, persistActiveAdventure]);

  // Ao fechar o programa, termina de salvar antes de a janela sumir.
  useEffect(() => {
      if (!fileMode) return;
      window.electron.onBeforeClose(async () => {
          try { await persistActiveAdventure(); } finally { window.electron.readyToClose(); }
      });
  }, [fileMode, persistActiveAdventure]);

  const normalizeLoadedAdventure = (adv) => ({
      ...adv,
      scenes: (adv.scenes || []).map(s => ({ ...s, tokens: s.tokens || [], fogOfWar: s.fogOfWar || [], pins: s.pins || [] })),
      soundboard: adv.soundboard ? {
          ...adv.soundboard,
          activeTrack: null,
          playlists: (adv.soundboard.playlists || []).map(pl => ({ ...pl, tracks: (pl.tracks || []).map(t => ({ ...t, isPlaying: false })) }))
      } : { ...defaultSoundboardState }
  });

  // Carrega o arquivo de uma entrada da biblioteca (sem ainda entrar na aventura).
  const loadAdventureEntry = useCallback(async (entryId) => {
      if (!fileMode) return { error: 'invalid' };
      await persistActiveAdventure();
      const res = await fileApi.open(entryId);
      if (res?.error) { await refreshLibrary(); return res; }
      const adv = normalizeLoadedAdventure(res.adventure);
      activeEntryIdRef.current = entryId;
      lastSavedAdventureRef.current = adv;
      setAdventures([adv]);
      refreshLibrary();
      return { adventure: adv };
  }, [fileMode, persistActiveAdventure, refreshLibrary]);

  const openAdventurePath = useCallback(async (filePath) => {
      if (!fileMode) return null;
      const entry = await fileApi.openPath(filePath);
      await refreshLibrary();
      if (entry?.error) setLibraryNotice({ type: 'error', key: 'files.errors.openFailed' });
      return entry;
  }, [fileMode, refreshLibrary]);

  const openAdventureFile = useCallback(async () => {
      if (!fileMode) return null;
      const entry = await fileApi.openFile();
      await refreshLibrary();
      if (entry?.error) setLibraryNotice({ type: 'error', key: 'files.errors.openFailed' });
      return entry;
  }, [fileMode, refreshLibrary]);

  const relocateAdventure = useCallback(async (entryId) => {
      const res = await fileApi?.relocate(entryId);
      await refreshLibrary();
      if (res?.error) setLibraryNotice({ type: 'error', key: 'files.errors.openFailed' });
      return res;
  }, [refreshLibrary]);

  const showAdventureInFolder = useCallback((entryId) => fileApi?.showInFolder(entryId), []);

  // Arquivos podem ser movidos/apagados fora do programa: ao voltar o foco para a
  // janela, o menu confere de novo quais ainda existem.
  useEffect(() => {
      if (!fileMode) return;
      const onFocus = () => { if (!activeEntryIdRef.current) refreshLibrary(); };
      window.addEventListener('focus', onFocus);
      return () => window.removeEventListener('focus', onFocus);
  }, [fileMode, refreshLibrary]);

  // Arquivos abertos pelo sistema ("Abrir com" / segunda instância) entram na
  // biblioteca e a aventura é aberta direto.
  useEffect(() => {
      if (!fileMode || !isDataLoaded) return;
      const openFiles = async (files) => {
          let last = null;
          for (const f of files) {
              const entry = await openAdventurePath(f);
              if (entry && !entry.error) last = entry;
          }
          if (last) setAutoOpenEntryId(last.id);
      };
      if (pendingFilesRef.current.length) { openFiles(pendingFilesRef.current); pendingFilesRef.current = []; }
      fileApi.onFilesOpened(openFiles);
  }, [fileMode, isDataLoaded, openAdventurePath]);

  useEffect(() => {
      if (isDataLoaded) broadcast('SYNC_ACTIVE_ADV_ID', internalActiveAdventureId);
  }, [internalActiveAdventureId, isDataLoaded]);

  useEffect(() => {
      if (!isDataLoaded || isGMWindow) return;
      if (window.electron) {
          window.electron.writeJson('ecos_settings', { activeTool, activePresetId });
      } else {
          if (activePresetId) localStorage.setItem(ACTIVE_PRESET_KEY, activePresetId);
          else localStorage.removeItem(ACTIVE_PRESET_KEY);
          localStorage.setItem(ACTIVE_TOOL_KEY, activeTool);
      }
  }, [activePresetId, activeTool, isDataLoaded]);

  const defaultSoundboardState = {
      playlists: [],     
      sfxGrid: [],       
      activeTrack: null, 
      masterVolume: { music: 0.5, sfx: 1.0 },
      fadeSettings: { fadeIn: 2000, fadeOut: 2000, crossfade: true }
  };

  const generateUUID = () => crypto.randomUUID();
  const activeAdventure = adventures.find(a => a.id === internalActiveAdventureId);
  const activeScene = activeAdventure?.scenes.find(s => s.id === activeAdventure.activeSceneId);
  
  const soundboard = activeAdventure?.soundboard || defaultSoundboardState;
  
  const normalizeKey = (str) => {
      if (!str) return "";
      return str.toLowerCase().replace(/\.[^/.]+$/, "").trim();
  };

  const refreshAudioSystem = useCallback(async () => {
    try {
        const allMetadata = await audioDB.getAllAudioMetadata();
        const validIds = new Set(allMetadata.map(m => m.id));
        
        const recoveryMap = new Map();
        allMetadata.forEach(m => {
            const key = normalizeKey(m.name);
            if (key) recoveryMap.set(key, m.id);
        });

        setAvailableFiles(validIds);

        if (!internalActiveAdventureId) return;

        setAdventures(prev => {
            const advIndex = prev.findIndex(a => a.id === internalActiveAdventureId);
            if (advIndex === -1) return prev;
            
            const adv = { ...prev[advIndex] };
            if (!adv.soundboard) return prev;
            
            let hasChanges = false;
            const sb = { ...adv.soundboard };

            if (sb.playlists) {
                sb.playlists = sb.playlists.map(pl => {
                    const newTracks = pl.tracks.map(track => {
                        if (track.fileId && !validIds.has(track.fileId)) {
                            const trackKey = normalizeKey(track.originalTitle || track.title);
                            const recoveryId = recoveryMap.get(trackKey);
                            
                            if (recoveryId) {
                                hasChanges = true;
                                console.log(`[Auto-Heal] Playlist Track Reparada: '${track.title}' (ID: ${recoveryId})`);
                                return { ...track, fileId: recoveryId };
                            }
                        }
                        return track;
                    });
                    return { ...pl, tracks: newTracks };
                });
            }

            if (sb.sfxGrid) {
                sb.sfxGrid = sb.sfxGrid.map(sfx => {
                    if (sfx.fileId && !validIds.has(sfx.fileId)) {
                        const sfxKey = normalizeKey(sfx.originalName || sfx.name);
                        const recoveryId = recoveryMap.get(sfxKey);
                        
                        if (recoveryId) {
                            hasChanges = true;
                            console.log(`[Auto-Heal] SFX Reparado: '${sfx.name}' (ID: ${recoveryId})`);
                            return { ...sfx, fileId: recoveryId };
                        }
                    }
                    return sfx;
                });
            }

            if (hasChanges) {
                const newAdventures = [...prev];
                newAdventures[advIndex] = { ...adv, soundboard: sb };
                return newAdventures;
            }
            
            return prev;
        });

    } catch (e) {
        console.error("Erro ao verificar integridade de áudio:", e);
    }
  }, [internalActiveAdventureId]);

  useEffect(() => {
      if (isDataLoaded) {
          refreshAudioSystem();
      }
  }, [isDataLoaded, internalActiveAdventureId, refreshAudioSystem]);

  const addCustomSystem = useCallback((systemData) => {
    const newId = generateUUID();
    const newSystem = { 
        ...systemData, 
        id: systemData.id || newId, 
        author: 'GM', 
        version: 1, 
        updatedAt: Date.now()
    };
    setCustomSystems(prev => [...prev, newSystem]);
    return newSystem.id;
  }, []);

  const updateCustomSystem = useCallback((id, updates) => {
    setCustomSystems(prev => prev.map(sys => sys.id === id ? { ...sys, ...updates, updatedAt: Date.now() } : sys));
  }, []);

  const deleteCustomSystem = useCallback((id) => {
    setCustomSystems(prev => prev.filter(sys => sys.id !== id));
  }, []);

  const setActiveAdventureId = useCallback((adventureId) => {
      if (adventureId === null) {
          if (internalActiveAdventureId) {
             setAdventures(prev => prev.map(adv => {
                if (adv.id === internalActiveAdventureId && adv.soundboard?.activeTrack) {
                    return { ...adv, soundboard: { ...adv.soundboard, activeTrack: null } };
                }
                return adv;
             }));
          }
          setInternalActiveAdventureId(null);
          if (fileMode) {
              persistActiveAdventure().then(() => {
                  activeEntryIdRef.current = null;
                  refreshLibrary();
              });
          }
          return;
      }

      setAdventures(prev => {
          return prev.map(adv => {
              if (adv.id === internalActiveAdventureId && adv.soundboard?.activeTrack) {
                  return { ...adv, soundboard: { ...adv.soundboard, activeTrack: null } };
              }
              if (adv.id === adventureId) {
                  return { 
                      ...adv, 
                      soundboard: { 
                          ...(adv.soundboard || defaultSoundboardState), 
                          activeTrack: null,
                          playlists: (adv.soundboard?.playlists || []).map(pl => ({
                             ...pl,
                             tracks: pl.tracks.map(t => ({...t, isPlaying: false}))
                          }))
                      } 
                  };
              }
              return adv;
          });
      });

      setInternalActiveAdventureId(adventureId);
      window.dispatchEvent(new CustomEvent('ecos-audio-stop-all'));

  }, [internalActiveAdventureId, fileMode, persistActiveAdventure, refreshLibrary]);

  const handleImageUpload = async (file) => {
      if (!file) return null;
      try { return await imageDB.saveImage(file); } catch (e) { console.error(e); return null; }
  };

  const setActiveAdvSoundboard = (updateFn) => {
      if (!internalActiveAdventureId) return;
      setAdventures(prev => prev.map(adv => {
          if (adv.id !== internalActiveAdventureId) return adv;
          const currentSB = adv.soundboard || defaultSoundboardState;
          const newSB = typeof updateFn === 'function' ? updateFn(currentSB) : updateFn;
          return { ...adv, soundboard: newSB };
      }));
  };

  const createAdventure = useCallback((name) => {
    const newSceneId = generateUUID();
    const newAdventure = {
        id: generateUUID(), 
        name: name, 
        activeSceneId: newSceneId, 
        tokenLibrary: [], 
        pinSettings: { main: true, gm: true }, 
        scenes: [{ 
            id: newSceneId, 
            name: translate('scenes.defaultFirstScene'), 
            mapImageId: null, 
            mapScale: 1.0, 
            tokens: [], 
            fogOfWar: [], 
            pins: [],
            drawingLayer: null
        }],
        soundboard: { ...defaultSoundboardState } 
    };
    if (fileMode) {
        // Pergunta onde salvar o arquivo .ecosvtt e adiciona o ponteiro ao menu.
        return fileApi.create(newAdventure).then(async (entry) => { await refreshLibrary(); return entry; });
    }
    setAdventures(prev => [...prev, newAdventure]);
  }, [fileMode, refreshLibrary]);

  const toggleAdventurePinVisibility = useCallback((isGM) => {
      if (!internalActiveAdventureId) return;
      
      setAdventures(prev => prev.map(adv => {
          if (adv.id !== internalActiveAdventureId) return adv;
          
          const currentSettings = adv.pinSettings || { main: true, gm: true };
          const key = isGM ? 'gm' : 'main';
          
          return {
              ...adv,
              pinSettings: {
                  ...currentSettings,
                  [key]: !currentSettings[key]
              }
          };
      }));
  }, [internalActiveAdventureId]);

  const deleteAdventure = useCallback((id, moveFileToTrash = false) => {
      if (fileMode) {
          // Remove só o ponteiro; o arquivo vai para a Lixeira apenas se pedido.
          return fileApi.remove(id, moveFileToTrash).then(refreshLibrary);
      }
      setAdventures(prev => prev.filter(a => a.id !== id));
      if (internalActiveAdventureId === id) setInternalActiveAdventureId(null);
  }, [internalActiveAdventureId, fileMode, refreshLibrary]);

  const updateAdventure = useCallback((id, updates) => {
    if (fileMode && id !== internalActiveAdventureId) {
        // Aventura fechada: a alteração é gravada direto no arquivo dela.
        return fileApi.updateMeta(id, updates).then(refreshLibrary);
    }
    setAdventures(prev => prev.map(a => a.id === id ? { ...a, ...updates } : a));
  }, [fileMode, internalActiveAdventureId, refreshLibrary]);

  const duplicateAdventure = useCallback((id) => {
      if (fileMode) {
          const entry = library.find(e => e.id === id);
          return fileApi.duplicate(id, translate('common.copySuffix', { name: entry?.name || '' })).then(refreshLibrary);
      }
      const original = adventures.find(a => a.id === id);
      if (!original) return;
      const copy = JSON.parse(JSON.stringify(original));
      copy.id = generateUUID();
      copy.name = translate('common.copySuffix', { name: copy.name });
      setAdventures(prev => [...prev, copy]);
  }, [adventures, fileMode, library, refreshLibrary]);

  const exportAdventure = useCallback(async (advId) => {
      if (fileMode) return fileApi.saveCopy(advId);
      const adv = adventures.find(a => a.id === advId);
      if (!adv) return;
      
      const zip = new JSZip();
      zip.file("adventure.json", JSON.stringify(adv));
      
      const imgFolder = zip.folder("images");
      const imageIds = new Set();
      
      adv.scenes.forEach(scene => {
          if (scene.mapImageId) imageIds.add(scene.mapImageId);
          scene.tokens.forEach(t => { if (t.imageId) imageIds.add(t.imageId); });
      });
      if (adv.tokenLibrary) {
          adv.tokenLibrary.forEach(t => { if (t.imageId) imageIds.add(t.imageId); });
      }
      
      for (const id of imageIds) {
          const blob = await imageDB.getImage(id);
          if (blob) imgFolder.file(id, blob);
      }

      const audioFolder = zip.folder("audio");
      const audioIds = new Set();

      if (adv.soundboard) {
          if (adv.soundboard.playlists) {
              adv.soundboard.playlists.forEach(pl => {
                  pl.tracks.forEach(t => { if (t.fileId) audioIds.add(t.fileId); });
              });
          }
          if (adv.soundboard.sfxGrid) {
              adv.soundboard.sfxGrid.forEach(sfx => { if (sfx.fileId) audioIds.add(sfx.fileId); });
          }
          if (adv.soundboard.activeTrack?.fileId) {
              audioIds.add(adv.soundboard.activeTrack.fileId);
          }
      }

      const allAudioMeta = await audioDB.getAllAudioMetadata();
      const audioManifest = {};

      for (const id of audioIds) {
          const blob = await audioDB.getAudio(id);
          if (blob) {
              audioFolder.file(id, blob);
              const meta = allAudioMeta.find(m => m.id === id);
              if (meta) {
                  audioManifest[id] = {
                      name: meta.name,
                      category: meta.category || 'music'
                  };
              }
          }
      }

      zip.file("audio_manifest.json", JSON.stringify(audioManifest));
      const content = await zip.generateAsync({ type: "blob" });
      saveAs(content, `adventure_${adv.name.replace(/\s+/g, '_')}.zip`);
  }, [adventures, fileMode]);

  const remapAdventureAudioIds = (adventureData, idMap) => {
      if (!adventureData.soundboard) return adventureData;
      const sb = adventureData.soundboard;
      if (sb.playlists) {
          sb.playlists.forEach(pl => {
              if (pl.tracks) {
                  pl.tracks.forEach(track => {
                      if (track.fileId && idMap[track.fileId]) track.fileId = idMap[track.fileId];
                  });
              }
          });
      }
      if (sb.sfxGrid) {
          sb.sfxGrid.forEach(sfx => {
              if (sfx.fileId && idMap[sfx.fileId]) sfx.fileId = idMap[sfx.fileId];
          });
      }
      if (sb.activeTrack && sb.activeTrack.fileId && idMap[sb.activeTrack.fileId]) {
          sb.activeTrack.fileId = idMap[sb.activeTrack.fileId];
      }
      return adventureData;
  };

  const importAdventure = useCallback(async (file) => {
      if (!file) return;
      try {
          const zip = await JSZip.loadAsync(file);
          const jsonFile = zip.file("adventure.json");
          if (!jsonFile) throw new Error(translate('import.invalidFile'));
          
          let advData = JSON.parse(await jsonFile.async("string"));
          
          advData.scenes = advData.scenes.map(scene => ({ 
              ...scene, fogOfWar: scene.fogOfWar || [], pins: scene.pins || [] 
          }));
          
          if (!advData.soundboard) {
              advData.soundboard = { ...defaultSoundboardState };
          }

          const imgFolder = zip.folder("images");
          if (imgFolder) {
              const images = [];
              imgFolder.forEach((relativePath, file) => images.push({ id: relativePath, file }));
              for (const img of images) {
                  const blob = await img.file.async("blob");
                  await imageDB.saveImage(blob, img.id); 
              }
          }

          const audioFolder = zip.folder("audio");
          const manifestFile = zip.file("audio_manifest.json");
          let audioManifest = {};
          
          if (manifestFile) {
              try { audioManifest = JSON.parse(await manifestFile.async("string")); } 
              catch (e) { console.warn("Erro ao ler manifesto de áudio.", e); }
          }

          if (audioFolder) {
                const existingMetadata = await audioDB.getAllAudioMetadata();
                const existingAudioMap = new Map();
                existingMetadata.forEach(meta => {
                    const uniqueKey = `${meta.name}|${meta.size}`;
                    existingAudioMap.set(uniqueKey, meta.id);
                });

                const idRemap = {}; 
                const audiosToProcess = [];
                audioFolder.forEach((relativePath, file) => audiosToProcess.push({ id: relativePath, file }));
                
                for (const aud of audiosToProcess) {
                    const blob = await aud.file.async("blob");
                    const meta = audioManifest[aud.id] || {};
                    const originalName = meta.name || translate('import.importedAudio', { id: aud.id.substring(0,8) });
                    const category = meta.category || 'music';

                    const uniqueKey = `${originalName}|${blob.size}`;

                    if (existingAudioMap.has(uniqueKey)) {
                        const existingId = existingAudioMap.get(uniqueKey);
                        idRemap[aud.id] = existingId;
                    } else {
                        const fileWithMeta = new File([blob], originalName, { type: blob.type });
                        const newId = await audioDB.saveAudio(fileWithMeta, category);
                        if (newId) {
                            idRemap[aud.id] = newId;
                            existingAudioMap.set(uniqueKey, newId); 
                        }
                    }
                }
                advData = remapAdventureAudioIds(advData, idRemap);
            }

          const newAdv = { ...advData, id: generateUUID(), name: `${advData.name}` };
          setAdventures(prev => [...prev, newAdv]);

      } catch (e) { 
          console.error(e); 
          alert(translate('import.adventureError', { message: e.message })); 
      }
  }, []);

  const updateSoundboard = useCallback((updates) => { setActiveAdvSoundboard(prev => ({ ...prev, ...updates })); }, [internalActiveAdventureId]);
  const addPlaylist = useCallback((name) => { setActiveAdvSoundboard(prev => ({ ...prev, playlists: [...prev.playlists, { id: generateUUID(), name, tracks: [] }] })); }, [internalActiveAdventureId]);
  
  const getAudioDurationFromId = async (id) => {
      const blob = await audioDB.getAudio(id);
      if(!blob) return 0;
      return new Promise((resolve) => {
        const objectUrl = URL.createObjectURL(blob);
        const audio = new Audio(objectUrl);
        audio.onloadedmetadata = () => { URL.revokeObjectURL(objectUrl); resolve(audio.duration); };
        audio.onerror = () => { URL.revokeObjectURL(objectUrl); resolve(0); };
      });
  };

  const deleteGlobalAudio = useCallback(async (id) => {
      await audioDB.deleteAudio(id);
      await refreshAudioSystem(); 
  }, [refreshAudioSystem]);

  const addTrackToPlaylist = useCallback(async (playlistId, fileOrId, forcedDuration = 0, parentId = null) => {
      let fileId = fileOrId;
      let title = translate('import.importedTrack');
      let duration = forcedDuration;
      let originalTitle = ""; 

      if (typeof fileOrId === 'object' && fileOrId instanceof File) {
          originalTitle = fileOrId.name; 
          title = fileOrId.name.replace(/\.[^/.]+$/, "");
          fileId = await audioDB.saveAudio(fileOrId, 'music'); 
          if (!forcedDuration) duration = await getAudioDurationFromId(fileId);
      } 
      else if (typeof fileOrId === 'string') {
          const meta = (await audioDB.getAllAudioMetadata()).find(f => f.id === fileId);
          if (meta) {
              originalTitle = meta.name;
              title = meta.name.replace(/\.[^/.]+$/, ""); 
          }
          if (!forcedDuration) duration = await getAudioDurationFromId(fileId);
      }

      if(!fileId) return;

      const newTrack = { id: generateUUID(), title, originalTitle, fileId, duration, type: 'track', parentId: parentId || null };

      setActiveAdvSoundboard(prev => ({ 
          ...prev, 
          playlists: prev.playlists.map(pl => pl.id === playlistId ? { ...pl, tracks: [...pl.tracks, newTrack] } : pl) 
      }));
      
      refreshAudioSystem();
  }, [internalActiveAdventureId, refreshAudioSystem]);

  const addTrackFolder = useCallback((playlistId, name, parentId = null) => {
      const newFolder = {
          id: generateUUID(),
          title: name || translate('common.newFolder'),
          type: 'folder',
          parentId: parentId || null,
          duration: 0
      };
      setActiveAdvSoundboard(prev => ({ 
          ...prev, 
          playlists: prev.playlists.map(pl => pl.id === playlistId ? { ...pl, tracks: [...pl.tracks, newFolder] } : pl) 
      }));
  }, [internalActiveAdventureId]);

  const moveTrackItem = useCallback((playlistId, itemId, targetFolderId) => {
        if (!internalActiveAdventureId) return;
        if (itemId === targetFolderId) return;

        setActiveAdvSoundboard(prev => ({ 
            ...prev, 
            playlists: prev.playlists.map(pl => {
                if(pl.id !== playlistId) return pl;
                return {
                    ...pl,
                    tracks: pl.tracks.map(item => item.id === itemId ? { ...item, parentId: targetFolderId } : item)
                };
            }) 
        }));
  }, [internalActiveAdventureId]);

  const addSfx = useCallback(async (fileOrId, parentId = null) => {
      let fileId = fileOrId;
      let name = "SFX";
      let originalName = "";

      if (typeof fileOrId === 'object' && fileOrId instanceof File) {
          originalName = fileOrId.name;
          name = fileOrId.name.replace(/\.[^/.]+$/, "").substring(0, 12); 
          fileId = await audioDB.saveAudio(fileOrId, 'sfx'); 
      } 
      else if (typeof fileOrId === 'string') {
          const meta = (await audioDB.getAllAudioMetadata()).find(f => f.id === fileId);
          if (meta) {
              originalName = meta.name; 
              name = meta.name.replace(/\.[^/.]+$/, "").substring(0, 12);
          }
      }

      if(!fileId) return;

      const newSfx = { 
          id: generateUUID(), name, originalName, fileId, volume: 1.0, color: '#d084ff', icon: 'Zap', type: 'sfx', parentId: parentId || null
      };
      setActiveAdvSoundboard(prev => ({ ...prev, sfxGrid: [...(prev.sfxGrid || []), newSfx] }));
      
      refreshAudioSystem();
  }, [internalActiveAdventureId, refreshAudioSystem]);

  const removeTrack = useCallback((playlistId, trackId) => {
      setActiveAdvSoundboard(prev => {
           const playlist = prev.playlists.find(pl => pl.id === playlistId);
           if (!playlist) return prev;

           const idsToDelete = new Set([trackId]);
           
           const findChildren = (parentId) => {
               const children = playlist.tracks.filter(t => t.parentId === parentId);
               children.forEach(c => {
                   idsToDelete.add(c.id);
                   if (c.type === 'folder') findChildren(c.id);
               });
           };

           const target = playlist.tracks.find(t => t.id === trackId);
           if (target && target.type === 'folder') findChildren(trackId);

           return {
               ...prev,
               playlists: prev.playlists.map(pl => pl.id === playlistId ? { 
                   ...pl, 
                   tracks: pl.tracks.filter(t => !idsToDelete.has(t.id)) 
               } : pl)
           };
      });
  }, [internalActiveAdventureId]);

  const reorderPlaylist = useCallback((playlistId, newTracksOrder) => {
      setActiveAdvSoundboard(prev => ({
          ...prev,
          playlists: prev.playlists.map(pl =>
              pl.id === playlistId ? { ...pl, tracks: newTracksOrder } : pl
          )
      }));
  }, [internalActiveAdventureId]);

  const playTrack = useCallback((track, playlistId) => {
      setActiveAdvSoundboard(prev => ({
          ...prev,
          activeTrack: { 
              ...track, 
              playlistId, 
              isPlaying: (track.isPlaying !== undefined) ? track.isPlaying : true, 
              progress: (prev.activeTrack?.id === track.id) ? prev.activeTrack.progress : 0 
          }
      }));
  }, [internalActiveAdventureId]);

  const stopTrack = useCallback(() => { 
      setActiveAdvSoundboard(prev => ({ 
          ...prev, 
          activeTrack: prev.activeTrack ? { ...prev.activeTrack, isPlaying: false } : null 
      })); 
  }, [internalActiveAdventureId]);

  const removeSfx = useCallback((id) => {
      setActiveAdvSoundboard(prev => {
          const grid = prev.sfxGrid || [];
          const idsToDelete = new Set([id]);
          const findChildren = (parentId) => {
              grid.filter(item => item.parentId === parentId).forEach(c => {
                  idsToDelete.add(c.id);
                  if (c.type === 'folder') findChildren(c.id);
              });
          };
          const target = grid.find(i => i.id === id);
          if (target && target.type === 'folder') findChildren(id);
          return { ...prev, sfxGrid: grid.filter(s => !idsToDelete.has(s.id)) };
      });
  }, [internalActiveAdventureId]);

  const updateSfx = useCallback((id, updates) => {
      setActiveAdvSoundboard(prev => ({ ...prev, sfxGrid: (prev.sfxGrid || []).map(s => s.id === id ? { ...s, ...updates } : s) }));
  }, [internalActiveAdventureId]);

  const reorderSfx = useCallback((newSfxOrder) => {
      setActiveAdvSoundboard(prev => ({
          ...prev,
          sfxGrid: newSfxOrder
      }));
  }, [internalActiveAdventureId]);

  const setSfxMasterVolume = useCallback((val) => {
      setActiveAdvSoundboard(prev => ({ ...prev, masterVolume: { ...(prev.masterVolume || {}), sfx: val } }));
  }, [internalActiveAdventureId]);

  const setMusicVolume = useCallback((val) => {
      setActiveAdvSoundboard(prev => ({ ...prev, masterVolume: { ...(prev.masterVolume || {}), music: val } }));
  }, [internalActiveAdventureId]);

  // Rolagem de dados: mostra os dados 3D nesta janela e na outra janela local.
  const broadcastDiceRoll = useCallback((roll) => {
      broadcast('DICE_ROLL', roll);
      window.dispatchEvent(new CustomEvent('ecos-dice-roll', { detail: roll }));
  }, [broadcast]);

  // Recolhe os dados de uma rolagem em todas as janelas.
  const broadcastDiceClear = useCallback((id) => {
      broadcast('DICE_CLEAR', { id });
      window.dispatchEvent(new CustomEvent('ecos-dice-clear', { detail: { id } }));
  }, [broadcast]);

  const triggerSfxRemote = useCallback((sfxItem) => {
      broadcast('TRIGGER_SFX', sfxItem);
      window.dispatchEvent(new CustomEvent('ecos-sfx-trigger', { detail: sfxItem }));
  }, [broadcast]);
  
  const addScene = useCallback((name, parentId = null) => {
      if (!internalActiveAdventureId) return;
      const newId = generateUUID();
      const newScene = { 
          id: newId, 
          name: name || translate('scenes.newScene'), 
          type: 'scene',
          parentId: parentId || null,
          mapImageId: null, 
          mapScale: 1.0, 
          tokens: [], 
          fogOfWar: [], 
          pins: [],
          drawingLayer: null
      };
      setAdventures(prev => prev.map(adv => adv.id !== internalActiveAdventureId ? adv : { ...adv, scenes: [...adv.scenes, newScene] }));
  }, [internalActiveAdventureId]);

  const updateSceneDrawing = useCallback((sceneId, dataUrl) => {
      if (!internalActiveAdventureId) return;
      
      setAdventures(prev => prev.map(adv => {
          if (adv.id !== internalActiveAdventureId) return adv;
          
          return { 
              ...adv, 
              scenes: adv.scenes.map(s => 
                  s.id === sceneId ? { ...s, drawingLayer: dataUrl } : s
              ) 
          };
      }));
  }, [internalActiveAdventureId]);

  // Atualiza a iluminação da cena com uma função (lighting atual -> novo lighting).
  const updateSceneLighting = useCallback((sceneId, updater) => {
      if (!internalActiveAdventureId) return;
      setAdventures(prev => prev.map(adv => {
          if (adv.id !== internalActiveAdventureId) return adv;
          return {
              ...adv,
              scenes: adv.scenes.map(s => s.id === sceneId ? { ...s, lighting: updater(getLighting(s)) } : s)
          };
      }));
  }, [internalActiveAdventureId]);

  const addSceneFolder = useCallback((name, parentId = null) => {
      if (!internalActiveAdventureId) return;
      const newFolder = {
          id: generateUUID(),
          name: name || translate('common.newFolder'),
          type: 'folder',
          parentId: parentId || null,
          tokens: [], fogOfWar: [], pins: [] 
      };
      setAdventures(prev => prev.map(adv => adv.id !== internalActiveAdventureId ? adv : { ...adv, scenes: [...adv.scenes, newFolder] }));
  }, [internalActiveAdventureId]);

  const moveSceneItem = useCallback((itemId, targetFolderId) => {
      if (!internalActiveAdventureId) return;
      if (itemId === targetFolderId) return;

      setAdventures(prev => prev.map(adv => {
          if (adv.id !== internalActiveAdventureId) return adv;
          return {
              ...adv,
              scenes: adv.scenes.map(item => item.id === itemId ? { ...item, parentId: targetFolderId } : item)
          };
      }));
  }, [internalActiveAdventureId]);

  const deleteScene = useCallback((itemId) => {
      if (!internalActiveAdventureId) return;
      setAdventures(prev => prev.map(adv => {
          if (adv.id !== internalActiveAdventureId) return adv;
          
          const idsToDelete = new Set([itemId]);
          
          const findChildren = (parentId) => {
              const children = adv.scenes.filter(s => s.parentId === parentId);
              children.forEach(c => {
                  idsToDelete.add(c.id);
                  if (c.type === 'folder') findChildren(c.id);
              });
          };
          
          const target = adv.scenes.find(s => s.id === itemId);
          if (target && target.type === 'folder') {
              findChildren(itemId);
          }

          const newScenes = adv.scenes.filter(s => !idsToDelete.has(s.id));
          
          let newActive = adv.activeSceneId;
          if (idsToDelete.has(adv.activeSceneId)) {
              const firstAvailable = newScenes.find(s => s.type !== 'folder');
              newActive = firstAvailable ? firstAvailable.id : null;
          }

          return { ...adv, scenes: newScenes, activeSceneId: newActive };
      }));
  }, [internalActiveAdventureId]);

  const duplicateScene = useCallback((sceneId) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => prev.map(adv => { 
          if (adv.id !== internalActiveAdventureId) return adv; 
          const originalScene = adv.scenes.find(s => s.id === sceneId); 
          if (!originalScene) return adv; 
          const copy = JSON.parse(JSON.stringify(originalScene)); 
          copy.id = generateUUID(); 
          copy.name = translate('common.copySuffix', { name: copy.name }); 
          copy.tokens = copy.tokens.map(t => ({ ...t, id: generateUUID() })); 
          copy.fogOfWar = copy.fogOfWar.map(f => ({ ...f, id: generateUUID() })); 
          copy.pins = copy.pins.map(p => ({ ...p, id: generateUUID() })); 
          return { ...adv, scenes: [...adv.scenes, copy] }; 
      })); 
  }, [internalActiveAdventureId]);

  const updateSceneMap = useCallback(async (sceneId, file) => { 
      if (!internalActiveAdventureId || !file) return; 
      try {
          const currentAdv = adventures.find(a => a.id === internalActiveAdventureId);
          const currentScene = currentAdv?.scenes.find(s => s.id === sceneId);
          const oldImageId = currentScene?.mapImageId;
          const oldThumbId = currentScene?.mapThumbnailId;
          const optimized = await imageDB.optimizeMapImage(file);
          const newImageId = await handleImageUpload(optimized.blob);
          const newThumbBlob = await imageDB.generateThumbnail(optimized.blob);
          const newThumbId = await handleImageUpload(newThumbBlob);
          setAdventures(prev => prev.map(adv =>
              adv.id !== internalActiveAdventureId ? adv : {
                  ...adv,
                  scenes: adv.scenes.map(s =>
                      s.id === sceneId ? {
                          ...s,
                          mapImageId: newImageId,
                          mapThumbnailId: newThumbId,
                          mapResolutionScale: optimized.resolutionScale,
                          mapOriginalSize: optimized.originalWidth ? { width: optimized.originalWidth, height: optimized.originalHeight } : null
                      } : s
                  ) 
              }
          )); 
          if (oldImageId) {
              const isUsedElsewhere = currentAdv.scenes.some(s => 
                  s.id !== sceneId && s.mapImageId === oldImageId
              );

              if (!isUsedElsewhere) {
                  console.log("Removendo imagem de mapa órfã:", oldImageId);
                  await imageDB.deleteImage(oldImageId);
                  if (oldThumbId) {
                      await imageDB.deleteImage(oldThumbId);
                  }
              } else {
                  console.log("Imagem antiga mantida pois é usada em outra cena (duplicada).");
              }
          }

      } catch (error) {
          console.error("Erro ao atualizar mapa:", error);
      }
  }, [internalActiveAdventureId, adventures]);

  const updateScene = useCallback((sceneId, updates) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => prev.map(adv => adv.id !== internalActiveAdventureId ? adv : { ...adv, scenes: adv.scenes.map(s => s.id === sceneId ? { ...s, ...updates } : s) })); 
  }, [internalActiveAdventureId]);

  // Tamanho base dos tokens da cena: muda todos os tokens de uma vez (igual a selecionar
  // tudo e apertar + / -) e vira o tamanho inicial dos tokens novos.
  const resizeAllTokens = useCallback((sceneId, delta) => {
      if (!internalActiveAdventureId) return;
      const step = (v) => Math.min(5, Math.max(0.1, Math.round(((v || 1) + delta) * 10) / 10));
      setAdventures(prev => prev.map(adv => adv.id !== internalActiveAdventureId ? adv : {
          ...adv,
          scenes: adv.scenes.map(s => s.id !== sceneId ? s : {
              ...s,
              tokenScale: step(s.tokenScale),
              tokens: (s.tokens || []).map(t => ({ ...t, scale: step(t.scale) })),
          }),
      }));
  }, [internalActiveAdventureId]);

  const setActiveScene = useCallback((sceneId) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => prev.map(adv => adv.id !== internalActiveAdventureId ? adv : { ...adv, activeSceneId: sceneId })); 
  }, [internalActiveAdventureId]);

  const addFogArea = useCallback((sceneId, fogData) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => prev.map(adv => { 
          if (adv.id !== internalActiveAdventureId) return adv; 
          return { ...adv, scenes: adv.scenes.map(s => s.id !== sceneId ? s : { ...s, fogOfWar: [...(s.fogOfWar || []), { id: generateUUID(), ...fogData }] }) }; 
      })); 
  }, [internalActiveAdventureId]);

  const updateFogArea = useCallback((sceneId, fogId, updates) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => prev.map(adv => { 
          if (adv.id !== internalActiveAdventureId) return adv; 
          return { ...adv, scenes: adv.scenes.map(s => s.id !== sceneId ? s : { ...s, fogOfWar: (s.fogOfWar || []).map(f => f.id === fogId ? { ...f, ...updates } : f) }) }; 
      })); 
  }, [internalActiveAdventureId]);

  const deleteFogArea = useCallback((sceneId, fogId) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => prev.map(adv => { 
          if (adv.id !== internalActiveAdventureId) return adv; 
          return { ...adv, scenes: adv.scenes.map(s => s.id !== sceneId ? s : { ...s, fogOfWar: (s.fogOfWar || []).filter(f => f.id !== fogId) }) }; 
      })); 
  }, [internalActiveAdventureId]);

  const deleteMultipleFogAreas = useCallback((sceneId, fogIdsArray) => { 
      if (!internalActiveAdventureId) return; 
      const idsSet = new Set(fogIdsArray); 
      setAdventures(prev => prev.map(adv => { 
          if (adv.id !== internalActiveAdventureId) return adv; 
          return { ...adv, scenes: adv.scenes.map(s => s.id !== sceneId ? s : { ...s, fogOfWar: (s.fogOfWar || []).filter(f => !idsSet.has(f.id)) }) }; 
      })); 
  }, [internalActiveAdventureId]);

  const addPin = useCallback((sceneId, pinData) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => prev.map(adv => { 
          if (adv.id !== internalActiveAdventureId) return adv; 
          return { ...adv, scenes: adv.scenes.map(s => s.id !== sceneId ? s : { ...s, pins: [...(s.pins || []), { ...pinData, id: generateUUID() }] }) }; 
      })); 
  }, [internalActiveAdventureId]);

  const updatePin = useCallback((sceneId, pinId, updates) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => prev.map(adv => { 
          if (adv.id !== internalActiveAdventureId) return adv; 
          return { ...adv, scenes: adv.scenes.map(s => s.id !== sceneId ? s : { ...s, pins: (s.pins || []).map(p => p.id === pinId ? { ...p, ...updates } : p) }) }; 
      })); 
  }, [internalActiveAdventureId]);

  const deletePin = useCallback((sceneId, pinId) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => prev.map(adv => { 
          if (adv.id !== internalActiveAdventureId) return adv; 
          return { ...adv, scenes: adv.scenes.map(s => s.id !== sceneId ? s : { ...s, pins: (s.pins || []).filter(p => p.id !== pinId) }) }; 
      })); 
  }, [internalActiveAdventureId]);

  const deleteMultiplePins = useCallback((sceneId, pinIdsArray) => { 
      if (!internalActiveAdventureId) return; 
      const idsSet = new Set(pinIdsArray); 
      setAdventures(prev => prev.map(adv => { 
          if (adv.id !== internalActiveAdventureId) return adv; 
          return { ...adv, scenes: adv.scenes.map(s => s.id !== sceneId ? s : { ...s, pins: (s.pins || []).filter(p => !idsSet.has(p.id)) }) }; 
      })); 
  }, [internalActiveAdventureId]);

  const addTokenToLibrary = useCallback(async (file, parentId = null) => { 
      if (!internalActiveAdventureId || !file) return; 
      const imageId = await handleImageUpload(file); 
      setAdventures(prev => prev.map(adv => adv.id !== internalActiveAdventureId ? adv : { ...adv, tokenLibrary: [...(adv.tokenLibrary || []), { id: generateUUID(), imageId, type: 'token', parentId: parentId || null }] })); 
  }, [internalActiveAdventureId]);

  const addFolder = useCallback((name, parentId = null) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => prev.map(adv => adv.id !== internalActiveAdventureId ? adv : { ...adv, tokenLibrary: [...(adv.tokenLibrary || []), { id: generateUUID(), name: name || translate('common.newFolder'), type: 'folder', parentId: parentId || null }] })); 
  }, [internalActiveAdventureId]);

  const moveLibraryItem = useCallback((itemId, targetFolderId) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => prev.map(adv => { 
          if (adv.id !== internalActiveAdventureId) return adv; 
          return { ...adv, tokenLibrary: adv.tokenLibrary.map(item => item.id === itemId ? { ...item, parentId: targetFolderId } : item) }; 
      })); 
  }, [internalActiveAdventureId]);

  const renameLibraryItem = useCallback((itemId, newName) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => prev.map(adv => { 
          if (adv.id !== internalActiveAdventureId) return adv; 
          return { ...adv, tokenLibrary: adv.tokenLibrary.map(item => item.id === itemId ? { ...item, name: newName } : item) }; 
      })); 
  }, [internalActiveAdventureId]);

  const deleteLibraryItem = useCallback((itemId) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => { 
          const adv = prev.find(a => a.id === internalActiveAdventureId); 
          if (!adv) return prev; 
          let idsToDelete = new Set([itemId]); 
          const findChildren = (parentId) => { 
              const children = adv.tokenLibrary.filter(t => t.parentId === parentId); 
              children.forEach(c => { idsToDelete.add(c.id); if (c.type === 'folder') findChildren(c.id); }); 
          }; 
          const targetItem = adv.tokenLibrary.find(t => t.id === itemId); 
          if (targetItem && targetItem.type === 'folder') { findChildren(itemId); } 
          return prev.map(a => a.id !== internalActiveAdventureId ? a : { ...a, tokenLibrary: a.tokenLibrary.filter(t => !idsToDelete.has(t.id)) }); 
      }); 
  }, [internalActiveAdventureId]);

  const removeTokenFromLibrary = deleteLibraryItem;

  const addTokenInstance = useCallback((sceneId, tokenData) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => prev.map(adv => { 
          if (adv.id !== internalActiveAdventureId) return adv; 
          return { ...adv, scenes: adv.scenes.map(s => s.id !== sceneId ? s : { ...s, tokens: [...s.tokens, { id: generateUUID(), x: 0, y: 0, scale: 1, ...tokenData }] }) }; 
      })); 
  }, [internalActiveAdventureId]);

  const updateTokenInstance = useCallback((sceneId, tokenId, updates) => { 
      if (!internalActiveAdventureId) return; 
      setAdventures(prev => prev.map(adv => { 
          if (adv.id !== internalActiveAdventureId) return adv; 
          return { ...adv, scenes: adv.scenes.map(s => s.id === sceneId ? { ...s, tokens: s.tokens.map(t => t.id === tokenId ? { ...t, ...updates } : t) } : s) }; 
      })); 
  }, [internalActiveAdventureId]);

  const deleteTokenInstance = useCallback((sceneId, tokenId) => { if (!internalActiveAdventureId) return; setAdventures(prev => prev.map(adv => { if (adv.id !== internalActiveAdventureId) return adv; return { ...adv, scenes: adv.scenes.map(s => s.id !== sceneId ? s : { ...s, tokens: s.tokens.filter(t => t.id !== tokenId) }) }; })); }, [internalActiveAdventureId]);

  const deleteMultipleTokenInstances = useCallback((sceneId, tokenIdsArray) => { if (!internalActiveAdventureId) return; const idsSet = new Set(tokenIdsArray); setAdventures(prev => prev.map(adv => { if (adv.id !== internalActiveAdventureId) return adv; return { ...adv, scenes: adv.scenes.map(s => s.id !== sceneId ? s : { ...s, tokens: s.tokens.filter(t => !idsSet.has(t.id)) }) }; })); }, [internalActiveAdventureId]);

  const importCharacterAsToken = useCallback(async (characterId) => { 
      const char = characters.find(c => c.id === characterId); 
      if (!char || !char.photo) return null; 
      try { 
          let imageId = null; 
          if (char.photo.startsWith('data:')) { 
              const res = await fetch(char.photo); 
              const blob = await res.blob(); 
              imageId = await imageDB.saveImage(blob); 
          } else { 
              imageId = await imageDB.saveImage(char.photo); 
          } 
          if (imageId && internalActiveAdventureId) { 
              setAdventures(prev => prev.map(adv => { 
                  if (adv.id !== internalActiveAdventureId) return adv; 
                  const exists = adv.tokenLibrary?.some(t => t.imageId === imageId); 
                  if (exists) return adv; 
                  return { ...adv, tokenLibrary: [...(adv.tokenLibrary || []), { id: generateUUID(), imageId, type: 'token', parentId: null }] }; 
              })); 
          } 
          return imageId; 
      } catch (e) { 
          console.error("Erro import char token:", e); 
          return null; 
      } 
  }, [characters, internalActiveAdventureId]);

  const addCharacter = useCallback((charData) => { 
      const systemId = charData.systemId || 'ecos_rpg_v1'; 
      const defaults = getSystemDefaultState(systemId); 
      const newChar = { 
          id: generateUUID(), 
          systemId: systemId, 
          name: translate('characters.newCharacter'), 
          photo: null, 
          ...defaults, 
          ...charData 
      }; 
      setCharacters(prev => [...prev, newChar]); 
      return newChar.id; 
  }, []);

  const updateCharacter = useCallback((id, updates) => setCharacters(prev => prev.map(char => char.id === id ? { ...char, ...updates } : char)), []);
  
  const deleteCharacter = useCallback((id) => setCharacters(prev => prev.filter(char => char.id !== id)), []);
  
  const setAllCharacters = useCallback((list) => setCharacters(list), []);
  
  const exportPreset = useCallback(async (presetId) => { 
      const preset = presets.find(p => p.id === presetId); 
      if (!preset) return; 
      const zip = new JSZip(); 
      zip.file("preset.json", JSON.stringify(preset)); 
      const imgFolder = zip.folder("images"); 
      const imageIds = new Set(); 
      preset.characters.forEach(char => { 
          if (char.photo && !char.photo.startsWith('data:')) { imageIds.add(char.photo); } 
      }); 
      for (const id of imageIds) { 
          const blob = await imageDB.getImage(id); 
          if (blob) imgFolder.file(id, blob); 
      } 
      const content = await zip.generateAsync({ type: "blob" }); 
      saveAs(content, `grupo_${preset.name.replace(/\s+/g, '_')}.zip`); 
  }, [presets]);

  const importPreset = useCallback(async (file) => { 
      if (!file) return; 
      try { 
          const zip = await JSZip.loadAsync(file); 
          const jsonFile = zip.file("preset.json"); 
          if (!jsonFile) throw new Error(translate('import.invalidGroupFile')); 
          const presetData = JSON.parse(await jsonFile.async("string")); 
          const imgFolder = zip.folder("images"); 
          if (imgFolder) { 
              const images = []; 
              imgFolder.forEach((relativePath, file) => images.push({ id: relativePath, file })); 
              for (const img of images) { 
                  const blob = await img.file.async("blob"); 
                  await imageDB.saveImage(blob, img.id); 
              } 
          } 
          const newPresetId = generateUUID(); 
          const newCharacters = presetData.characters.map(char => ({ ...char, id: generateUUID() })); 
          const newPreset = { ...presetData, id: newPresetId, name: `${presetData.name}`, characters: newCharacters }; 
          setPresets(prev => [...prev, newPreset]); 
      } catch (e) { 
          console.error(e); 
          alert(translate('import.groupError')); 
      } 
  }, []);

  const createPreset = useCallback((name) => { 
      const newPreset = { id: generateUUID(), name, characters: [] }; 
      setCharacters([]); 
      setPresets(prev => [...prev, newPreset]); 
      return newPreset.id; 
  }, []);

  const loadPreset = useCallback((pid) => { 
      const p = presets.find(x => x.id === pid); 
      if(p) { setCharacters([...p.characters]); setActivePresetId(pid); } 
  }, [presets]);

  const saveToPreset = useCallback((pid) => { 
      setPresets(prev => prev.map(p => p.id === pid ? { ...p, characters } : p)); 
  }, [characters]);

  const exitPreset = useCallback(() => { setActivePresetId(null); setCharacters([]); }, []);
  
  const deletePreset = useCallback((id) => { 
      setPresets(prev => prev.filter(p => p.id !== id)); 
      if(activePresetId === id) { setActivePresetId(null); setCharacters([]); } 
  }, [activePresetId]);

  const mergePresets = useCallback((list) => { 
      setPresets(prev => { 
          const ids = new Set(prev.map(p => p.id)); 
          return [...prev, ...list.filter(p => !ids.has(p.id))]; 
      }); 
  }, []);

  const updatePreset = useCallback((id, updates) => { 
      setPresets(prev => prev.map(p => p.id === id ? { ...p, ...updates } : p)); 
  }, []);

  const resetAllData = async () => { 
      if (!window.electron) { 
          localStorage.clear(); 
          await imageDB.clearAll(); 
      } 
      window.location.reload(); 
  };

  const value = {
    isGMWindow, isGMWindowOpen,
    adventures, activeAdventureId: internalActiveAdventureId, activeAdventure, activeScene,
    createAdventure, deleteAdventure, updateAdventure, duplicateAdventure, setActiveAdventureId,
    exportAdventure, importAdventure,
    fileMode, library, libraryNotice, setLibraryNotice, autoOpenEntryId, setAutoOpenEntryId,
    loadAdventureEntry, refreshLibrary, openAdventureFile, openAdventurePath, relocateAdventure, showAdventureInFolder,
    soundboard, updateSoundboard, addPlaylist, addTrackToPlaylist, removeTrack, reorderPlaylist, playTrack, stopTrack, setMusicVolume, addTrackFolder, moveTrackItem,
    addSfx, removeSfx, updateSfx, reorderSfx, setSfxMasterVolume, triggerSfxRemote, broadcastDiceRoll, broadcastDiceClear,
    addScene, duplicateScene, updateScene, resizeAllTokens, updateSceneMap, setActiveScene, deleteScene,
    activeTool, setActiveTool, addFogArea, updateFogArea, deleteFogArea, deleteMultipleFogAreas,
    addTokenToLibrary, removeTokenFromLibrary, addTokenInstance, updateTokenInstance, deleteTokenInstance, deleteMultipleTokenInstances, importCharacterAsToken,
    addFolder, moveLibraryItem, renameLibraryItem, deleteLibraryItem, 
    addPin, updatePin, deletePin, deleteMultiplePins,
    gameState: { characters }, addCharacter, updateCharacter, deleteCharacter, setAllCharacters,
    presets, activePresetId, createPreset, loadPreset, saveToPreset, deletePreset, mergePresets, exitPreset, updatePreset, exportPreset, importPreset,
    resetAllData, getAudioDurationFromId, deleteGlobalAudio, remapAdventureAudioIds,
    availableFiles, refreshAudioSystem, toggleAdventurePinVisibility,
    addSceneFolder, moveSceneItem,
    brushSize, setBrushSize, brushColor, setBrushColor, updateSceneDrawing, updateSceneLighting,
    customSystems, addCustomSystem, updateCustomSystem, deleteCustomSystem,
    isSystemBuilderOpen, setIsSystemBuilderOpen,
    renameTrackItem, setCrossWindowSyncEnabled
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
};

export const useGame = () => useContext(GameContext);