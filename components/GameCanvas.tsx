




import React, { useRef, useEffect, useCallback } from 'react';
import { GameState, HeroClass, PlayerStats, ClassType, Particle, EnemyConfig, EnemyBehavior } from '../types';
import { SPRITES, MAP_THEMES, MONSTER_REGISTRY } from '../constants';
import { playSound } from '../services/audioService';

interface GameCanvasProps {
  gameState: GameState;
  selectedHero: HeroClass;
  onGameOver: (waves: number, level: number) => void;
  onLevelUp: (currentHp: number) => void;
  onWaveComplete: (wave: number) => void;
  onUiUpdate: (hp: number, maxHp: number, xp: number, nextLevelXp: number, level: number) => void;
  playerUpgradeVersion: number;
  currentStats: PlayerStats;
}

const SCALE = 2; // Pixel art scaling
const TILE_SIZE = 12;
const MAP_CHUNK_SIZE = 64; // Distance between potential decoration slots

interface Enemy {
    id: string;
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    damage: number;
    speed: number;
    radius: number;
    sprite: string;
    color: string;
    knockback: {x: number, y: number};
    scale: number;
    rarity: string;
    behavior: EnemyBehavior;
    projectileColor?: string;
    attackCooldown: number;
    aiState: number; // For complex behaviors like Teleport phases
    alpha: number; // Opacity for teleporting/cloaking
    encircleDir: number; // 1 or -1
    xpValue?: number; // Custom XP value
    dodgeChance?: number;
    dodgeCooldown: number;
    isRaged?: boolean;
}

