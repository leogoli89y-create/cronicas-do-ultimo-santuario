
export enum GameState {
  MENU,
  PLAYING,
  PAUSED,
  LEVEL_UP,
  GAME_OVER,
  VICTORY,
  TUTORIAL,
  SETTINGS,
  LORE
}

export enum ClassType {
  MAGO = 'Mago',
  CAVALEIRO = 'Cavaleiro',
  BERSERKER = 'Berserker',
  PALADINO = 'Paladino'
}

export interface PlayerStats {
  maxHp: number;
  hp: number;
  speed: number;
  damage: number;
  area: number; // Range
  cooldown: number; // Attack speed (lower is better)
  defense: number;
  regeneration: number;
  amount: number; // Projectile count
}

export interface HeroClass {
  type: ClassType;
  name: string;
  description: string;
  baseStats: PlayerStats;
  color: string;
  ultName: string;
  spriteKey: string;
}

export interface Upgrade {
  id: string;
  name: string;
  description: string;
  rarity: 'common' | 'rare' | 'legendary';
  apply: (stats: PlayerStats) => PlayerStats;
}

export interface Vector2 {
  x: number;
  y: number;
}

// Gemini Types
export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

// Monster Types
export type EnemyBehavior = 'chase' | 'shooter' | 'charger' | 'kiting' | 'teleport' | 'encircle';

export interface EnemyConfig {
  id: string;
  name: string;
  sprite: string;
  baseHp: number;
  damage: number;
  speed: number;
  scale: number;
  color: string; // Tint or fallback
  minWave: number;
  rarity: 'common' | 'rare' | 'elite' | 'boss';
  behavior: EnemyBehavior;
  projectileColor?: string;
  description?: string;
  xpValue?: number; // Custom XP drop amount
  dodgeChance?: number; // 0.0 to 1.0
}

// Boss specific types
export interface BossPhase {
    threshold: number; // HP percentage (0.5 for 50%)
    name: string;
    behaviorModifier: (enemy: any) => void;
}
