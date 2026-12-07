import { WindowHeader } from '../ui/controls';
import { WINDOW_CLASS, WINDOW_TOP } from '../ui/styles';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { X, Trash2, Dices, RotateCcw } from 'lucide-react';
import { Die, DieSelector } from './DiceComponents';
import { useTranslation } from '../../i18n';

const DiceStyles = () => (
    <style>{`
        @keyframes shake-blur {
            0% { transform: translate(0, 0) rotate(0deg); filter: blur(0px); }
            20% { transform: translate(-4px, 4px) rotate(-8deg); filter: blur(1px); }
            40% { transform: translate(4px, -4px) rotate(8deg); filter: blur(2px); }
            60% { transform: translate(-4px, -2px) rotate(-8deg); filter: blur(1px); }
            80% { transform: translate(2px, 2px) rotate(4deg); filter: blur(0.5px); }
            100% { transform: translate(0, 0) rotate(0deg); filter: blur(0px); }
        }
        @keyframes pop-in {
            0% { transform: scale(0.5); opacity: 0; }
            70% { transform: scale(1.15); opacity: 1; }
            100% { transform: scale(1); opacity: 1; }
        }
        .animate-shake-blur { animation: shake-blur 0.12s infinite linear; }
        .animate-pop-in { animation: pop-in 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; }
    `}</style>
);

const rollDie = (type) => {
  const sides = parseInt(type.substring(1));
  return Math.floor(Math.random() * sides) + 1;
};

const DiceWindow = ({ onClose, WindowWrapperComponent }) => {
  const [pool, setPool] = useState([]); 
  const t = useTranslation();
  const [isRolling, setIsRolling] = useState(false);
  const [total, setTotal] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const scrollRef = useRef(null);

  const resultStats = useMemo(() => {
      if (!showResult || pool.length < 2) return { max: null, min: null };
      let max = -1;
      let min = 9999;
      pool.forEach(d => {
          if (d.value > max) max = d.value;
          if (d.value < min) min = d.value;
      });
      if (max === min) return { max: null, min: null };
      return { max, min };
  }, [pool, showResult]);

  const diceCounts = useMemo(() => {
      const counts = {};
      pool.forEach(d => { counts[d.type] = (counts[d.type] || 0) + 1; });
      return counts;
  }, [pool]);

  const triggerSound = (soundName) => {
     window.dispatchEvent(new CustomEvent('ecos-sfx-trigger-local', { detail: soundName }));
  };

  const handleAddDie = (type) => {
    if (isRolling) return;
    const newDie = { id: crypto.randomUUID(), type, value: null };
    setPool(prev => [...prev, newDie]);
    setShowResult(false);
    setTimeout(() => {
        if(scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, 10);
  };

  const handleRemoveDie = (id) => {
      if (isRolling) return;
      setPool(prev => prev.filter(d => d.id !== id));
      setShowResult(false);
  };

  const handleClear = () => {
    if (isRolling) return;
    setPool([]);
    setTotal(0);
    setShowResult(false);
  };

  const handleRoll = () => {
    if (pool.length === 0 || isRolling) return;

    setIsRolling(true);
    setShowResult(false);
    triggerSound('dice_shake'); 

    setTimeout(() => {
      let currentTotal = 0;
      
      const rolledPool = pool.map(d => {
        const val = rollDie(d.type);
        currentTotal += val;
        return { ...d, value: val };
      });

      rolledPool.sort((a, b) => b.value - a.value);

      setPool(rolledPool);
      setTotal(currentTotal);
      setIsRolling(false);
      setShowResult(true);
      triggerSound('dice_impact'); 
    }, 800);
  };

  return (
    <WindowWrapperComponent dragId="dice" className={`absolute ${WINDOW_TOP} right-4 w-80 flex flex-col z-50 overflow-hidden max-h-[60vh] ${WINDOW_CLASS}`}>
      <DiceStyles />

      <WindowHeader icon={Dices} title={t('dice.title')} onClose={onClose} closeLabel={t('common.close')}>
        {showResult && (
            <span className="mr-1 flex items-baseline gap-2 text-xs text-text-muted animate-in fade-in">
                {t('dice.total')}
                <span className="font-mono text-base tabular-nums text-text-main">{total}</span>
            </span>
        )}
      </WindowHeader>

      <div className="relative flex-1 min-h-[96px] flex flex-col overflow-hidden">
        
        <div ref={scrollRef} className="flex-1 overflow-y-auto scrollbar-thin relative p-4">
             {pool.length === 0 && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-white/10 pointer-events-none select-none">
                    <Dices size={48} strokeWidth={1} className="mb-2 opacity-50"/>
                    <span className="text-xs ">{t('dice.emptyTable')}</span>
                </div>
            )}
            
            <div className={`flex flex-wrap gap-3 justify-center ${pool.length > 8 ? 'content-start' : 'content-center h-full'}`}>
                {pool.map((die, idx) => (
                    <Die 
                        key={die.id} 
                        type={die.type} 
                        value={die.value} 
                        isRolling={isRolling} 
                        index={idx} 
                        onRemove={() => handleRemoveDie(die.id)}
                        showResult={showResult}
                        isMax={die.value === resultStats.max}
                        isMin={die.value === resultStats.min}
                    />
                ))}
            </div>
        </div>
      </div>

      <div className="p-4 border-t border-glass-border space-y-3 z-20 shrink-0">
        
        <div className="flex justify-between gap-1">
            {['d4', 'd6', 'd8', 'd10', 'd12', 'd20'].map(type => (
                <DieSelector 
                    key={type} 
                    type={type} 
                    count={diceCounts[type] || 0}
                    onClick={() => handleAddDie(type)} 
                />
            ))}
        </div>

        <div className="flex gap-2">
            <button 
                onClick={handleClear}
                disabled={isRolling || pool.length === 0}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-glass-border text-text-muted transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:opacity-40 disabled:pointer-events-none"
                title={t('dice.clearTable')}
            >
                <Trash2 size={16} />
            </button>
            
            <button 
                onClick={handleRoll}
                disabled={isRolling || pool.length === 0}
                className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors ${isRolling ? 'bg-white/10 text-text-secondary cursor-wait' : 'bg-white text-black hover:bg-white/90 active:scale-[0.98]'} disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-text-muted`}
            >
                {isRolling ? (
                    <><RotateCcw className="animate-spin" size={18}/> {t('dice.rolling')}</>
                ) : (
                    t('dice.roll')
                )}
            </button>
        </div>
      </div>

    </WindowWrapperComponent>
  );
};

export default DiceWindow;