const GameCanvas: React.FC<GameCanvasProps> = ({
  gameState,
  selectedHero,
  onGameOver,
  onLevelUp,
  onWaveComplete,
  onUiUpdate,
  playerUpgradeVersion,
  currentStats
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>();
  
  // Game State Refs
  const playerRef = useRef({
    x: 0,
    y: 0,
    stats: { ...selectedHero.baseStats },
    xp: 0,
    level: 1,
    nextLevelXp: 100,
    direction: 1, // 1 right, -1 left
    iframe: 0,
    animFrame: 0
  });

  const enemiesRef = useRef<Enemy[]>([]);
  const projectilesRef = useRef<any[]>([]);
  const xpGemsRef = useRef<any[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const damageNumbersRef = useRef<any[]>([]);
  
  // Wave Logic
  const frameCountRef = useRef(0);
  const waveRef = useRef(1);
  const waveTimerRef = useRef(0); // Frames in current wave
  const isBossWaveRef = useRef(false);
  const bossSpawnedRef = useRef(false);

  // Input
  const keysRef = useRef<{ [key: string]: boolean }>({});
  
  // Sprite Cache
  const spriteCache = useRef<Record<string, HTMLCanvasElement>>({});

  // --- SPRITE GENERATION ---
  const generateSprite = (key: string): HTMLCanvasElement => {
    if (spriteCache.current[key]) return spriteCache.current[key];
    
    const grid = SPRITES[key] || SPRITES['ENEMY_MINION'];
    const c = document.createElement('canvas');
    c.width = TILE_SIZE * SCALE;
    c.height = TILE_SIZE * SCALE;
    const ctx = c.getContext('2d');
    if (!ctx) return c;

    ctx.imageSmoothingEnabled = false;
    const pixelSize = SCALE;

    grid.forEach((row, y) => {
      row.forEach((col, x) => {
        if (col !== '0') {
          ctx.fillStyle = col;
          ctx.fillRect(x * pixelSize, y * pixelSize, pixelSize, pixelSize);
        }
      });
    });

    spriteCache.current[key] = c;
    return c;
  };

  useEffect(() => {
    // Pre-generate sprites
    Object.keys(SPRITES).forEach(key => generateSprite(key));
  }, []);

  useEffect(() => {
    // When stats change from outside (App), update playerRef
    const oldHp = playerRef.current.stats.hp;
    playerRef.current.stats = { ...currentStats };
    
    // If it's an upgrade (version > 0), give a small heal or just respect the new stats
    if (playerUpgradeVersion > 0) {
       // Apply heal on level up
       playerRef.current.stats.hp = Math.min(playerRef.current.stats.hp + 20, playerRef.current.stats.maxHp);
    } 
  }, [playerUpgradeVersion, currentStats]);

  // --- PSEUDO RANDOM GENERATOR FOR MAP ---
  const pseudoRandom = (x: number, y: number) => {
    return Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
  };

  const spawnParticles = (x: number, y: number, color: string, count: number) => {
    for(let i=0; i<count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 3;
        particlesRef.current.push({
            x, y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 30 + Math.random() * 20,
            color,
            size: Math.random() * 3 + 1
        });
    }
  };

  const spawnEnemy = (canvasWidth: number, canvasHeight: number, isBoss = false) => {
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.max(canvasWidth, canvasHeight) / 1.5 + 50;
    const x = canvasWidth / 2 + Math.cos(angle) * distance + playerRef.current.x - (canvasWidth / 2);
    const y = canvasHeight / 2 + Math.sin(angle) * distance + playerRef.current.y - (canvasHeight / 2);

    let config: EnemyConfig;

    if (isBoss) {
        config = MONSTER_REGISTRY.find(m => m.rarity === 'boss') || MONSTER_REGISTRY[0];
    } else {
        // Filter by wave
        const available = MONSTER_REGISTRY.filter(m => waveRef.current >= m.minWave && m.rarity !== 'boss');
        // Weighted random for rarity: elite is rare
        const rand = Math.random();
        let rarityFilter = 'common';
        if (rand > 0.95) rarityFilter = 'elite';
        else if (rand > 0.8) rarityFilter = 'rare';

        const candidates = available.filter(m => m.rarity === rarityFilter);
        // Fallback if no elites/rares available yet
        const pool = candidates.length > 0 ? candidates : available;
        
        config = pool[Math.floor(Math.random() * pool.length)] || MONSTER_REGISTRY[0];
    }

    // SCALING FORMULAS
    const waveIndex = waveRef.current - 1;
    let finalHp: number;
    
    if (isBoss) {
        // Boss HP: (Base * 1.3^wave) * 2
        finalHp = (config.baseHp * Math.pow(1.3, waveIndex)) * 2;
    } else {
        // Common HP: Base * 1.15^wave
        finalHp = config.baseHp * Math.pow(1.15, waveIndex);
    }

    // Stat boost per wave
    const damageBoost = config.damage * (1 + waveIndex * 0.1);
    const speedBoost = config.speed * (1 + waveIndex * 0.05);

    enemiesRef.current.push({
      id: Math.random().toString(),
      x,
      y,
      hp: finalHp,
      maxHp: finalHp,
      damage: damageBoost,
      speed: speedBoost,
      radius: 12 * config.scale,
      sprite: config.sprite,
      color: config.color,
      knockback: {x: 0, y:0},
      scale: config.scale,
      rarity: config.rarity,
      behavior: config.behavior,
      projectileColor: config.projectileColor,
      attackCooldown: Math.random() * 100, // randomize start
      aiState: 0,
      alpha: 1.0,
      encircleDir: Math.random() > 0.5 ? 1 : -1,
      xpValue: config.xpValue,
      dodgeChance: config.dodgeChance || 0,
      dodgeCooldown: 0,
      isRaged: false
    });

    if (isBoss) {
      playSound('boss');
      bossSpawnedRef.current = true;
    }
  };

  const drawEnvironment = (ctx: CanvasRenderingContext2D, width: number, height: number, playerX: number, playerY: number) => {
    // Current Theme
    const theme = isBossWaveRef.current ? MAP_THEMES.VOLCANO : MAP_THEMES.FOREST;

    // Fill Background
    ctx.fillStyle = theme.background;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    // Center camera on player
    ctx.translate(width / 2 - playerX, height / 2 - playerY);

    const startX = Math.floor((playerX - width / 2) / MAP_CHUNK_SIZE) * MAP_CHUNK_SIZE;
    const startY = Math.floor((playerY - height / 2) / MAP_CHUNK_SIZE) * MAP_CHUNK_SIZE;
    const endX = Math.floor((playerX + width / 2) / MAP_CHUNK_SIZE) * MAP_CHUNK_SIZE + MAP_CHUNK_SIZE;
    const endY = Math.floor((playerY + height / 2) / MAP_CHUNK_SIZE) * MAP_CHUNK_SIZE + MAP_CHUNK_SIZE;

    for (let x = startX; x <= endX; x += MAP_CHUNK_SIZE) {
      for (let y = startY; y <= endY; y += MAP_CHUNK_SIZE) {
        const rand = pseudoRandom(x, y);

        // Ground Details
        if (rand < 0.3) {
           ctx.fillStyle = theme.path;
           ctx.beginPath();
           ctx.arc(x + 32, y + 32, 25 + rand * 10, 0, Math.PI * 2);
           ctx.fill();
        } else if (rand > 0.8) {
           ctx.fillStyle = theme.detail_color; 
           ctx.fillRect(x + 10, y + 10, 4, 4);
           ctx.fillRect(x + 40, y + 50, 4, 4);
        }

        // Objects
        const objRand = pseudoRandom(x + 100, y - 100);
        let spawned = false;
        for (const obj of theme.objects) {
            if (!spawned && objRand < obj.chance) {
                const sprite = spriteCache.current[obj.key];
                if (sprite) {
                    ctx.drawImage(
                        sprite, 
                        x + (MAP_CHUNK_SIZE - sprite.width*obj.scale)/2, 
                        y + (MAP_CHUNK_SIZE - sprite.height*obj.scale)/2,
                        sprite.width * obj.scale,
                        sprite.height * obj.scale
                    );
                }
                spawned = true;
            }
        }
      }
    }
    ctx.restore();
  };

  const updateGame = (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    const player = playerRef.current;
    
    // UI Update
    if (frameCountRef.current % 6 === 0) {
        onUiUpdate(player.stats.hp, player.stats.maxHp, player.xp, player.nextLevelXp, player.level);
    }

    // --- MOVEMENT ---
    let dx = 0;
    let dy = 0;
    if (keysRef.current['w'] || keysRef.current['arrowup']) dy -= 1;
    if (keysRef.current['s'] || keysRef.current['arrowdown']) dy += 1;
    if (keysRef.current['a'] || keysRef.current['arrowleft']) { dx -= 1; player.direction = -1; }
    if (keysRef.current['d'] || keysRef.current['arrowright']) { dx += 1; player.direction = 1; }

    if (dx !== 0 || dy !== 0) {
      const len = Math.sqrt(dx * dx + dy * dy);
      dx /= len;
      dy /= len;
    }

    player.x += dx * player.stats.speed;
    player.y += dy * player.stats.speed;
    
    // World Bounds
    const WORLD_SIZE = 2500;
    player.x = Math.max(-WORLD_SIZE, Math.min(WORLD_SIZE, player.x));
    player.y = Math.max(-WORLD_SIZE, Math.min(WORLD_SIZE, player.y));

    // Regen
    if (frameCountRef.current % 60 === 0 && player.stats.hp < player.stats.maxHp) {
        player.stats.hp += player.stats.regeneration;
    }
    if (player.iframe > 0) player.iframe--;

    // --- COMBAT ---
    const cooldownFrames = Math.max(1, Math.floor(player.stats.cooldown));
    
    if (frameCountRef.current % cooldownFrames === 0) {
      let nearest = null;
      let minDist = Infinity;
      
      for (const enemy of enemiesRef.current) {
        // Can't target invisible/teleporting enemies
        if (enemy.alpha < 0.5) continue; 

        const dist = Math.sqrt((enemy.x - player.x) ** 2 + (enemy.y - player.y) ** 2);
        if (dist < player.stats.area + 300 && dist < minDist) {
          minDist = dist;
          nearest = enemy;
        }
      }

      if (nearest || selectedHero.type === ClassType.BERSERKER || selectedHero.type === ClassType.CAVALEIRO) {
        playSound('shoot');
        const count = player.stats.amount || 1;
        
        for (let i = 0; i < count; i++) {
            let targetAngle = nearest ? Math.atan2(nearest.y - player.y, nearest.x - player.x) : (player.direction === 1 ? 0 : Math.PI);
            
            // Spread
            if (count > 1) {
                targetAngle += (i - (count-1)/2) * 0.2;
            }

            // Projectiles
            if (selectedHero.type === ClassType.MAGO) {
                projectilesRef.current.push({
                    x: player.x,
                    y: player.y,
                    vx: Math.cos(targetAngle) * 7,
                    vy: Math.sin(targetAngle) * 7,
                    life: 80,
                    damage: player.stats.damage,
                    radius: 6,
                    color: '#4da6ff',
                    type: 'player_missile'
                });
            } else if (selectedHero.type === ClassType.CAVALEIRO) {
                projectilesRef.current.push({
                    x: player.x,
                    y: player.y,
                    vx: Math.cos(targetAngle) * 5,
                    vy: Math.sin(targetAngle) * 5,
                    life: 15,
                    damage: player.stats.damage * 1.5,
                    radius: 40,
                    color: '#ffffff',
                    type: 'player_slash',
                    pierce: 99
                });
            } else if (selectedHero.type === ClassType.BERSERKER) {
                 projectilesRef.current.push({
                    x: player.x,
                    y: player.y,
                    vx: Math.cos(targetAngle + (frameCountRef.current * 0.5)) * 1,
                    vy: Math.sin(targetAngle + (frameCountRef.current * 0.5)) * 1,
                    life: 5,
                    damage: player.stats.damage,
                    radius: 50,
                    color: '#cc0000',
                    type: 'player_spin',
                    pierce: 99
                });
            } else if (selectedHero.type === ClassType.PALADINO) {
                 projectilesRef.current.push({
                    x: player.x,
                    y: player.y,
                    vx: Math.cos(targetAngle) * 6,
                    vy: Math.sin(targetAngle) * 6,
                    life: 60,
                    damage: player.stats.damage,
                    radius: 8,
                    color: '#ffcc00',
                    type: 'player_pierce',
                    pierce: 3
                });
            }
        }
      }
    }

    // --- PHYSICS UPDATE ---
    
    // Projectiles
    projectilesRef.current.forEach(p => {
      if (p.type === 'player_spin') {
        p.x = player.x;
        p.y = player.y;
      } else {
        p.x += p.vx;
        p.y += p.vy;
      }
      p.life--;
    });
    projectilesRef.current = projectilesRef.current.filter(p => p.life > 0);

    // Enemies
    const survivors: Enemy[] = [];
    enemiesRef.current.forEach(enemy => {
      // Knockback decay
      enemy.x += enemy.knockback.x;
      enemy.y += enemy.knockback.y;
      enemy.knockback.x *= 0.8;
      enemy.knockback.y *= 0.8;

      // Dodge Cooldown
      if (enemy.dodgeCooldown > 0) enemy.dodgeCooldown--;

      const distToPlayer = Math.sqrt((player.x - enemy.x) ** 2 + (player.y - enemy.y) ** 2);
      const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);

      // --- BOSS PHASE LOGIC ---
      if (enemy.rarity === 'boss') {
          if (!enemy.isRaged && enemy.hp < enemy.maxHp * 0.5) {
              enemy.isRaged = true;
              enemy.speed *= 1.5;
              enemy.attackCooldown = 0;
              spawnParticles(enemy.x, enemy.y, '#ff0000', 30);
              playSound('boss');
          }
      }

      // --- ADVANCED AI BEHAVIOR ---
      let moveSpeed = enemy.speed;
      let moveAngle = angle;
      let isMoving = true;

      // TELEPORT Logic
      if (enemy.behavior === 'teleport') {
        // State 0: Chasing, State 1: Vanishing, State 2: Appearing
        enemy.attackCooldown--;
        
        if (enemy.aiState === 0) {
            // Chase Phase
            if (enemy.attackCooldown <= 0) {
                enemy.aiState = 1; // Start Vanishing
                enemy.attackCooldown = 60; // 1 second vanish time
            }
        } else if (enemy.aiState === 1) {
            // Vanishing Phase
            isMoving = false;
            enemy.alpha -= 0.05;
            if (enemy.alpha <= 0) {
                enemy.alpha = 0;
                // TELEPORT!
                const teleportAngle = Math.random() * Math.PI * 2;
                const distance = 100 + Math.random() * 100;
                enemy.x = player.x + Math.cos(teleportAngle) * distance;
                enemy.y = player.y + Math.sin(teleportAngle) * distance;
                enemy.aiState = 2;
                enemy.attackCooldown = 30; // 0.5 sec re-appear
            }
        } else if (enemy.aiState === 2) {
            // Appearing Phase
            isMoving = false;
            enemy.alpha += 0.05;
            if (enemy.alpha >= 1) {
                enemy.alpha = 1;
                enemy.aiState = 0;
                enemy.attackCooldown = 300 + Math.random() * 200; // 5-8 seconds before next TP
            }
        }
      }

      // KITING Logic
      else if (enemy.behavior === 'kiting') {
         // Shoot logic
         enemy.attackCooldown--;
         if (enemy.attackCooldown <= 0 && distToPlayer < 400 && enemy.alpha > 0.5) {
               projectilesRef.current.push({
                    x: enemy.x,
                    y: enemy.y,
                    vx: Math.cos(angle) * 4,
                    vy: Math.sin(angle) * 4,
                    life: 100,
                    damage: enemy.damage,
                    radius: 5,
                    color: enemy.projectileColor || '#ff00ff',
                    type: 'enemy_bullet'
               });
               enemy.attackCooldown = 120; // 2 seconds
               playSound('shoot');
         }

         // Move Logic
         if (distToPlayer < 200) {
             // Too close! Run away!
             moveAngle = angle + Math.PI; // Invert direction
             moveSpeed = enemy.speed * 1.2;
         } else if (distToPlayer > 350) {
             // Too far, get closer
             moveAngle = angle;
         } else {
             // Sweet spot, strafe or stop
             isMoving = false; 
         }
      } 
      
      // SHOOTER Logic (Classic)
      else if (enemy.behavior === 'shooter') {
          if (distToPlayer < 250) {
              moveSpeed = 0; 
              isMoving = false;
          } else if (distToPlayer < 400) {
              moveSpeed = enemy.speed * 0.5;
          }
          
          enemy.attackCooldown--;
          if (enemy.attackCooldown <= 0 && distToPlayer < 400) {
               projectilesRef.current.push({
                    x: enemy.x,
                    y: enemy.y,
                    vx: Math.cos(angle) * 4,
                    vy: Math.sin(angle) * 4,
                    life: 100,
                    damage: enemy.damage,
                    radius: 5,
                    color: enemy.projectileColor || '#ff0000',
                    type: 'enemy_bullet'
               });
               enemy.attackCooldown = 120; // 2 seconds
               playSound('shoot'); 
          }
      } 
      
      // CHARGER Logic
      else if (enemy.behavior === 'charger') {
           enemy.attackCooldown--;
           if (enemy.attackCooldown <= 0) {
               // Charge!
               moveSpeed = enemy.speed * 3.5;
               if (enemy.attackCooldown < -25) { // Dash duration
                   enemy.attackCooldown = 200 + Math.random() * 100;
               }
           }
      }

      // ENCIRCLE Logic
      else if (enemy.behavior === 'encircle') {
          // Tangential movement
          // If we just use tangent, they orbit perfectly. We want them to spiral in.
          // Tangent angle is angle + 90deg (PI/2)
          const tangent = angle + (Math.PI / 2 * enemy.encircleDir);
          
          // Blend Chase (angle) and Orbit (tangent)
          // As they get closer, orbit more. Far away, chase more.
          const orbitWeight = Math.min(1, 300 / (distToPlayer + 1)); 
          
          const chaseX = Math.cos(angle);
          const chaseY = Math.sin(angle);
          const tanX = Math.cos(tangent);
          const tanY = Math.sin(tangent);

          const finalX = (chaseX * 0.4) + (tanX * 0.6);
          const finalY = (chaseY * 0.4) + (tanY * 0.6);
          
          moveAngle = Math.atan2(finalY, finalX);
      }

      if (isMoving && enemy.alpha > 0.1) {
          enemy.x += Math.cos(moveAngle) * moveSpeed;
          enemy.y += Math.sin(moveAngle) * moveSpeed;
      }
      
      // Collision vs other enemies (Push away to prevent stacking)
      if (enemy.alpha > 0.5) {
          enemiesRef.current.forEach(other => {
            if (enemy === other || other.alpha < 0.5) return;
            const dist = Math.sqrt((enemy.x - other.x)**2 + (enemy.y - other.y)**2);
            if (dist < enemy.radius + other.radius) {
                const pushAngle = Math.atan2(enemy.y - other.y, enemy.x - other.x);
                enemy.x += Math.cos(pushAngle) * 0.5;
                enemy.y += Math.sin(pushAngle) * 0.5;
            }
          });
      }

      // Player Projectile Hits Enemy
      if (enemy.alpha > 0.5) { // Can't hit invisible enemies
          projectilesRef.current.forEach(proj => {
            if (proj.type.startsWith('enemy')) return; // Enemy bullets don't hurt enemies
            if (proj.hitList && proj.hitList.includes(enemy)) return;
            
            const dist = Math.sqrt((proj.x - enemy.x) ** 2 + (proj.y - enemy.y) ** 2);
            if (dist < enemy.radius + proj.radius) {
                
                // DODGE CHECK
                if (enemy.dodgeChance && enemy.dodgeChance > 0 && Math.random() < enemy.dodgeChance && enemy.dodgeCooldown <= 0) {
                     enemy.dodgeCooldown = 45; // 0.75s cooldown
                     
                     // Dodge Direction: Side Step (perpendicular to incoming projectile)
                     const hitAngle = Math.atan2(enemy.y - proj.y, enemy.x - proj.x);
                     const dodgeDir = Math.random() > 0.5 ? 1 : -1;
                     const dodgeAngle = hitAngle + (Math.PI / 2 * dodgeDir);
                     const dodgePower = 40;

                     // Visual: Ghost Trail (simulate rapid movement)
                     spawnParticles(enemy.x, enemy.y, enemy.color, 5); // Leave particles behind

                     // Apply Position Shift
                     enemy.x += Math.cos(dodgeAngle) * dodgePower;
                     enemy.y += Math.sin(dodgeAngle) * dodgePower;
                     
                     damageNumbersRef.current.push({
                        x: enemy.x,
                        y: enemy.y - 30,
                        value: 'DODGE',
                        life: 40,
                        color: '#ffff00'
                     });
                     
                     return; // No damage taken
                }

                enemy.hp -= proj.damage;
                spawnParticles(enemy.x, enemy.y, enemy.rarity === 'boss' ? '#purple' : '#990000', 3);
                playSound('hit');
                
                // Knockback
                const kAngle = Math.atan2(enemy.y - proj.y, enemy.x - proj.x);
                enemy.knockback.x = Math.cos(kAngle) * 5;
                enemy.knockback.y = Math.sin(kAngle) * 5;

                damageNumbersRef.current.push({
                    x: enemy.x,
                    y: enemy.y - 20,
                    value: Math.floor(proj.damage),
                    life: 40,
                    color: '#ffffff'
                });

                if (proj.pierce) {
                    proj.pierce--;
                    if (proj.pierce <= 0) proj.life = 0;
                } else {
                    proj.life = 0;
                }
            }
          });
      }

      // Enemy Projectile Hits Player
      projectilesRef.current.forEach(proj => {
        if (!proj.type.startsWith('enemy')) return;
        
        const dist = Math.sqrt((proj.x - player.x) ** 2 + (proj.y - player.y) ** 2);
        if (dist < 10 + proj.radius && player.iframe <= 0) {
             player.stats.hp -= proj.damage;
             player.iframe = 30;
             spawnParticles(player.x, player.y, '#ff0000', 10);
             damageNumbersRef.current.push({
                x: player.x,
                y: player.y - 20,
                value: -Math.floor(proj.damage),
                life: 40,
                color: '#ff0000'
             });
             proj.life = 0;
        }
      });


      // Collision with Player
      if (distToPlayer < enemy.radius + 10 && player.iframe <= 0 && enemy.alpha > 0.5) {
          player.stats.hp -= enemy.damage;
          player.iframe = 30;
          spawnParticles(player.x, player.y, '#ff0000', 10);
          damageNumbersRef.current.push({
            x: player.x,
            y: player.y - 20,
            value: -Math.floor(enemy.damage),
            life: 40,
            color: '#ff0000'
          });
      }

      if (enemy.hp > 0) {
          survivors.push(enemy);
      } else {
          // Die
          const xpVal = enemy.xpValue || (enemy.rarity === 'boss' ? 200 : (enemy.rarity === 'elite' ? 50 : 10));
          xpGemsRef.current.push({
              x: enemy.x,
              y: enemy.y,
              value: xpVal,
              radius: enemy.rarity === 'boss' ? 8 : 4,
              color: enemy.rarity === 'boss' ? '#ff00ff' : '#39ff14'
          });
          if (enemy.rarity === 'boss') {
              bossSpawnedRef.current = false;
              isBossWaveRef.current = false;
              waveRef.current++;
              waveTimerRef.current = 0;
              onWaveComplete(waveRef.current);
          }
      }
    });
    enemiesRef.current = survivors;

    // XP Gems
    xpGemsRef.current.forEach(gem => {
        const dist = Math.sqrt((player.x - gem.x) ** 2 + (player.y - gem.y) ** 2);
        if (dist < 150) { // Magnet
            gem.x += (player.x - gem.x) * 0.15;
            gem.y += (player.y - gem.y) * 0.15;
        }
        if (dist < 20) {
            player.xp += gem.value;
            gem.collected = true;
            playSound('pickup');
        }
    });
    xpGemsRef.current = xpGemsRef.current.filter(g => !g.collected);

    // Particles
    particlesRef.current.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
    });
    particlesRef.current = particlesRef.current.filter(p => p.life > 0);

    // Level Up
    if (player.xp >= player.nextLevelXp) {
        player.level++;
        player.xp -= player.nextLevelXp;
        player.nextLevelXp = Math.floor(player.nextLevelXp * 1.3);
        onLevelUp(player.stats.hp); 
        playSound('levelUp');
    }

    if (player.stats.hp <= 0) {
        onGameOver(waveRef.current, player.level);
        playSound('gameover');
    }

    // --- WAVE MANAGEMENT ---
    if (!isBossWaveRef.current) {
        waveTimerRef.current++;
        // Wave duration: 60 seconds
        if (waveTimerRef.current > 3600) {
            isBossWaveRef.current = true;
        }

        // Spawn logic
        const spawnRate = Math.max(15, 60 - (waveRef.current * 3));
        if (frameCountRef.current % spawnRate === 0) {
            spawnEnemy(canvas.width, canvas.height, false);
        }
    } else {
        if (!bossSpawnedRef.current) {
            spawnEnemy(canvas.width, canvas.height, true);
        }
    }

    // --- DRAWING ---
    drawEnvironment(ctx, canvas.width, canvas.height, player.x, player.y);

    ctx.save();
    ctx.translate(canvas.width / 2 - player.x, canvas.height / 2 - player.y);

    // Draw Items
    xpGemsRef.current.forEach(gem => {
        ctx.fillStyle = gem.color;
        ctx.beginPath();
        ctx.arc(gem.x, gem.y, gem.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.stroke();
    });

    // Draw Particles
    particlesRef.current.forEach(p => {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.life / 50;
        ctx.fillRect(p.x, p.y, p.size, p.size);
    });
    ctx.globalAlpha = 1;

    // Draw Enemies
    enemiesRef.current.forEach(enemy => {
        const sprite = spriteCache.current[enemy.sprite];
        const bounce = Math.sin(frameCountRef.current * 0.2) * 2;
        
        ctx.save();
        ctx.translate(enemy.x, enemy.y + bounce);
        
        // Use enemy alpha (for teleporting)
        ctx.globalAlpha = enemy.alpha;

        // Elite/Rare/Boss Aura
        if (enemy.rarity === 'elite' || enemy.rarity === 'boss') {
            ctx.shadowColor = enemy.isRaged ? '#ff0000' : enemy.color;
            ctx.shadowBlur = enemy.isRaged ? 20 : 10;
        }

        if (player.x < enemy.x) ctx.scale(-1, 1);
        
        // Draw sprite or fallback circle
        if (sprite) {
            const w = sprite.width * enemy.scale;
            const h = sprite.height * enemy.scale;
            // Draw Color Underlay
            ctx.fillStyle = enemy.color;
            ctx.beginPath();
            ctx.arc(0, 0, w/2 * 0.8, 0, Math.PI*2);
            ctx.fill();
            
            ctx.drawImage(sprite, -w/2, -h/2, w, h);
        } else {
             ctx.fillStyle = enemy.color;
             ctx.beginPath();
             ctx.arc(0, 0, enemy.radius, 0, Math.PI*2);
             ctx.fill();
        }

        // Draw Minimalist HP Bar (Common/Elite only, Boss is separate)
        if (enemy.rarity !== 'boss') {
            ctx.scale(player.x < enemy.x ? -1 : 1, 1); // Reset flip for UI
            const hpPct = enemy.hp / enemy.maxHp;
            const barWidth = 20 * enemy.scale;
            const barHeight = 3;
            const barY = -sprite!.height * enemy.scale * 0.6 - 5;
            
            // Bg
            ctx.fillStyle = 'black';
            ctx.fillRect(-barWidth/2, barY, barWidth, barHeight);
            
            // Fg
            ctx.fillStyle = hpPct > 0.5 ? '#00ff00' : hpPct > 0.2 ? '#ffff00' : '#ff0000';
            ctx.fillRect(-barWidth/2, barY, barWidth * hpPct, barHeight);
        }

        ctx.restore();
    });
    // Reset Alpha
    ctx.globalAlpha = 1;

    // Draw Player
    const pSprite = spriteCache.current[selectedHero.spriteKey];
    if (pSprite) {
        ctx.save();
        ctx.translate(player.x, player.y);
        ctx.scale(player.direction, 1);
        ctx.drawImage(pSprite, -pSprite.width/2, -pSprite.height/2);
        ctx.restore();
    }
    
    // Draw Projectiles
    projectilesRef.current.forEach(p => {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        if (p.type.includes('slash')) {
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI*2);
            ctx.globalAlpha = 0.3;
            ctx.fill();
            ctx.globalAlpha = 1;
        } else {
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI*2);
            ctx.fill();
        }
    });

    // Damage Numbers
    ctx.font = 'bold 12px "Courier New"';
    ctx.textAlign = 'center';
    damageNumbersRef.current.forEach(dn => {
        ctx.fillStyle = dn.color;
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'black';
        ctx.strokeText(`${typeof dn.value === 'number' ? Math.abs(dn.value) : dn.value}`, dn.x, dn.y);
        ctx.fillText(`${typeof dn.value === 'number' ? Math.abs(dn.value) : dn.value}`, dn.x, dn.y);
        dn.y -= 0.5;
        dn.life--;
    });
    damageNumbersRef.current = damageNumbersRef.current.filter(dn => dn.life > 0);

    ctx.restore(); // Restore camera transform
    
    // --- BOSS HUD OVERLAY (Fixed on Screen) ---
    const boss = enemiesRef.current.find(e => e.rarity === 'boss');
    if (boss) {
        const barWidth = canvas.width * 0.6;
        const barHeight = 24;
        const x = (canvas.width - barWidth) / 2;
        const y = 60; // Below HUD

        // Name
        ctx.fillStyle = '#ff00ff';
        ctx.font = 'bold 16px "Courier New"';
        ctx.textAlign = 'center';
        ctx.fillText(`⚡ ${boss.isRaged ? "FÚRIA " : ""}${boss.id.toUpperCase().replace('_', ' ')} ⚡`, canvas.width/2, y - 10);

        // Bar BG
        ctx.fillStyle = '#220000';
        ctx.fillRect(x, y, barWidth, barHeight);
        ctx.strokeStyle = '#550000';
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, barWidth, barHeight);

        // Bar FG
        const hpPct = boss.hp / boss.maxHp;
        const gradient = ctx.createLinearGradient(x, 0, x + barWidth, 0);
        gradient.addColorStop(0, '#660066');
        gradient.addColorStop(1, '#ff0000');
        ctx.fillStyle = gradient;
        ctx.fillRect(x + 2, y + 2, (barWidth - 4) * hpPct, barHeight - 4);
    }

    frameCountRef.current++;
  };

  const animate = useCallback((time: number) => {
    if (gameState === GameState.PLAYING) {
      if (canvasRef.current) {
        updateGame(canvasRef.current);
      }
    }
    requestRef.current = requestAnimationFrame(animate);
  }, [gameState]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(animate);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [animate]);

  // Keys
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => keysRef.current[e.key.toLowerCase()] = true;
    const handleKeyUp = (e: KeyboardEvent) => keysRef.current[e.key.toLowerCase()] = false;
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={window.innerWidth}
      height={window.innerHeight}
      className="block bg-void-900 pixel-canvas"
      style={{ imageRendering: 'pixelated' }}
    />
  );
};

export default GameCanvas;