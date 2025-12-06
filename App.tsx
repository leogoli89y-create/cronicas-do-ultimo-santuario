
import React, { useState, useEffect, useRef } from 'react';
import { GameState, HeroClass, PlayerStats, ClassType } from './types';
import { HEROES, UPGRADES } from './constants';
import GameCanvas from './components/GameCanvas';
import GeminiOracle from './components/GeminiOracle';
import { generateStrategyTip } from './services/geminiService';
import { playSound } from './services/audioService';

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>(GameState.MENU);
  const [selectedHero, setSelectedHero] = useState<HeroClass>(HEROES[0]);
  const [currentStats, setCurrentStats] = useState<PlayerStats>(HEROES[0].baseStats);
  const [gameStats, setGameStats] = useState({ wave: 1, level: 1 });
  const [showOracle, setShowOracle] = useState(false);
  const [playerUpgradeVersion, setPlayerUpgradeVersion] = useState(0);
  const [aiTip, setAiTip] = useState<string>('');
  
  // Tutorial State
  const [isTutorialLightMode, setIsTutorialLightMode] = useState(false);

  // HUD State separated from Logic State to allow high frequency updates
  const [hudState, setHudState] = useState({ 
    hp: HEROES[0].baseStats.hp, 
    maxHp: HEROES[0].baseStats.maxHp,
    xp: 0,
    nextLevelXp: 100,
    level: 1 
  });

  // Visual feedback state
  const [isDamaged, setIsDamaged] = useState(false);
  const prevHpRef = useRef(HEROES[0].baseStats.hp);

  useEffect(() => {
    // Check if HP dropped to trigger damage animation
    if (hudState.hp < prevHpRef.current) {
        setIsDamaged(true);
        const timer = setTimeout(() => setIsDamaged(false), 500);
        return () => clearTimeout(timer);
    }
    prevHpRef.current = hudState.hp;
  }, [hudState.hp]);

  const startGame = () => {
    playSound('pickup');
    const initialStats = JSON.parse(JSON.stringify(selectedHero.baseStats));
    setCurrentStats(initialStats);
    setHudState({
        hp: initialStats.hp,
        maxHp: initialStats.maxHp,
        xp: 0,
        nextLevelXp: 100,
        level: 1
    });
    prevHpRef.current = initialStats.hp; // Reset ref logic
    setGameStats({ wave: 1, level: 1 });
    setGameState(GameState.PLAYING);
    generateStrategyTip(selectedHero.name, 1).then(setAiTip);
  };

  const handleLevelUp = (currentHp: number) => {
    setGameState(GameState.LEVEL_UP);
    // Sync current HP so upgrade doesn't heal fully instantly
    setCurrentStats(prev => ({ ...prev, hp: currentHp }));
    setGameStats(prev => ({ ...prev, level: prev.level + 1 }));
  };

  const handleWaveComplete = (wave: number) => {
    setGameStats(prev => ({ ...prev, wave }));
    generateStrategyTip(selectedHero.name, wave).then(setAiTip);
  };

  const handleUpgradeSelect = (upgradeId: string) => {
    const upgrade = UPGRADES.find(u => u.id === upgradeId);
    if (upgrade) {
      setCurrentStats(prev => upgrade.apply(prev));
      setPlayerUpgradeVersion(v => v + 1);
      playSound('pickup');
    }
    setGameState(GameState.PLAYING);
  };

  const handleGameOver = (finalWave: number, finalLevel: number) => {
    setGameStats({ wave: finalWave, level: finalLevel });
    setGameState(GameState.GAME_OVER);
  };

  const handleUiUpdate = (hp: number, maxHp: number, xp: number, nextLevelXp: number, level: number) => {
    setHudState({ hp, maxHp, xp, nextLevelXp, level });
  };

  // --- COMPONENT HELPERS FOR TUTORIAL ---
  const KeyCap = ({ label, size = 'normal' }: { label: string, size?: 'normal'|'long' }) => (
    <div className={`${size === 'long' ? 'w-24' : 'w-10'} h-10 bg-gray-200 border-b-4 border-gray-400 rounded flex items-center justify-center font-bold text-gray-800 shadow-sm text-sm transform active:translate-y-1 active:border-b-0`}>
      {label}
    </div>
  );

  const MobileButton = ({ icon, color, label }: { icon: any, color: string, label?: string }) => (
    <div className="flex flex-col items-center gap-1">
      <div className={`w-12 h-12 rounded-full ${color} border-b-4 border-black/20 flex items-center justify-center text-white shadow-lg`}>
        {icon}
      </div>
      {label && <span className="text-[10px] font-bold uppercase opacity-80">{label}</span>}
    </div>
  );

  // --- RENDER HELPERS ---

  const renderMainMenu = () => (
    <div className="flex flex-col items-center justify-center min-h-screen bg-void-900 text-white relative overflow-hidden">
      {/* Background patterns */}
      <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-purple-900 via-black to-black"></div>
      
      <div className="z-10 text-center max-w-6xl w-full px-4 animate-in fade-in duration-1000">
        <h1 className="text-5xl md:text-8xl font-game text-transparent bg-clip-text bg-gradient-to-b from-red-600 to-red-900 mb-2 drop-shadow-[0_4px_0_#300]">
          CRÔNICAS
        </h1>
        <h2 className="text-2xl md:text-4xl font-game text-gray-500 mb-12 tracking-widest">
          DO ÚLTIMO SANTUÁRIO
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-16">
          {HEROES.map((hero) => (
            <div 
              key={hero.type}
              onClick={() => { setSelectedHero(hero); playSound('shoot'); }}
              className={`cursor-pointer p-6 border-4 rounded-xl transition-all duration-200 transform hover:-translate-y-2 relative overflow-hidden group ${
                selectedHero.type === hero.type 
                  ? 'border-magic-blue bg-magic-blue/10 shadow-[0_0_30px_rgba(77,166,255,0.3)]' 
                  : 'border-gray-800 bg-gray-900/80 hover:border-gray-600'
              }`}
            >
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent z-0"></div>
              <div className="relative z-10">
                <div className="w-20 h-20 mx-auto mb-4 rounded bg-black/50 border border-white/10 flex items-center justify-center pixel-font text-4xl">
                  {/* Placeholder for Sprite Preview */}
                  <div style={{color: hero.color}}>{hero.name[0]}</div>
                </div>
                <h3 className="font-game text-xl font-bold mb-2 text-white group-hover:text-magic-blue">{hero.name}</h3>
                <p className="text-xs text-gray-400 font-sans leading-relaxed min-h-[40px]">{hero.description}</p>
                <div className="mt-4 text-xs font-bold text-yellow-500 border-t border-white/10 pt-2">ULT: {hero.ultName}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-4 items-center">
          <button 
            onClick={startGame}
            className="bg-red-700 hover:bg-red-600 text-white font-game text-3xl py-4 px-16 rounded shadow-[0_6px_0_#500] active:shadow-none active:translate-y-[6px] transition-all"
          >
            JOGAR
          </button>
          
          <button 
            onClick={() => { playSound('pickup'); setGameState(GameState.TUTORIAL); }}
            className="text-gray-400 hover:text-white font-game text-xl py-2 px-8 border border-gray-700 hover:border-gray-500 rounded transition-all"
          >
            COMO JOGAR
          </button>
        </div>

        <button 
          onClick={() => setShowOracle(true)}
          className="mt-8 text-magic-blue hover:text-white underline font-game text-sm tracking-wide opacity-80 hover:opacity-100"
        >
          CONSULTAR ORÁCULO
        </button>
      </div>
    </div>
  );

  const renderTutorial = () => {
    const bgClass = isTutorialLightMode ? 'bg-slate-200 text-slate-900' : 'bg-void-900 text-white';
    const cardClass = isTutorialLightMode ? 'bg-white border-slate-300 shadow-lg' : 'bg-black/40 border-gray-700';
    const textMuted = isTutorialLightMode ? 'text-slate-500' : 'text-gray-400';
    const sectionTitle = isTutorialLightMode ? 'text-slate-800' : 'text-magic-blue';

    return (
      <div className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto py-10 ${bgClass} transition-colors duration-300`}>
        <div className="max-w-6xl w-full px-4 animate-in fade-in zoom-in duration-300">
          
          {/* Header */}
          <div className="flex justify-between items-center mb-8 border-b border-gray-500/20 pb-4">
            <h2 className="text-4xl font-game">TUTORIAL DE BATALHA</h2>
            <div className="flex gap-4 items-center">
               <button 
                 onClick={() => setIsTutorialLightMode(!isTutorialLightMode)}
                 className={`px-4 py-2 rounded font-bold text-xs uppercase border ${isTutorialLightMode ? 'border-black text-black' : 'border-white text-white'}`}
               >
                 {isTutorialLightMode ? 'Modo Escuro' : 'Modo Claro'}
               </button>
               <button onClick={() => setGameState(GameState.MENU)} className="text-2xl hover:text-red-500 font-bold">&times;</button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
            
            {/* PC Controls */}
            <div className={`p-6 rounded-xl border-2 ${cardClass}`}>
              <div className="flex items-center gap-3 mb-6">
                 <span className="text-3xl">💻</span>
                 <h3 className={`text-2xl font-game ${sectionTitle}`}>CONTROLES PC</h3>
              </div>

              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <span className="font-bold">Movimento</span>
                  <div className="flex flex-col items-center gap-1">
                    <KeyCap label="W" />
                    <div className="flex gap-1">
                      <KeyCap label="A" />
                      <KeyCap label="S" />
                      <KeyCap label="D" />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="font-bold">Ataque Básico</span>
                  <div className="flex items-center gap-2">
                     <svg className="w-8 h-10 text-gray-400" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M12 0C6.48 0 2 4.48 2 10v10c0 2.21 1.79 4 4 4h12c2.21 0 4-1.79 4-4V10c0-5.52-4.48-10-10-10zm2 9H9V7h5v2z"/>
                        <circle cx="9" cy="5" r="2" fill="red" /> 
                     </svg>
                     <span className="text-xs font-mono uppercase bg-red-600/20 text-red-500 px-2 py-1 rounded">Mouse Esq.</span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="font-bold">Habilidade Especial</span>
                  <KeyCap label="ESPAÇO" size="long" />
                </div>

                <div className="flex items-center justify-between">
                  <span className="font-bold">Usar Poção</span>
                  <KeyCap label="Q" />
                </div>

                <div className="flex items-center justify-between">
                  <span className="font-bold">Inventário</span>
                  <KeyCap label="I" />
                </div>

                 <div className="flex items-center justify-between">
                  <span className="font-bold">Pausar</span>
                  <KeyCap label="ESC" />
                </div>
              </div>
            </div>

            {/* Mobile Controls */}
            <div className={`p-6 rounded-xl border-2 ${cardClass}`}>
              <div className="flex items-center gap-3 mb-6">
                 <span className="text-3xl">📱</span>
                 <h3 className={`text-2xl font-game ${sectionTitle}`}>CONTROLES MOBILE</h3>
              </div>

              <div className="relative h-64 bg-gray-800/50 rounded-lg border border-white/10 mb-4 p-4 flex justify-between items-end">
                  {/* Virtual Joystick Visual */}
                  <div className="relative w-24 h-24 rounded-full border-2 border-white/20 bg-black/20 flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-white/50 shadow-lg translate-x-[-10px] translate-y-[-10px]"></div>
                      <span className="absolute -bottom-6 text-[10px] uppercase font-bold text-gray-400">Joystick</span>
                  </div>

                  {/* Action Buttons */}
                  <div className="grid grid-cols-2 gap-4 mb-2">
                       <div className="col-span-2 flex justify-end">
                           <MobileButton icon="⚔️" color="bg-red-500" label="ATACAR" />
                       </div>
                       <MobileButton icon="⚡" color="bg-yellow-500" label="SKILL" />
                       <MobileButton icon="🧪" color="bg-green-500" label="ITEM" />
                  </div>
                  
                  {/* Top HUD icons */}
                  <div className="absolute top-2 right-2 flex gap-2">
                     <div className="w-6 h-6 bg-gray-600 rounded flex items-center justify-center text-[10px]">🎒</div>
                     <div className="w-6 h-6 bg-gray-600 rounded flex items-center justify-center text-[10px]">⏸</div>
                  </div>
              </div>

              <p className={`text-center text-sm ${textMuted}`}>
                A interface se adapta automaticamente ao detectar toque.
              </p>
            </div>
          </div>

          {/* Tips Section */}
          <div className={`p-6 rounded-xl border-l-4 border-yellow-500 ${isTutorialLightMode ? 'bg-yellow-50' : 'bg-yellow-900/20'}`}>
            <h3 className="text-xl font-game text-yellow-600 mb-4 flex items-center gap-2">
              <span className="text-2xl">💡</span> DICAS DE SOBREVIVÊNCIA
            </h3>
            <ul className={`grid grid-cols-1 md:grid-cols-2 gap-3 text-sm font-medium ${isTutorialLightMode ? 'text-slate-700' : 'text-gray-300'}`}>
               <li className="flex gap-2"><span>🏃</span> "Mantenha-se sempre em movimento."</li>
               <li className="flex gap-2"><span>💎</span> "Colete XP para evoluir rapidamente."</li>
               <li className="flex gap-2"><span>🔥</span> "Use habilidades especiais em hordas grandes."</li>
               <li className="flex gap-2"><span>✨</span> "Itens de cura aparecem com brilho."</li>
               <li className="flex gap-2"><span>👹</span> "Chefes surgem ao final de cada onda (60s)."</li>
               <li className="flex gap-2"><span>🛡️</span> "Evolua DEFESA se estiver tomando muito dano."</li>
            </ul>
          </div>

          <div className="mt-8 flex justify-center">
             <button 
                onClick={() => setGameState(GameState.MENU)}
                className="bg-magic-blue hover:bg-blue-600 text-black font-game text-xl py-3 px-12 rounded shadow-lg transition-transform hover:scale-105"
             >
                ENTENDI!
             </button>
          </div>

        </div>
      </div>
    );
  };

  const renderLevelUp = () => {
    const options = UPGRADES.sort(() => 0.5 - Math.random()).slice(0, 3);
    
    return (
      <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 animate-in zoom-in-95 duration-200">
        <div className="max-w-5xl w-full p-8 text-center">
          <h2 className="text-5xl text-yellow-400 font-game mb-12 drop-shadow-[0_0_10px_rgba(255,215,0,0.5)]">LEVEL UP!</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {options.map((upg, idx) => (
              <button
                key={idx}
                onClick={() => handleUpgradeSelect(upg.id)}
                className="bg-void-800 border-2 border-gray-600 hover:border-yellow-400 p-8 rounded-lg group transition-all hover:bg-void-800 hover:scale-105 relative overflow-hidden"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                <div className={`text-xs mb-3 uppercase tracking-[0.2em] font-bold ${
                  upg.rarity === 'legendary' ? 'text-purple-400' : upg.rarity === 'rare' ? 'text-blue-400' : 'text-gray-500'
                }`}>
                  {upg.rarity}
                </div>
                <h3 className="text-2xl font-bold mb-4 text-white group-hover:text-yellow-300 font-game">{upg.name}</h3>
                <p className="text-gray-400 group-hover:text-white transition-colors">{upg.description}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderHUD = () => (
    <div className="absolute top-0 left-0 w-full p-6 pointer-events-none z-20 flex justify-between items-start">
      <div className="flex flex-col gap-3">
        {/* HP Bar */}
        <div className="flex items-center gap-2">
            <span className="text-red-500 font-bold font-game w-8">HP</span>
            <div className={`w-64 h-8 bg-black border-2 ${isDamaged ? 'border-red-500 animate-pulse-fast' : 'border-gray-700'} rounded relative overflow-hidden skew-x-[-10deg]`}>
            <div 
                className="h-full bg-gradient-to-r from-red-800 to-red-500 transition-all duration-150 ease-out"
                style={{ width: `${Math.max(0, (hudState.hp / hudState.maxHp) * 100)}%` }}
            ></div>
            <span className="absolute inset-0 flex items-center justify-center text-sm font-bold drop-shadow text-white skew-x-[10deg]">
                {Math.ceil(hudState.hp)} / {Math.ceil(hudState.maxHp)}
            </span>
            </div>
        </div>
        
        {/* XP Bar */}
        <div className="flex items-center gap-2">
            <span className="text-yellow-500 font-bold font-game w-8">XP</span>
            <div className="w-64 h-4 bg-black border border-gray-700 rounded relative overflow-hidden skew-x-[-10deg]">
            <div 
                className="h-full bg-gradient-to-r from-yellow-800 to-yellow-500 transition-all duration-150 ease-out"
                style={{ width: `${Math.max(0, (hudState.xp / hudState.nextLevelXp) * 100)}%` }}
            ></div>
            </div>
        </div>

        <div className="text-yellow-400 font-game text-xl drop-shadow-[0_2px_0_#000]">
          LVL {hudState.level}
        </div>
      </div>

      <div className="flex flex-col items-end">
        <div className="text-white font-game text-3xl drop-shadow-[0_2px_0_#000]">
          ONDA <span className="text-red-500">{gameStats.wave}</span>
        </div>
        {aiTip && (
           <div className="mt-4 max-w-xs bg-black/80 p-3 rounded-tr-xl border-l-4 border-magic-blue text-sm text-blue-200 shadow-lg animate-pulse">
             <span className="text-magic-blue font-bold block mb-1 text-xs">CONSELHO TÁTICO:</span>
             "{aiTip}"
           </div>
        )}
      </div>
    </div>
  );

  const renderGameOver = () => (
    <div className="fixed inset-0 bg-red-950/90 flex flex-col items-center justify-center z-50 text-center animate-in fade-in duration-500">
      <h2 className="text-8xl text-black font-game mb-4 stroke-white text-stroke-2">DERROTA</h2>
      <p className="text-3xl text-white mb-12 font-game">Você caiu na Onda {gameStats.wave}</p>
      <button 
        onClick={() => setGameState(GameState.MENU)}
        className="bg-black hover:bg-gray-900 text-white font-game text-xl py-4 px-12 rounded border-2 border-white hover:scale-110 transition-transform"
      >
        VOLTAR AO MENU
      </button>
    </div>
  );

  return (
    <div className="w-full h-screen overflow-hidden bg-void-900 relative font-sans select-none">
      {gameState === GameState.MENU && renderMainMenu()}
      {gameState === GameState.TUTORIAL && renderTutorial()}
      
      {gameState === GameState.PLAYING || gameState === GameState.LEVEL_UP ? (
        <>
          <GameCanvas 
            gameState={gameState}
            selectedHero={selectedHero}
            onGameOver={handleGameOver}
            onLevelUp={handleLevelUp}
            onWaveComplete={handleWaveComplete}
            onUiUpdate={handleUiUpdate}
            playerUpgradeVersion={playerUpgradeVersion}
            currentStats={currentStats}
          />
          {renderHUD()}
          {gameState === GameState.LEVEL_UP && renderLevelUp()}
        </>
      ) : null}

      {gameState === GameState.GAME_OVER && renderGameOver()}

      {showOracle && <GeminiOracle onClose={() => setShowOracle(false)} />}
    </div>
  );
};

export default App;
