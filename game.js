'use strict';
/* BONK THE VOID — endless arena roguelike. Original code, canvas art, WebAudio sound. */

// ---------------- Constants & helpers ----------------
const W = 1280, H = 720;                   // logical resolution (16:9)
const PIXEL_W = 960, PIXEL_H = 540;        // true pixel-art backing store, nearest-neighbour upscale
const WORLD_W = 6400, WORLD_H = 4600;      // vast endless void arena
const VIEW_SCALE = 0.47;                   // v15: zoom in just a little from v14 0.423
const TIER_TIME = 120;                     // tier up every 2:00
const BOSS_EVERY = 120;                    // named boss every 2:00 (first at 1:30)
const DASH_TIME = 0.35;                    // fixed-direction dash burst; cooldown is 2s
const BUILD_STAMP = 'v22-legendary-2026-12-27';
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
const TAU = Math.PI * 2;

// ---- Platform leaderboard config (fill in after portal approval) ----
// CrazyGames leaderboards are invite-only and enabled per game. If/when
// BONK THE VOID is invited: Developer Portal -> your game -> Leaderboard tab ->
// copy the leaderboard encryption key and paste it here. Empty = local
// board only, nothing is submitted. Never invent a key.
const CG_LEADERBOARD_KEY = '';
// Y8 / Newgrounds scoreboard identifiers from their developer dashboards.
// Empty = that adapter stays off even if its SDK object is present.
const Y8_LEADERBOARD_TABLE = '';
const NG_SCOREBOARD_ID = '';
// Own GLOBAL leaderboard via Firebase Firestore REST (no SDK dependency).
// Paste your Firebase project id + web API key here (5-min setup in README).
// Configured: global board is the only in-game board.
const FIREBASE_CONFIG = { projectId: 'voidborn-game-4d3ee', apiKey: 'AIzaSyAO5W8nOaqxlfr03NfNNxY1cSSnEeBVFt0' };
const globalBoardConfigured = () => !!(FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.apiKey);
function fmtTime(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

// Seeded RNG (mulberry32) so Daily Seed runs are identical for everyone that day.
let rngState = 1;
function seedRng(seed) { rngState = seed >>> 0 || 1; }
function rand() {
  rngState |= 0; rngState = rngState + 0x6D2B79F5 | 0;
  let t = Math.imul(rngState ^ rngState >>> 15, 1 | rngState);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
const rr = (a, b) => a + rand() * (b - a);
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// ---------------- Void tiers (palette + music identity) ----------------
// root = bass root Hz, bpm = tempo, scale = semitone offsets (viby minor/penta)
const TIERS = [
  { name: 'Obsidian Reach', theme: 'First horde — chasers, speeders, dashers', roster: ['chaser','speeder','dasher'], ground: 'grass', bg: '#05070f', bg2: '#0d1530', accent: '#2dd4bf', accent2: '#d4af37', nebula: ['#0f766e', '#5b21b6', '#1d4ed8', '#b45309'], bpm: 140, root: 73.42, scale: [0, 3, 5, 7, 10, 12, 15] , music:{lead:'square',bass:'triangle',pad:'triangle',hook:0,prog:0,hat:1,leadVol:1}},
  { name: 'Dawn Halo', feature: 'aurora', theme: 'Aurora dawn — stingers, phalanx, snipers', roster: ['stinger','phalanx','warden','sniper'], tint: 'rgba(125,180,220,0.10)', ground: 'ice', bg: '#24384a', bg2: '#355166', accent: '#7dd3fc', accent2: '#d4af37', nebula: ['#0369a1', '#6d28d9', '#0f766e', '#92400e'], bpm: 144, root: 77.78, scale: [0, 3, 5, 7, 10, 12, 15] , music:{lead:'triangle',bass:'triangle',pad:'sine',hook:2,prog:1,hat:0.5,leadVol:1.4}},
  { name: 'Violet Deep', theme: 'Mirror dark — weavers, wraiths, summoners', roster: ['weaver','wraith','summoner','splitter'], ground: 'void', bg: '#0a0618', bg2: '#1e1145', accent: '#a78bfa', accent2: '#d4af37', nebula: ['#6d28d9', '#0f766e', '#312e81', '#b45309'], bpm: 148, root: 82.41, scale: [0, 2, 5, 7, 9, 12, 14] , music:{lead:'sawtooth',bass:'sine',pad:'triangle',hook:1,prog:2,hat:0.8,leadVol:0.55}},
  { name: 'Crimson Eclipse', theme: 'Fast red horde — bulwarks, beetles, dashers', roster: ['bulwark','dasher','beetle','splitter'], ground: 'lava', bg: '#140408', bg2: '#330a16', accent: '#fb7185', accent2: '#e7c873', nebula: ['#9f1239', '#5b21b6', '#7f1d1d', '#0f766e'], bpm: 152, root: 69.30, scale: [0, 2, 5, 7, 9, 12, 14] , music:{lead:'sawtooth',bass:'square',pad:'sawtooth',hook:1,prog:2,hat:1.4,leadVol:0.5}},
  { name: 'Teal Shallows', theme: 'Bright shallows — hexers, worms, healers', roster: ['hexer','shooter','worm','healer','voidmantis'], light: true, tint: 'rgba(45,212,191,0.30)', ground: 'stone', bg: '#155e63', bg2: '#2a9d8f', accent: '#2dd4bf', accent2: '#e7c873', nebula: ['#0d9488', '#155e75', '#6d28d9', '#92400e'], bpm: 156, root: 65.41, scale: [0, 3, 5, 7, 10, 12, 15] , music:{lead:'sine',bass:'sine',pad:'sine',hook:2,prog:1,hat:0.6,leadVol:1.5}},
  { name: 'Gilded Ruin', feature: 'ruin', theme: 'Golden ruins — raiders, tanks, burrowers', roster: ['raider','tank','phalanx','burrower'], tint: 'rgba(200,160,80,0.08)', ground: 'stone', bg: '#33291a', bg2: '#4a3a22', accent: '#e7c873', accent2: '#2dd4bf', nebula: ['#b45309', '#713f12', '#5b21b6', '#115e59'], bpm: 160, root: 92.50, scale: [0, 2, 4, 7, 9, 12, 14] , music:{lead:'triangle',bass:'square',pad:'triangle',hook:3,prog:1,hat:0.9,leadVol:1.2}},
  { name: 'Abyssal Choir', theme: 'Mirages guarded by healers and summoners', roster: ['mirage','summoner','healer','shooter','prismgolem'], ground: 'void', bg: '#040d12', bg2: '#0a2436', accent: '#22d3ee', accent2: '#a78bfa', nebula: ['#155e75', '#4c1d95', '#0d9488', '#7f1d1d'], bpm: 164, root: 61.74, scale: [0, 3, 5, 7, 10, 12, 15] , music:{lead:'sine',bass:'sine',pad:'triangle',hook:0,prog:2,hat:0.4,leadVol:1.6}},
  { name: 'Ember Crown', theme: 'Pikemen, bomb beetles and tanks on lava', roster: ['pikeman','beetle','tank','dasher','chronowisp'], ground: 'lava', bg: '#120806', bg2: '#2b1408', accent: '#e7c873', accent2: '#2dd4bf', nebula: ['#b45309', '#7f1d1d', '#5b21b6', '#0f766e'], bpm: 168, root: 87.31, scale: [0, 2, 4, 7, 9, 12, 14] , music:{lead:'square',bass:'sawtooth',pad:'sawtooth',hook:3,prog:0,hat:1.2,leadVol:0.9}},
  { name: 'Event Horizon', theme: 'Reavers blink and snipe — wraiths, snipers', roster: ['reaver','wraith','sniper','summoner','gravemaw'], ground: 'void', bg: '#030308', bg2: '#0d0d2b', accent: '#c084fc', accent2: '#fb7185', nebula: ['#4c1d95', '#9f1239', '#164e63', '#92400e'], bpm: 172, root: 58.27, scale: [0, 3, 5, 7, 10, 12, 15] , music:{lead:'square',bass:'sine',pad:'sawtooth',hook:1,prog:2,hat:1.1,leadVol:0.8}},
  { name: 'Eternal Void', theme: 'Dreadnoughts and every apex special', roster: ['dreadnought','reaver','raider','hexer','mirage','pikeman','starserpent','gravemaw'], ground: 'grass', bg: '#02030a', bg2: '#101736', accent: '#e7c873', accent2: '#a78bfa', nebula: ['#0f766e', '#6d28d9', '#b45309', '#1e3a8a'], bpm: 176, root: 98.00, scale: [0, 3, 5, 7, 10, 12, 15] , music:{lead:'sawtooth',bass:'sawtooth',pad:'triangle',hook:3,prog:0,hat:1.5,leadVol:0.55}},
];
const tierOf = t => Math.floor(t / TIER_TIME) + 1;
const sectorOf = t => tierOf(t);
const tierDef = t => {
  const tier = sectorOf(t), lap = Math.floor((tier - 1) / TIERS.length);
  const base = TIERS[(tier - 1) % TIERS.length];
  if (!lap) return base;
  const roman = ['II', 'III', 'IV', 'V', 'VI'][Math.min(lap - 1, 4)];
  return Object.assign({}, base, { name: base.name + ' ' + roman, bpm: Math.min(184, base.bpm + lap * 4) });
};
const hasMutator = id => !!(run && ((run.mutator && run.mutator.id === id) || (run.mutator2 && run.mutator2.id === id)));

// Boss roster
const BOSSES = [
  { name: 'Agent Raka', icon: '◆', color: '#8b5cf6', kind: 'beam', title: 'THE BEAM WARDEN', hpMul: 1.15, dmgMul: 1.1, speedMul: 0.95, r: 60 },
  { name: 'Agent Saka', icon: '♛', color: '#d4af37', kind: 'charger', title: 'THE CHARGING KING', hpMul: 1.3, dmgMul: 1.25, speedMul: 1.18, r: 64 },
  { name: 'Agent Taka', icon: '☾', color: '#6366f1', kind: 'spiral', title: 'QUEEN OF SPIRALS', hpMul: 1.2, dmgMul: 1.15, speedMul: 1.02, r: 62 },
  { name: 'Master Zaka', icon: '⬢', color: '#475569', kind: 'slam', title: 'THE SLAM TITAN', hpMul: 1.75, dmgMul: 1.45, speedMul: 0.68, r: 78 },
  { name: 'SERAPH OF RUIN', icon: '✦', color: '#e7c873', kind: 'mirror', title: 'THE MIRROR SERAPH', hpMul: 1.25, dmgMul: 1.2, speedMul: 1.08, r: 60 },
  { name: 'KAIZAROTH', icon: '♆', color: '#be123c', kind: 'summoner', title: 'THE PORTAL TYRANT', hpMul: 1.35, dmgMul: 1.2, speedMul: 0.9, r: 66 },
  { name: 'MOTHER OF THORNS', icon: '❧', color: '#059669', kind: 'gravity', title: 'THE THORN MOTHER', hpMul: 1.45, dmgMul: 1.3, speedMul: 0.82, r: 70 },
  { name: 'THE LAST ECLIPSE', icon: '◐', color: '#7c3aed', kind: 'eclipse', title: 'THE DARKENING', hpMul: 1.9, dmgMul: 1.55, speedMul: 1.05, r: 72 },
  { name: 'VORATH THE UNSEEN', icon: '◈', color: '#22d3ee', kind: 'blink', title: 'THE BLINKING KNIFE', hpMul: 1.35, dmgMul: 1.35, speedMul: 1.25, r: 58 },
  { name: 'SABLE SERPENT', icon: '∿', color: '#84cc16', kind: 'zigzag', title: 'THE ZIGZAG VENOM', hpMul: 1.45, dmgMul: 1.3, speedMul: 1.35, r: 62 },
  { name: 'ORBITAL WIDOW', icon: '◎', color: '#f472b6', kind: 'orbit', title: 'THE ORBITING WIDOW', hpMul: 1.55, dmgMul: 1.4, speedMul: 1.15, r: 66 },
  { name: 'PHASELESS SAINT', icon: '✧', color: '#e0e7ff', kind: 'phase', title: 'THE PHASELESS SAINT', hpMul: 1.7, dmgMul: 1.5, speedMul: 1.1, r: 68 },
  { name: 'VELMIRA, FROST EMPRESS', icon: '❄', color: '#a5f3fc', kind: 'frost', title: 'SHE WHO FREEZES TIME', hpMul: 1.8, dmgMul: 1.55, speedMul: 1.0, r: 70 },
  { name: 'GORATH, THE VOID MAW', icon: '◉', color: '#f43f5e', kind: 'voidmaw', title: 'THE HUNGER BETWEEN STARS', hpMul: 2.1, dmgMul: 1.65, speedMul: 0.86, r: 82 },
  { name: 'TEMPEST KING', icon: 'ϟ', color: '#fde047', kind: 'stormking', title: 'CROWN OF THE ETERNAL STORM', hpMul: 1.85, dmgMul: 1.6, speedMul: 1.22, r: 68 },
  { name: 'CHRONARCH', icon: '◷', color: '#c084fc', kind: 'chrono', title: 'HE WHO OWNS EVERY SECOND', hpMul: 2.0, dmgMul: 1.7, speedMul: 1.12, r: 72 },
];
const ELITE_NAMES = ['CRIMSON WARDEN', 'VOID LANCER', 'VOID REAPER', 'IRON HUSK',
  'NULL PRIEST', 'VOID SPECTRE', 'DEEP STALKER', 'LAST SENTINEL'];
const MUTATORS = [
  { id:'swarm', name:'ELITE SWARM', desc:'Elites hunt in packs' },
  { id:'rain', name:'BULLET RAIN', desc:'Hostile fire falls across the void' },
  { id:'fog', name:'VOID MIST', desc:'Visibility reduced' },
  { id:'surge', name:'SPEED SURGE', desc:'Hostiles move faster' },
  { id:'goblin', name:'LOOT GOBLIN', desc:'Kill it before it escapes' },
  { id:'shrine', name:'CURSED SHRINE', desc:'Power, at a price' },
  { id:'gravity', name:'GRAVITY SHIFT', desc:'The void pulls you off course' },
  { id:'rush', name:'BOSS RUSH', desc:'Bosses arrive sooner' },
];
const SHRINE_KINDS = [
  { id:'blood', name:'BLOOD SHRINE', color:'#ff6b81', desc:'+30% damage — lose 25% HP' },
  { id:'greed', name:'GREED SHRINE', color:'#ffd166', desc:'2x coins 60s — an elite hunts you' },
  { id:'haste', name:'HASTE SHRINE', color:'#7dd3fc', desc:'+15% speed & fire — horde faster 40s' },
];
const CHARACTERS = [
  { id:'vessel', name:'BONKER', desc:'Balanced hero. Standard bolts.', unlock:null, cost:0,
    hull:'#2dd4bf', accent:'#d4af37', trail:'#2dd4bf', power:'VOID NOVA', powerDesc:'Shockwave blasts and hurls back the horde', cd:22,
    bars:{SPD:3,ARM:3,DMG:3,MAG:3} },
  { id:'lancer', name:'LANCER', desc:'Fast, piercing bolts. Fragile.', unlock:'Survive 5:00 or 5,000 coins', cost:5000,
    hull:'#38bdf8', accent:'#e7c873', trail:'#38bdf8', power:'PHANTOM CLOAK', powerDesc:'Invulnerable and +60% speed for 3s', cd:20,
    bars:{SPD:5,ARM:1,DMG:3,MAG:2} },
  { id:'aegis', name:'AEGIS', desc:'Armored. Starts with orbit blade.', unlock:'Defeat a boss or 8,000 coins', cost:8000,
    hull:'#d4af37', accent:'#2dd4bf', trail:'#e7c873', power:'GRAVITY SINGULARITY', powerDesc:'Pulls the horde in and crushes it', cd:28,
    bars:{SPD:2,ARM:5,DMG:3,MAG:3} },
  { id:'helios', name:'HELIOS', desc:'Armored sun knight. Radiant aura, huge knockback.', unlock:'Defeat 3 bosses or 12,000 coins', cost:12000,
    hull:'#f59e0b', accent:'#fff7d6', trail:'#fb923c', power:'SOLAR FLARE', powerDesc:'Radial sun spears + rotating cross of solar beams', cd:26,
    bars:{SPD:2,ARM:3,DMG:5,MAG:2} },
  { id:'wraith', name:'WRAITH', desc:'Blistering speed, huge magnet. Glass cannon.', unlock:'Survive 8:00 or 18,000 coins', cost:18000,
    hull:'#a78bfa', accent:'#2dd4bf', trail:'#8b5cf6', power:'TIME DILATION', powerDesc:'Enemies crawl at 25% speed for 4s', cd:24,
    bars:{SPD:5,ARM:1,DMG:2,MAG:5} },
  { id:'hornet', name:'BUZZKILL', desc:'Orbit blade + chain lightning. Swarm tech.', unlock:'1,000 kills in a run or 25,000 coins', cost:25000,
    hull:'#84cc16', accent:'#d4af37', trail:'#a3e635', power:'SWARM DRONES', powerDesc:'Four combat drones fight beside you for 15s', cd:30,
    bars:{SPD:3,ARM:2,DMG:4,MAG:4} },
  { id:'pyre', name:'PYRE', desc:'Burning bolts and nova core. Relentless.', unlock:'Defeat 8 bosses or 35,000 coins', cost:35000,
    hull:'#ef4444', accent:'#fbbf24', trail:'#f97316', power:'METEOR STORM', powerDesc:'Meteors hammer the horde for 6s', cd:28,
    bars:{SPD:3,ARM:2,DMG:5,MAG:2} },
  { id:'glacia', name:'GLACIA', desc:'Frost armor, slowing presence, huge HP.', unlock:'Survive 12:00 or 45,000 coins', cost:45000,
    hull:'#7dd3fc', accent:'#e0f2fe', trail:'#38bdf8', power:'ABSOLUTE ZERO', powerDesc:'Freezes and shatters nearby enemies', cd:30,
    bars:{SPD:2,ARM:5,DMG:3,MAG:3} },
  { id:'tempest', name:'TEMPEST', desc:'Chain lightning incarnate. Fast fire.', unlock:'2,000 kills in a run or 60,000 coins', cost:60000,
    hull:'#facc15', accent:'#38bdf8', trail:'#fde047', power:'STORMCALLER', powerDesc:'Lightning chains across the horde for 6s', cd:26,
    bars:{SPD:4,ARM:2,DMG:4,MAG:3} },
  { id:'umbra', name:'UMBRA', desc:'Shadow assassin. Crits and phantom speed.', unlock:'Reach Sector 8 or 75,000 coins', cost:75000,
    hull:'#4c1d95', accent:'#c084fc', trail:'#7c3aed', power:'SHADOW LEGION', powerDesc:'Cloak, clone and critical fury for 8s', cd:30,
    bars:{SPD:5,ARM:1,DMG:5,MAG:2} },
  { id:'oracle', name:'ORACLE', desc:'Sees every gem. XP and coin sage.', unlock:'Survive 15:00 or 90,000 coins', cost:90000,
    hull:'#f9a8d4', accent:'#fff7d6', trail:'#f472b6', power:'RADIANT PROPHECY', powerDesc:'Heal, invincibility and total vacuum', cd:34,
    bars:{SPD:3,ARM:3,DMG:2,MAG:5} },
  { id:'eclipse', name:'ECLIPSE', desc:'The final hero. Gravity, nova, ruin.', unlock:'Defeat 15 bosses or 100,000 coins', cost:100000,
    hull:'#111827', accent:'#ffd166', trail:'#a78bfa', power:'EVENT COLLAPSE', powerDesc:'Black hole plus void nova detonation', cd:36,
    bars:{SPD:4,ARM:4,DMG:5,MAG:4} },
  { id:'aurelion', name:'AURELION', desc:'LEGENDARY — seraph of the first dawn. Six wings of living light.', unlock:'Reach Level 200 in one run', unlockLevel:200, cost:Infinity, legendary:true,
    hull:'#fff7d6', accent:'#ffd166', trail:'#fde68a', power:'DAWN OF CREATION', powerDesc:'Screen-wide dawn: massive damage, full heal, 5s invulnerable', cd:40,
    bars:{SPD:4,ARM:5,DMG:5,MAG:5} },
  { id:'nyxar', name:'NYXAR', desc:'LEGENDARY — void god in hero form. The horde orbits him.', unlock:'Reach Level 300 in one run', unlockLevel:300, cost:Infinity, legendary:true,
    hull:'#1e1b4b', accent:'#e879f9', trail:'#7c3aed', power:'VOID SINGULARITY', powerDesc:'Colossal black hole devours and crushes everything for 8s', cd:42,
    bars:{SPD:5,ARM:4,DMG:5,MAG:5} },
  { id:'chronarch', name:'CHRONARCH', desc:'LEGENDARY — keeper of every second. Enemies age, he does not.', unlock:'Reach Level 400 in one run', unlockLevel:400, cost:Infinity, legendary:true,
    hull:'#164e63', accent:'#a5f3fc', trail:'#22d3ee', power:'END OF TIME', powerDesc:'Freeze the horde 6s while you move and fire at triple rate', cd:44,
    bars:{SPD:5,ARM:5,DMG:4,MAG:5} },
];

const HERO_LORE = {
  vessel:{tag:'The knight who bonks the void.',passive:'Resonance Heart — +30% Resonance from kills.'},
  lancer:{tag:'First through the breach, lance first.',passive:'Windstep — dash recharges 40% faster, bolts pierce.'},
  aegis:{tag:'The wall the horde breaks against.',passive:'Aegis Ward — gain a 2s shield every 20s.'},
  helios:{tag:'Armored knight of the shattered dawn.',passive:'Radiant Aura — permanent burning aura damages and hurls back nearby enemies; very strong knockback.'},
  wraith:{tag:'She walks where time forgets.',passive:'Soul Harvest — +20% XP, huge magnet.'},
  hornet:{tag:'A rogue, a swarm, zero chill.',passive:'Scavenger — +20% coins from kills.'},
  pyre:{tag:'The pyromancer who never cools.',passive:'Ember Burst — kills sometimes explode.'},
  glacia:{tag:'Ice queen of the silent deep.',passive:'Frost Aura — nearby enemies slow down.'},
  tempest:{tag:'Storm caller, lightning incarnate.',passive:'Storm Engine — chain lightning, fast fire.'},
  umbra:{tag:'The shadow that crits in the dark.',passive:'Assassin — +28% critical chance.'},
  oracle:{tag:'She has already seen your victory.',passive:'Prophecy — +45% XP, +30% coins.'},
  eclipse:{tag:'Eclipse lord of the final dark.',passive:'Event Horizon — +40% damage below half HP.'},
  aurelion:{tag:'Six wings. One dawn. No mercy.',passive:'Living Dawn — permanent radiant aura, +50% Resonance, revive once per run at 50% HP.'},
  nyxar:{tag:'The void looked back — and knelt.',passive:'Gravity Throne — enemies near you are dragged and slowed; +60% knockback.'},
  chronarch:{tag:'He has already won this fight tomorrow.',passive:'Stolen Seconds — dash cooldown halved, +35% fire rate, enemies near you crawl.'},
};
const heroOf = id => CHARACTERS.find(c => c.id === id) || CHARACTERS[0];
const EVOLUTIONS = [
  { id:'storm', name:'STORM ARRAY', need:['multi','crit'], desc:'+2 projectiles, +2 pierce, crits chain' },
  { id:'saw', name:'AEGIS SAW', need:['orbit','armor'], desc:'Orbit blades doubled in size and damage' },
  { id:'tempest', name:'TEMPEST ENGINE', need:['bolt','rate'], desc:'Lightning strikes twice as often' },
  { id:'core', name:'SUPERNOVA CORE', need:['nova','dmg'], desc:'Nova radius and damage greatly increased' },
  { id:'horizon', name:'EVENT HORIZON', need:['magnet','xp'], desc:'XP gains doubled (magnet radius unchanged)' },
];
// 111 achievements — deliberately much harder (v22). Existing ids/rewards preserved; progress reads the
// lifetime stats already in meta, so past progress counts immediately.
const achDef=(id,cat,name,desc,reward,value,target,fmt)=>({id,cat,name,desc,reward,value,target,fmt:fmt||'num',
  test:m=>(value(m)||0)>=target});
const achTiers=(cat,prefix,names,descFn,reward0,value,targets,fmt)=>targets.map((t,i)=>
  achDef(prefix+t,cat,names[i],descFn(t),Math.round(reward0*Math.pow(2.1,i)),value,t,fmt));
const ACHIEVEMENTS = [
  // Survival (12)
  achDef('first','Survival','First Signal','Finish a run',100,m=>m.runs||m.totalRuns||0,1),
  ...achTiers('Survival','surv_t',['First Minute','Two-Minute Hero','Three-Minute Mark','Seven-Minute Stand','Twelve-Minute Wall','Twenty-Minute Ghost','Twenty-Five-Minute Myth','Half-Hour Legend'],
    t=>'Survive '+fmtTime(t)+' in one run',150,m=>m.bestTime||0,[120,240,360,600,900,1500,2100,2700],'time'),
  achDef('surv5','Survival','Ten-Minute Trial','Survive 10:00 in one run',500,m=>m.bestTime||0,600,'time'),
  achDef('surv10','Survival','Quarter-Hour Trial','Survive 15:00 in one run',1500,m=>m.bestTime||0,900,'time'),
  achDef('surv15','Survival','Twenty-Minute Trial','Survive 20:00 in one run',4000,m=>m.bestTime||0,1200,'time'),
  // Kills (15)
  ...achTiers('Kills','kills_run_',['Warm-Up','First Hundred','Five-Hundred Club','Five-Thousand Fury','Ten-Thousand Storm','Twenty-Thousand Reaper','Thirty-Thousand Cataclysm'],
    t=>t.toLocaleString()+' kills in one run',100,m=>m.bestKills||0,[250,500,1000,7500,15000,30000,45000]),
  achDef('kills1k','Kills','Void Reaper','2,500 kills in one run',1200,m=>m.bestKills||0,2500),
  achDef('kills2k','Kills','Horde Breaker','5,000 kills in one run',3500,m=>m.bestKills||0,5000),
  ...achTiers('Kills','kills_total_',['Lifetime Thousand','Lifetime Ten Thousand','Lifetime Fifty Thousand','Lifetime Hundred Thousand','Quarter-Million Reaper','Half-Million Legend'],
    t=>t.toLocaleString()+' kills total',300,m=>m.totalKills||0,[5000,25000,100000,250000,500000,1000000]),
  // Bosses (15)
  achDef('boss1','Bosses','Boss Down','Defeat a boss',600,m=>Math.max(m.bossesTotal||0,m.totalBosses||0),1),
  ...achTiers('Bosses','boss_total_',['Triple Crown','Boss Decade','Twenty-Five Thrones','Fifty Fallen Giants','Century of Bosses','Two-Hundred-Fifty Bosses'],
    t=>'Defeat '+t+' bosses total',700,m=>Math.max(m.bossesTotal||0,m.totalBosses||0),[5,15,40,75,150,400]),
  achDef('boss5','Bosses','Boss Hunter','Defeat 10 bosses total',2000,m=>Math.max(m.bossesTotal||0,m.totalBosses||0),10),
  achDef('boss15','Bosses','Throne Breaker','Defeat 25 bosses total',8000,m=>Math.max(m.bossesTotal||0,m.totalBosses||0),25),
  ...achTiers('Bosses','boss_run_',['Double Boss','Triple Boss','Five-Boss Run','Eight-Boss Run','Twelve-Boss Run'],
    t=>'Defeat '+t+' bosses in one run',900,m=>m.bestBossesRun||0,[3,5,8,12,16]),
  achDef('boss_flawless','Bosses','Untouchable','Defeat 5 bosses without taking damage (lifetime)',10000,m=>m.noDamageBossCount||0,5),
  // Sectors (10)
  ...achTiers('Sectors','sector_',['Sector Two','Sector Four','Sector Six','Sector Ten','Sector Fifteen','Sector Twenty','Sector Thirty','Sector Forty','Sector Fifty'],
    t=>'Reach Sector '+t,250,m=>m.bestTier||0,[4,6,8,12,20,30,45,60,75]),
  achDef('sector8','Sectors','Deep Void','Reach Sector 10',3000,m=>m.bestTier||0,10),
  // Mastery (13)
  ...achTiers('Mastery','level_',['Level Five','Level Ten','Level Twenty-Five','Level Fifty','Level Seventy-Five','Level Hundred','Level One-Fifty'],
    t=>'Reach level '+t+' in one run',200,m=>m.bestLevel||0,[10,25,50,100,150,200,300]),
  ...achTiers('Mastery','score_',['Ten-Thousand Score','Hundred-Thousand Score','Half-Million Score','Million Score','Two-Million Score'],
    t=>'Score '+t.toLocaleString()+' in one run',300,m=>m.bestScore||0,[50000,250000,1000000,2500000,5000000]),
  achDef('evo1','Mastery','Evolution','Evolve a weapon',800,m=>m.evolutionsTotal||0,1),
  // Collection (15)
  ...achTiers('Collection','heroes_',['Second Hero','Four Heroes','Six Heroes','Eight Heroes','Ten Heroes','Full Roster'],
    t=>'Unlock '+t+' heroes',500,m=>Object.keys(m.unlocked||{}).filter(k=>m.unlocked[k]).length,[3,5,7,9,11,15]),
  ...achTiers('Collection','powers_',['First Power Unlock','Five Power Unlocks','Ten Power Unlocks','Fifteen Power Unlocks','Complete Power Pool'],
    t=>'Unlock '+t+' shop power-ups',600,m=>Object.keys(m.powerUnlocks||{}).filter(k=>m.powerUnlocks[k]).length,[2,6,12,17,19]),
  ...achTiers('Collection','costumes_',['First Costume','Ten Costumes','Thirty Costumes','Sixty Costumes'],
    t=>'Own '+t+' costumes',700,m=>Object.keys(m.costumesOwned||{}).filter(k=>m.costumesOwned[k]).length,[5,20,50,100]),
  // Wealth (10)
  ...achTiers('Wealth','coins_',['Coin Purse','Coin Vault','Coin Mountain','Coin Empire'],
    t=>'Hold '+t.toLocaleString()+' coins',250,m=>m.coins||0,[5000,100000,250000,500000]),
  achDef('rich','Wealth','War Chest','Hold 50,000 coins',1000,m=>m.coins||0,50000),
  ...achTiers('Wealth','shop_',['First Upgrade','Five Shop Ranks','Ten Shop Ranks','Eighteen Shop Ranks','Maxed Workshop'],
    t=>'Buy '+t+' permanent shop ranks',400,m=>Object.values(m.shop||{}).reduce((a,b)=>a+(b||0),0),[2,8,15,24,28]),
  // Legends (10)
  ...achTiers('Legends','over_',['Overdrive Minute','Overdrive Five','Overdrive Ten','Overdrive Quarter Hour'],
    t=>'Survive '+fmtTime(t)+' on Overdrive',600,m=>m.bestOverdrive||0,[120,600,1200,1800],'time'),
  achDef('over','Legends','Overdrive','Survive 5:00 on Overdrive',1000,m=>m.bestOverdrive||0,300,'time'),
  ...achTiers('Legends','streak_',['Three-Day Streak','Seven-Day Streak','Fourteen-Day Streak'],
    t=>'Log in '+t+' days in a row',500,m=>m.streakDays||0,[3,7,14]),
  ...achTiers('Legends','evo_total_',['Ten Evolutions','Fifty Evolutions'],
    t=>'Evolve weapons '+t+' times total',1500,m=>m.evolutionsTotal||0,[10,50]),
  // Extreme (11) — v22
  achDef('surv_hour','Survival','One-Hour Void','Survive 60:00 in one run',100000,m=>m.bestTime||0,3600,'time'),
  achDef('kills_75k','Kills','Seventy-Five Thousand','75,000 kills in one run',100000,m=>m.bestKills||0,75000),
  achDef('kills_2m_total','Kills','Two-Million Reaper','2,000,000 kills total',150000,m=>m.totalKills||0,2000000),
  achDef('boss_750','Bosses','Seven-Hundred-Fifty Thrones','Defeat 750 bosses total',150000,m=>Math.max(m.bossesTotal||0,m.totalBosses||0),750),
  achDef('boss_run_20','Bosses','Twenty-Boss Run','Defeat 20 bosses in one run',100000,m=>m.bestBossesRun||0,20),
  achDef('boss_flawless_25','Bosses','Perfect Throne','Defeat 25 bosses without taking damage (lifetime)',200000,m=>m.noDamageBossCount||0,25),
  achDef('sector_100','Sectors','Sector One Hundred','Reach Sector 100',200000,m=>m.bestTier||0,100),
  achDef('level_400','Mastery','Level Four Hundred','Reach level 400 in one run',200000,m=>m.bestLevel||0,400),
  achDef('score_10m','Mastery','Ten-Million Score','Score 10,000,000 in one run',200000,m=>m.bestScore||0,10000000),
  achDef('costumes_150','Collection','Costume Vault','Own 150 costumes',150000,m=>Object.keys(m.costumesOwned||{}).filter(k=>m.costumesOwned[k]).length,150),
  achDef('coins_1m','Wealth','Million-Coin Empire','Hold 1,000,000 coins',150000,m=>m.coins||0,1000000),
];
const ACH_CATEGORIES = [...new Set(ACHIEVEMENTS.map(a=>a.cat))];

// ---------------- Persistent meta (coins, shop, records) ----------------
const SAVE_KEY = 'voidborn_meta_v1';
let meta = { coins: 0, shop: {}, bestTime: 0, bestKills: 0, wins: 0, runs: 0,
             muted: false, volume: 0.85, playerName: 'YOU', leaderboard: [], character:'vessel', unlocked:{vessel:true}, achievements:{}, achRewarded:{}, bossesTotal:0, evolutionsTotal:0, bestOverdrive:0, overdrive:false, playerId:'', playerCode:'', totalKills:0, bestTier:0, powerUnlocks:{}, costumesOwned:{}, costumeEquipped:{}, bestBossesRun:0, bestLevel:0, noDamageBoss:false, quests:null, lastLogin:'', streakDays:0, streakBonus:0 };
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) meta = Object.assign(meta, JSON.parse(raw));
  if (!Array.isArray(meta.leaderboard)) meta.leaderboard = [];
  if (typeof meta.volume !== 'number') meta.volume = 0.85;
  meta.unlocked = meta.unlocked || {vessel:true}; meta.achievements = meta.achievements || {};
  if (typeof meta.totalKills !== 'number') meta.totalKills = 0;
  meta.achRewarded = meta.achRewarded || {}; meta.powerUnlocks = meta.powerUnlocks || {};
  meta.costumesOwned = meta.costumesOwned || {}; meta.costumeEquipped = meta.costumeEquipped || {};
  delete meta.costumeEquipped.face; delete meta.costumeEquipped.weapon;
  for (const k of Object.keys(meta.costumesOwned)) if (k.startsWith('face_') || k.startsWith('weapon_')) delete meta.costumesOwned[k];
  if (typeof meta.bestTier !== 'number') meta.bestTier = 0;
} catch (e) { /* storage unavailable — play session-only */ }
function saveMeta() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(meta)); } catch (e) {} }
// Persistent guest identity: UUID + short player code, set once, editable name.
function ensureIdentity() {
  if (!meta.playerId) {
    meta.playerId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
          const r = Math.random() * 16 | 0;
          return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16); });
  }
  if (!meta.playerCode) {
    const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let code = '';
    const seed = hashStr(meta.playerId);
    let x = seed;
    for (let i = 0; i < 8; i++) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; code += abc[x % abc.length]; }
    meta.playerCode = code;
  }
  saveMeta();
  return meta;
}
let cgUser = null; // CrazyGames account identity when available
let pokiUser = null; // Poki account identity when available
// Leaderboard identity comes from the platform account when signed in.
// Poki's browser SDK exposes username/avatar only; its persistent user_id
// requires backend JWT verification (team API key), so the no-server build
// keys the Firestore doc by the unique Poki username. CrazyGames exposes a
// stable userId in-browser, so its doc is keyed by that. Guests everywhere
// get a persistent anonymous device ID and display as Guest#XXXX — no name
// entry anywhere.
function displayName(raw, fallback) {
  let name = String(raw || fallback || 'PLAYER').trim().slice(0, 16) || 'PLAYER';
  const squashed = name.toLowerCase().replace(/[^a-z]/g, '');
  // PROFANITY is declared with the leaderboard code below (const, TDZ-safe
  // here because identity() only runs after boot).
  try { for (const bad of PROFANITY) if (squashed.includes(bad)) return 'PLAYER'; } catch (e) {}
  return name.replace(/[<>&"']/g, '') || 'PLAYER';
}
function guestIdentity() {
  ensureIdentity();
  const code = String(meta.playerCode || 'XXXX').slice(0, 4).toUpperCase();
  const key = 'g_' + String(meta.playerId).replace(/[^A-Za-z0-9]/g, '').slice(0, 56);
  return { playerId: key, playerCode: code, key, name: 'Guest#' + code, source: 'guest' };
}
function identity() {
  const host = (typeof location !== 'undefined' && location.hostname) || '';
  const onPoki = /poki/i.test(host) || (window.PokiSDK && !window.CrazyGames);
  if (onPoki && pokiUser && pokiUser.username) {
    const uname = displayName(pokiUser.username);
    const slug = uname.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'PLAYER';
    const key = 'p_' + slug + '_' + hashStr(uname.toLowerCase()).toString(36);
    return { playerId: key, playerCode: '', key, name: uname, source: 'poki',
             avatarUrl: pokiUser.avatarUrl || '' };
  }
  if (cgUser && (cgUser.username || cgUser.userId)) {
    const key = 'cg_' + String(cgUser.userId || displayName(cgUser.username))
      .replace(/[^A-Za-z0-9_-]/g, '').slice(0, 56);
    return { playerId: key, playerCode: '', key,
             name: displayName(cgUser.username, 'PLAYER'),
             source: 'crazygames', avatarUrl: cgUser.profilePictureUrl || '' };
  }
  if (!onPoki && pokiUser && pokiUser.username) {
    const uname = displayName(pokiUser.username);
    const slug = uname.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'PLAYER';
    const key = 'p_' + slug + '_' + hashStr(uname.toLowerCase()).toString(36);
    return { playerId: key, playerCode: '', key, name: uname, source: 'poki',
             avatarUrl: pokiUser.avatarUrl || '' };
  }
  return guestIdentity();
}
function nameKey(name) {
  const n = cleanName(name).replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'YOU';
  return 'n_' + n.slice(0, 40);
}
// Entry key: stored key wins; legacy queued entries (UUID playerId) submit
// under the name they were recorded with, leaving old docs untouched.
function entryKey(entry) {
  const pid = String((entry && (entry.key || entry.playerId)) || '');
  if (/^(n_|cg_|p_|g_)/.test(pid)) return pid.slice(0, 64);
  if (entry && entry.name) return nameKey(entry.name);
  return identity().key;
}
function refreshIdentityUI() {
  try { renderProfile(); } catch (e) {}
  try { renderMenuLeaderboard(); } catch (e) {}
  const el = $('end-identity');
  if (el) el.textContent = 'Leaderboard: ' + identity().name;
}
const SHOP = [
  { id: 'vit',   icon: '❤️', name: 'Void Heart',   desc: '+15 max HP every run',        max: 5, base: 250 },
  { id: 'pow',   icon: '💥', name: 'Dark Power',   desc: '+8% damage every run',        max: 5, base: 300 },
  { id: 'swift', icon: '👟', name: 'Phase Boots',  desc: '+4% move speed every run',    max: 5, base: 200 },
  { id: 'greed', icon: '🪙', name: 'Greed Sigil',  desc: '+15% coins every run',        max: 5, base: 350 },
  { id: 'mag',   icon: '🧲', name: 'Void Magnet',  desc: '+8 XP pickup radius (capped)',        max: 4, base: 200 },
  { id: 'arm',   icon: '🛡️', name: 'Aegis Plating',desc: '+1 armor (less damage taken)',max: 4, base: 400 },
];
const shopLvl = id => meta.shop[id] || 0;
const shopCost = def => Math.round(def.base * Math.pow(1.75, shopLvl(def.id)));

// ---------------- Costume shop: 168 shiny cosmetics, reward-seeking prices ----------------
// 8 slots x 21 items: per slot 5 rare, 4 epic, 3 mythical, 1 legendary. Cosmetic only.
const COSTUME_SLOTS = [
  { id:'hat', name:'HAT' }, { id:'cape', name:'CAPE' },
  { id:'armor', name:'ARMOR' }, { id:'gloves', name:'GLOVES' }, { id:'boots', name:'BOOTS' },
  { id:'aura', name:'AURA' }, { id:'trail', name:'TRAIL' }, { id:'pet', name:'PET' },
];
const COSTUME_NAMES = {
  hat:['Scout Cap','Void Hood','Iron Helm','Horned Circlet','Wizard Cone','Sun Halo','Antler Crown','Storm Mohawk','Dragon Helm','Eclipse Crown','Galaxy Diadem','Mushroom Cap','Samurai Kabuto','Void Halo Crown','Crown of the First Hero'],
  cape:['Travel Cloak','Ember Cape','Frost Mantle','Storm Shroud','Shadow Wings','Phoenix Cape','Void Reaper Cloak','Aurora Mantle','Dragonwing Cape','Eclipse Shroud','Nebula Wings','Banner Cape','Leaf Mantle','Crystal Wings','Cape of a Thousand Stars'],
  armor:['Leather Guard','Iron Plate','Ember Armor','Frost Plate','Storm Mail','Shadow Armor','Dragon Scale','Aurora Plate','Voidforged Armor','Seraph Armor','Nebula Plate','Bark Armor','Samurai Do','Mech Exoplate','Armor of the Eternal Hero'],
  gloves:['Cloth Wraps','Iron Gauntlets','Ember Fists','Frost Grips','Storm Hands','Shadow Claws','Dragon Claws','Aurora Gauntlets','Voidforged Fists','Seraph Hands','Nebula Claws','Boxer Gloves','Crystal Mitts','Mech Arms','Hands of Creation'],
  boots:['Travel Boots','Iron Sabatons','Ember Treads','Frost Walkers','Storm Boots','Shadow Steps','Dragon Boots','Aurora Treads','Voidwalker Boots','Seraph Sandals','Nebula Boots','Bunny Slippers','Rocket Boots','Crystal Greaves','Boots That Outran Death'],
  aura:['Ember Aura','Frost Aura','Storm Aura','Shadow Aura','Phoenix Aura','Void Aura','Aurora Aura','Dragon Aura','Eclipse Aura','Seraph Aura','Nebula Aura','Heart Aura','Rune Circle','Bubble Aura','Aura of a Living Star'],
  trail:['Ember Trail','Frost Trail','Storm Trail','Shadow Trail','Phoenix Trail','Void Trail','Aurora Trail','Dragon Trail','Eclipse Trail','Seraph Trail','Nebula Trail','Heart Trail','Music Trail','Bubble Trail','Trail of Falling Stars'],
  pet:['Void Pup','Ember Fox','Frost Owl','Storm Sprite','Shadow Cat','Phoenix Chick','Mini Dragon','Aurora Jelly','Eclipse Bat','Seraph Dove','Nebula Whale','Mushroom Buddy','Mini Robot','Void Frog','Baby Void God'],
};
const COSTUME_COLORS = [
  ['#94a3b8','#e2e8f0'],['#f97316','#fde68a'],['#38bdf8','#e0f2fe'],['#facc15','#fff7d6'],
  ['#a78bfa','#ede9fe'],['#ef4444','#fecdd3'],['#22c55e','#bbf7d0'],['#2dd4bf','#ccfbf1'],
  ['#e879f9','#fae8ff'],['#ffd166','#ffffff'],['#818cf8','#e0e7ff'],
  ['#fb7185','#ffe4e6'],['#84cc16','#ecfccb'],['#06b6d4','#cffafe'],['#ff2d40','#ffd166'],
];
const RARITIES = [
  { id:'common', name:'COMMON', color:'#9aa3b2', base:5000 },
  { id:'uncommon', name:'UNCOMMON', color:'#4ade80', base:14000 },
  { id:'rare', name:'RARE', color:'#38bdf8', base:32000 },
  { id:'epic', name:'EPIC', color:'#c084fc', base:75000 },
  { id:'mythical', name:'MYTHICAL', color:'#e879f9', base:2500000 },
  { id:'legendary', name:'LEGENDARY', color:'#ff2d40', base:0 }, // NOT buyable: feat unlock only
];
const rarityOf = i => i < 4 ? RARITIES[0] : i < 8 ? RARITIES[1] : i < 11 ? RARITIES[2] : i < 13 ? RARITIES[3] : i < 14 ? RARITIES[4] : RARITIES[5];
// Legendary feats: near-impossible, one per slot. Progress reads lifetime bests.
const LEGENDARY_FEATS = {
  hat:    { label:'Survive 90:00 in one run', goal:5400, cur:()=>meta.bestTime||0, fmt:v=>fmtTime(v)+' / 90:00' },
  cape:   { label:'2,500,000 total kills', goal:2500000, cur:()=>meta.totalKills||0 },
  armor:  { label:'Defeat 25 bosses without taking damage (lifetime)', goal:25, cur:()=>meta.noDamageBossCount||0 },
  gloves: { label:'250,000 kills in one run', goal:250000, cur:()=>meta.bestKills||0 },
  boots:  { label:'Reach Sector 75', goal:75, cur:()=>meta.bestTier||0 },
  aura:   { label:'Score 25,000,000 in one run', goal:25000000, cur:()=>meta.bestScore||0 },
  trail:  { label:'Survive 45:00 on Overdrive', goal:2700, cur:()=>meta.bestOverdrive||0, fmt:v=>fmtTime(v)+' / 45:00' },
  pet:    { label:'Reach Level 400 in one run', goal:400, cur:()=>meta.bestLevel||0 },
};
function legendaryProgress(it) {
  const f = LEGENDARY_FEATS[it.slot]; if (!f) return null;
  const cur = Math.min(f.cur(), f.goal);
  return { cur, goal: f.goal, label: f.label, done: cur >= f.goal,
           text: f.fmt ? f.fmt(cur) : cur.toLocaleString() + ' / ' + f.goal.toLocaleString() };
}
function evaluateLegendary() {
  meta.costumesOwned = meta.costumesOwned || {};
  let changed = false;
  for (const it of COSTUMES) if (it.rarity === 'legendary' && !meta.costumesOwned[it.id]) {
    const pr = legendaryProgress(it);
    if (pr && pr.done) { meta.costumesOwned[it.id] = true; changed = true; }
  }
  if (changed) saveMeta();
  return changed;
}
const COSTUMES = [];
for (const slot of COSTUME_SLOTS) for (let i = 0; i < 15; i++) {
  const rar = rarityOf(i);
  COSTUMES.push({ id: slot.id + '_' + i, slot: slot.id, idx: i, pattern: i,
    name: COSTUME_NAMES[slot.id][i], rarity: rar.id, rarityName: rar.name, rarityColor: rar.color,
    color: COSTUME_COLORS[i][0], color2: COSTUME_COLORS[i][1],
    price: rar.id === 'legendary' ? null : Math.round(rar.base * (1 + (i % 3) * 0.4) / 500) * 500 });
}
// v22 expansion: +2 rare, +2 epic, +2 mythical per slot (unique names/designs),
// bringing every section to 5 rare / 4 epic / 3 mythical / 1 legendary.
const EXTRA_COSTUMES = {
  hat:['Comet Circlet','Thornwood Crown','Voidglass Diadem','Serpent Crown','Starforge Helm','Crown of the Hollow Sun'],
  cape:['Comet Cloak','Thorn Mantle','Voidglass Wings','Serpent Shroud','Starforge Cape','Mantle of the Hollow Sun'],
  armor:['Comet Plate','Thornwood Armor','Voidglass Armor','Serpent Scale','Starforge Armor','Plate of the Hollow Sun'],
  gloves:['Comet Gauntlets','Thorn Grips','Voidglass Claws','Serpent Fists','Starforge Hands','Hands of the Hollow Sun'],
  boots:['Comet Treads','Thorn Walkers','Voidglass Boots','Serpent Steps','Starforge Sabatons','Steps of the Hollow Sun'],
  aura:['Comet Aura','Thorn Aura','Voidglass Aura','Serpent Aura','Starforge Aura','Aura of the Hollow Sun'],
  trail:['Comet Trail','Thorn Trail','Voidglass Trail','Serpent Trail','Starforge Trail','Trail of the Hollow Sun'],
  pet:['Comet Pup','Thorn Sprite','Voidglass Fox','Serpent Whelp','Starforge Dragon','Child of the Hollow Sun'],
};
const EXTRA_COLORS = [['#22d3ee','#ecfeff'],['#65a30d','#fef9c3'],['#7c3aed','#f5d0fe'],['#059669','#fde68a'],['#f97316','#fff7ed'],['#be123c','#ffe4e6']];
for (const slot of COSTUME_SLOTS) EXTRA_COSTUMES[slot.id].forEach((name, j) => {
  const rar = j < 2 ? RARITIES[2] : j < 4 ? RARITIES[3] : RARITIES[4];
  COSTUMES.push({ id: slot.id + '_' + (15 + j), slot: slot.id, idx: 15 + j, pattern: 15 + j,
    name, rarity: rar.id, rarityName: rar.name, rarityColor: rar.color,
    color: EXTRA_COLORS[j][0], color2: EXTRA_COLORS[j][1],
    price: Math.round(rar.base * (1 + j * 0.35) / 500) * 500 });
});
// v22 migration: legendary costumes got much harder — revoke previously
// saved legendary unlocks/equips once. They re-earn only via the new feats.
if (!meta.legendaryCostumeResetV22) {
  meta.costumesOwned = meta.costumesOwned || {}; meta.costumeEquipped = meta.costumeEquipped || {};
  for (const it of COSTUMES) if (it.rarity === 'legendary') {
    delete meta.costumesOwned[it.id];
    if (meta.costumeEquipped[it.slot] === it.id) meta.costumeEquipped[it.slot] = null;
  }
  meta.legendaryCostumeResetV22 = true; saveMeta();
}
const costumeOf = id => COSTUMES.find(x => x.id === id) || null;
const equippedCostume = slot => costumeOf((meta.costumeEquipped || {})[slot]);
function buyCostume(id) {
  const it = costumeOf(id); if (!it) return false;
  meta.costumesOwned = meta.costumesOwned || {};
  if (meta.costumesOwned[id]) return equipCostume(id);
  if (it.rarity === 'legendary') { // feat only, coins cannot buy it
    evaluateLegendary();
    if (!meta.costumesOwned[id]) return false;
    return equipCostume(id);
  }
  if (meta.coins < it.price) return false;
  meta.coins -= it.price; meta.costumesOwned[id] = true; saveMeta();
  return equipCostume(id);
}
function equipCostume(id) {
  const it = costumeOf(id); if (!it || !(meta.costumesOwned || {})[id]) return false;
  meta.costumeEquipped = meta.costumeEquipped || {};
  meta.costumeEquipped[it.slot] = meta.costumeEquipped[it.slot] === id ? null : id;
  saveMeta(); return true;
}

// ---------------- Rewards: quests, streak, coin sources ----------------
const QUEST_POOL = [
  { id:'kills300', name:'Slay 300 enemies', goal:300, reward:600, metric:r=>r.kills },
  { id:'survive240', name:'Survive 4:00', goal:240, reward:750, metric:r=>Math.floor(r.t) },
  { id:'boss1', name:'Defeat 1 boss', goal:1, reward:1000, metric:r=>r.bossesBonked },
  { id:'kills700', name:'Slay 700 enemies', goal:700, reward:1200, metric:r=>r.kills },
  { id:'level12', name:'Reach level 12', goal:12, reward:800, metric:(r,pl)=>pl ? pl.level : 1 },
  { id:'sector4', name:'Reach Sector 4', goal:4, reward:900, metric:r=>r.tier },
];
function questDateKey(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
function ensureQuests() {
  const today = questDateKey();
  if (!meta.quests || meta.quests.date !== today) {
    const seed = hashStr('quests-' + today), picks = [];
    for (let i = 0; picks.length < 3 && i < 20; i++) {
      const q = QUEST_POOL[(seed + i * 2) % QUEST_POOL.length];
      if (!picks.some(x => x.id === q.id)) picks.push({ id:q.id, progress:0, claimed:false });
    }
    meta.quests = { date: today, items: picks };
    saveMeta();
  }
  return meta.quests;
}
function questDef(id) { return QUEST_POOL.find(q => q.id === id); }
function claimLoginStreak() {
  const today = questDateKey();
  if (meta.lastLogin === today) return 0;
  const y = new Date(); y.setDate(y.getDate() - 1);
  meta.streakDays = meta.lastLogin === questDateKey(y) ? (meta.streakDays || 0) + 1 : 1;
  meta.lastLogin = today;
  meta.streakBonus = 100 * Math.min(7, meta.streakDays);
  meta.coins += meta.streakBonus;
  saveMeta();
  return meta.streakBonus;
}
function addCoins(amount, source) {
  amount = Math.round(amount || 0);
  if (!amount || !run) return 0;
  run.coins += amount;
  run.rewards = run.rewards || {};
  run.rewards[source || 'run'] = (run.rewards[source || 'run'] || 0) + amount;
  return amount;
}

// ---------------- Upgrades ----------------
// max = max stacks offered; capped(s) = stat already at its hard cap (hero
// passives/shop/evolutions can cap a stat before any card is taken).
// A maxed/capped upgrade NEVER appears in level-up cards again.
const UPGRADES = [
  { id: 'dmg',    icon: '💥', name: 'Void Damage',  stem: '🎸 ARP',      desc: '+30% weapon damage',            max: 12, capped: s => s.dmg >= 430, apply: s => { s.dmg = Math.min(430, s.dmg * 1.30); } },
  { id: 'rate',   icon: '🔥', name: 'Rapid Fire',   stem: '🥁 HATS',     desc: '+25% fire rate',                max: 8, capped: s => s.fireRate >= 11, apply: s => { s.fireRate = Math.min(11, s.fireRate * 1.25); } },
  { id: 'multi',  icon: '✨', name: 'Multishot',    stem: '🥁 HATS',     desc: '+1 projectile per shot',        rare: true, max: 11, capped: s => s.projectiles >= 12, apply: s => { s.projectiles = Math.min(12, s.projectiles + 1); } },
  { id: 'pierce', icon: '🏹', name: 'Piercing Bolts',stem: '🎹 PLUCK',   desc: 'Bolts pierce +1 enemy',         max: 10, apply: s => { s.pierce += 1; } },
  { id: 'orbit',  icon: '🪐', name: 'Orbit Blade',  stem: '🌌 PAD',      desc: '+1 blade orbiting you, shredding enemies', rare: true, max: 8, apply: s => { s.orbit += 1; } },
  { id: 'bolt',   icon: '⚡', name: 'Chain Lightning',stem: '🌌 PAD',    desc: 'Lightning strikes +1 target, harder', rare: true, max: 8, apply: s => { s.lightning += 1; } },
  { id: 'nova',   icon: '💫', name: 'Void Nova',    stem: '🌌 PAD',      desc: 'Periodic shockwave blasts nearby enemies', max: 8, apply: s => { s.nova += 1; } },
  { id: 'knockback', icon: '🔨', name: 'BONK FORCE', stem: '🎸 ARP', desc: '+35% knockback on every hit', max: 8, capped: s => s.knockback >= 4.2, apply: s => { s.knockback = Math.min(4.2, s.knockback * 1.35); } },
  { id: 'speed',  icon: '👟', name: 'Phase Stride', stem: '🪇 SHAKER',   desc: '+12% move speed',               max: 10, capped: s => s.speed >= 820, apply: s => { s.speed = Math.min(820, Math.max(s.speed * 1.12, s.speed + 22)); } },
  { id: 'magnet', icon: '🧲', name: 'Gem Magnet',   stem: '🪇 SHAKER',   desc: '+18% XP pickup radius',         max: 6, capped: s => s.magnet >= 260, apply: s => { s.magnet = Math.min(260, s.magnet * 1.18); } },
  { id: 'regen',  icon: '💚', name: 'Regeneration', stem: '🎻 WARM PAD', desc: '+0.8 HP regenerated / second',  max: 7, capped: s => s.regen >= 6, apply: s => { s.regen = Math.min(6, s.regen + 0.8); } },
  { id: 'crit',   icon: '🎯', name: 'Critical Core',stem: '🎸 ARP',      desc: '+12% crit chance (3x damage)',  max: 6, capped: s => s.crit >= 0.75, apply: s => { s.crit = Math.min(0.75, s.crit + 0.12); } },
  { id: 'armor',  icon: '🛡️', name: 'Void Armor',   stem: '🎻 WARM PAD', desc: '+2 armor, take less damage',    max: 12, apply: s => { s.armor += 2; } },
  { id: 'hp',     icon: '❤️', name: 'Max Hull',     stem: '🎻 WARM PAD', desc: '+25 max HP and heal 25',        max: 20, apply: (s, p) => { s.maxHp += 25; p.hp = Math.min(s.maxHp, p.hp + 25); } },
  { id: 'xp',     icon: '🔮', name: 'XP Amplifier', stem: '🎹 PLUCK',    desc: '+25% XP from gems',             max: 7, capped: s => s.xpMul >= 4, apply: s => { s.xpMul = Math.min(4, s.xpMul * 1.25); } },
];
// Fallbacks so a fully-maxed build still gets 3 real choices, never dead cards.
const FALLBACK_CARDS = [
  { id: 'fb:heal', icon: '❤️', name: 'Field Repair', desc: 'Heal 10% of max HP now', apply: (s, p) => { p.hp = Math.min(s.maxHp, p.hp + Math.round(s.maxHp * 0.1)); } },
  { id: 'fb:coins', icon: '🪙', name: 'Void Cache', desc: '+600 coins', apply: () => addCoins(600, 'chest') },
  { id: 'fb:hull', icon: '🛡️', name: 'Reinforced Hull', desc: '+40 max HP and heal 40', apply: (s, p) => { s.maxHp += 40; p.hp = Math.min(s.maxHp, p.hp + 40); } },
];
const STEM_OF = {}; UPGRADES.forEach(u => { STEM_OF[u.id] = u.stem; });

// ---------------- Power-up drops ----------------
const POWERUPS = {
  bonk:     { icon: '🔨', name: 'BONK KNOCKBACK!', color: '#ffd166', w: 0.85, cost: 0, desc:'Massive radial BONK: damage + huge knockback + stun' },
  vacuum:   { icon: '🧲', name: 'MAGNET!', color: '#22d3ee', w: 1.5, cost: 0, desc:'Every XP gem on the field flies to you' },
  chest:    { icon: '▣', name: 'VOID CHEST!', color: '#ffd166', w: 0, cost: 0, rare: true, desc:'VERY RARE void spawn — open it for 10 card picks in a row' },
  bomb:     { icon: '●', name: 'VOID BOMB!', color: '#ff6b81', w: 0.9, cost: 0, desc:'Massive blast around you' },
  heart:    { icon: '♥', name: 'FULL HEART!', color: '#ff6b81', w: 0.95, cost: 0, desc:'Restore 55% HP' },
  overclock:{ icon: '»', name: 'OVERCLOCK!', color: '#2dd4bf', w: 0.9, cost: 0, desc:'+45% speed, +90% fire rate, 12s' },
  doubledmg:{ icon: '⚔', name: 'TRIPLE DAMAGE!', color: '#ff4757', w: 0.85, cost: 5000, desc:'TRIPLE weapon damage for 12s' },
  invincible:{ icon: '⛨', name: 'INVINCIBLE!', color: '#7dd3fc', w: 0.8, cost: 5000, desc:'Invulnerable + speed burst for 8s' },
  timestop: { icon: '◷', name: 'TIME STOP!', color: '#a5f3fc', w: 0.75, cost: 6000, desc:'Freeze the horde for 5s' },
  clone:    { icon: '♟', name: 'CLONE!', color: '#a78bfa', w: 0.7, cost: 7000, desc:'Two clones fight beside you for 24s' },
  holynova: { icon: '✝', name: 'HOLY NOVA!', color: '#ffe9a8', w: 0.5, cost: 8000, desc:'Screen clear; bosses lose 20% HP' },
  meteor:   { icon: '☄', name: 'METEOR RAIN!', color: '#fb923c', w: 0.75, cost: 6500, desc:'Meteor barrage for 8s' },
  lightning:{ icon: 'ϟ', name: 'LIGHTNING CHAIN!', color: '#fde047', w: 0.8, cost: 5500, desc:'Storm chains through 30 enemies' },
  blackhole:{ icon: '◉', name: 'BLACK HOLE!', color: '#c084fc', w: 0.65, cost: 9000, desc:'Pull and crush the horde for 7s' },
  ghostdash:{ icon: '♞', name: 'GHOST DASH!', color: '#e9d5ff', w: 0.75, cost: 6000, desc:'Phantom speed, cloak + shredding trail, 10s' },
  // 10 extremely powerful rares: tiny drop weight, expensive shop unlocks.
  voidcrown:{ icon: '♛', name: 'VOIDFALL CROWN!', color: '#ffd166', w: 0.035, cost: 25000, rare: true, desc:'RARE — Orbital strikes hammer the horde for 12s' },
  chronobloom:{ icon: '❀', name: 'CHRONO BLOOM!', color: '#a5f3fc', w: 0.04, cost: 22000, rare: true, desc:'RARE — Freeze 4s, then slow time + shield for 8s' },
  requiem:{ icon: '♜', name: 'GRAVITY REQUIEM!', color: '#c084fc', w: 0.03, cost: 30000, rare: true, desc:'RARE — A crushing gravity well devours for 10s' },
  phoenixledger:{ icon: '♨', name: 'PHOENIX LEDGER!', color: '#fb923c', w: 0.025, cost: 35000, rare: true, desc:'RARE — Death is cancelled once: revive at 60% HP' },
  mirrorlegion:{ icon: '♟♟', name: 'MIRROR LEGION!', color: '#a78bfa', w: 0.035, cost: 28000, rare: true, desc:'RARE — Four clones fight beside you for 30s' },
  solaranthem:{ icon: '☀', name: 'SOLAR ANTHEM!', color: '#fbbf24', w: 0.04, cost: 24000, rare: true, desc:'RARE — A rotating sun-beam sweeps for 10s' },
  thundercathedral:{ icon: 'ϟϟ', name: 'THUNDER CATHEDRAL!', color: '#fde047', w: 0.04, cost: 26000, rare: true, desc:'RARE — Relentless cathedral lightning for 14s' },
  gemtempest:{ icon: '◆', name: 'GEM TEMPEST!', color: '#22d3ee', w: 0.045, cost: 20000, rare: true, desc:'RARE — Vacuum + triple gem XP for 10s' },
  dawnward:{ icon: '⛨', name: 'DAWNWARD AEGIS!', color: '#ffe9a8', w: 0.04, cost: 23000, rare: true, desc:'RARE — 12s invulnerable dawn aura that burns enemies' },
  staticheart:{ icon: '♥', name: 'HEART OF STATIC!', color: '#ff6b81', w: 0.03, cost: 32000, rare: true, desc:'RARE — 12s Resonance Wave + triple damage' },
};
// ---------------- Spells (run build: pickups + level-up cards) ----------------
const SPELLS = {
  fireball:  { icon:'🔥', name:'FIREBALL BARRAGE', color:'#fb923c', cd:5.5, evo:'INFERNO BARRAGE', desc:'Explosive fireballs seek the horde' },
  frostnova: { icon:'❄️', name:'FROST NOVA', color:'#a5f3fc', cd:7, evo:'ABSOLUTE WINTER', desc:'Freezing nova around you' },
  lightning: { icon:'⚡', name:'LIGHTNING STORM', color:'#fde047', cd:6, evo:'GODSTORM', desc:'Lightning chains across enemies' },
  missiles:  { icon:'✨', name:'ARCANE MISSILES', color:'#c084fc', cd:4.5, evo:'STARFALL MISSILES', desc:'Homing arcane missiles' },
  poison:    { icon:'☠️', name:'POISON CLOUD', color:'#84cc16', cd:8, evo:'PLAGUE NEBULA', desc:'Toxic cloud melts and slows' },
  holylance: { icon:'✝️', name:'HOLY LANCE', color:'#ffe9a8', cd:6.5, evo:'SERAPH LANCE', desc:'Piercing lance of light' },
  meteor:    { icon:'☄️', name:'METEOR CALL', color:'#f97316', cd:8.5, evo:'EXTINCTION EVENT', desc:'Meteors crash on enemies' },
  shadow:    { icon:'🗡️', name:'SHADOW BLADES', color:'#a78bfa', cd:5, evo:'THOUSAND BLADES', desc:'Radial shadow blades' },
  radial:    { icon:'✳️', name:'RADIAL BARRAGE', color:'#ffd166', cd:5.2, evo:'SOLAR SUPERNOVA', desc:'Bullets burst in every direction' },
  spiralnova:{ icon:'🌀', name:'SPIRAL NOVA', color:'#22d3ee', cd:6.2, evo:'GALAXY SPIRAL', desc:'Spiralling bullet arms sweep the arena' },
  crossfire: { icon:'✚', name:'CROSSFIRE', color:'#fb7185', cd:4.6, evo:'OMEGA CROSSFIRE', desc:'Four-way piercing bullet cross' },
  bullethalo:{ icon:'◎', name:'BULLET HALO', color:'#a78bfa', cd:11, evo:'VOID HALO', desc:'Orbiting bullets guard you' },
  bonknova: { icon:'🔨', name:'BONK NOVA', color:'#ffd166', cd:10, evo:'VOID BONK', desc:'ULTIMATE knockback: radial blast from you kills and hurls the horde far away (cooldown 10s → 8s by level)' },
};
const MAX_SPELLS = 5;
const powerUnlocked = id => !POWERUPS[id] || !POWERUPS[id].cost || !!(meta.powerUnlocks && meta.powerUnlocks[id]);

// ---------------- Audio: viby generative music + soothing SFX ----------------
const AudioSys = {
  ctx: null, master: null, musicGain: null, sfxGain: null,
  muted: !!meta.muted, volume: meta.volume,
  step: 0, stepTimer: 0, nextStepAt: 0, noiseBuf: null, musicOn:false, beatPhase: 0, lastShoot: 0, lastGem: 0, lastSqueak: 0, lastKillNote: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.95;
      this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 0.9;
      this.musicGain.connect(this.master); this.sfxGain.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.applyVolume();
    } catch (e) { this.ctx = null; }
  },
  applyVolume() { if (this.master) this.master.gain.value = this.muted ? 0 : this.volume * 0.85; },
  setVolume(v) { this.volume = clamp(v, 0, 1); meta.volume = this.volume; saveMeta(); this.applyVolume(); },
  tone(freq, dur, type, vol, slideTo, dest, delay) {
    if ((this.activeNodes = this.activeNodes || 0) > 72) return; // node flood guard
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + (delay || 0);
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(Math.max(20, freq), t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.08), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    this.activeNodes++; o.onended = () => { this.activeNodes = Math.max(0, this.activeNodes - 1); };
    o.connect(g); g.connect(dest || this.sfxGain); o.start(t); o.stop(t + dur + 0.03);
  },
  noise(dur, vol, filterFreq, type, dest, delay) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + (delay || 0);
    if (!this.noiseBuf) { // one shared noise buffer, reused forever
      this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = filterFreq || 900;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol || 0.1, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest || this.sfxGain);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  },
  noiseSweep(dur, vol, fromHz, toHz, type, delay) { // whoosh / vacuum / dash air
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + (delay || 0);
    if (!this.noiseBuf) this.noise(0.01, 0.0001, 800); // build shared buffer
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.Q.value = 1.1;
    f.frequency.setValueAtTime(fromHz, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, toHz), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.06, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.sfxGain);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  },
  // Reward pitch ladders: consecutive pickups/kills climb the sector scale,
  // reset after a short silence — a haul reads as one ascending phrase.
  ladder: { gem: 0, kill: 0, coin: 0, gemAt: 0, killAt: 0, coinAt: 0 },
  ladderStep(kind) {
    const now = performance.now(), L = this.ladder;
    if (now - L[kind + 'At'] > 900) L[kind] = 0;
    L[kind + 'At'] = now;
    return Math.min(14, L[kind]++);
  },
  duck(amount, hold) { // music dips under big reward moments, then returns
    if (!this.ctx || !this.musicGain) return;
    const g = this.musicGain.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(amount, now + 0.06);
    g.linearRampToValueAtTime(0.95, now + (hold || 0.9));
  },
  sectorNote(step, oct) {
    const def = run ? tierDef(run.t) : TIERS[0];
    const semis = def.scale[Math.abs(step) % def.scale.length] + 12 * Math.floor(Math.abs(step) / def.scale.length) + (oct || 0);
    return (this.curRoot || def.root) * Math.pow(2, semis / 12);
  },
  // --- SFX: arcade reward-audio style (original synth, no samples) ---
  // Reference principles, not copied sounds: short chiptune square blips,
  // pitch ladders that climb as you collect, crunchy noise pops, metallic
  // coin pings, brass-ish saw stings for big moments. Every event has its
  // own timbre so ears learn the game without looking.
  shoot() { // crisp square zap, tiny pitch jitter, voice-limited
    const n = performance.now(); if (n - this.lastShoot < 70) return; this.lastShoot = n;
    const f = 1250 + Math.random() * 350;
    this.tone(f, 0.055, 'square', 0.011, f * 0.45);
    this.noise(0.025, 0.006, 5200, 'highpass');
  },
  gem(step) { // VS-style pickup blip: square note climbing the ladder fast
    const n = performance.now(); if (n - this.lastGem < 30) return; this.lastGem = n;
    const rung = this.ladderStep('gem');
    const f = this.sectorNote(rung, 24);
    this.tone(f, 0.09, 'square', 0.020 + Math.min(0.018, rung * 0.0016), f * 1.5);
    this.tone(f * 2, 0.05, 'triangle', 0.010);
  },
  killNote(step) { // crunchy pop: noise crunch + descending square chirp
    const n = performance.now(); if (n - this.lastKillNote < 45) return; this.lastKillNote = n;
    const rung = this.ladderStep('kill');
    this.noise(0.07, 0.045, 1500, 'lowpass');
    this.tone(620 + rung * 26, 0.10, 'square', 0.030, 140);
    this.tone(this.sectorNote(rung, 24), 0.13, 'triangle', 0.032);
  },
  squeak(size) { // enemy death squeak, bigger enemy = lower
    const n = performance.now(); if (n - this.lastSqueak < 70) return; this.lastSqueak = n;
    const base = clamp(1350 - size * 15, 340, 1200);
    this.tone(base, 0.10, 'square', 0.020, base * 0.4);
    this.noise(0.05, 0.020, 2400, 'bandpass');
  },
  bonk() { this.tone(170, 0.16, 'sine', 0.14, 62); this.noise(0.08, 0.05, 900, 'lowpass');
    this.tone(520, 0.07, 'square', 0.025, 260, null, null, 0.02); },
  hurt() { // harsh saw buzz + thud — unmistakably "you got hit"
    this.tone(220, 0.20, 'sawtooth', 0.075, 82);
    this.tone(165, 0.20, 'square', 0.05, 66);
    this.noise(0.12, 0.06, 800, 'lowpass'); },
  levelup() { // arcade jingle: rising square arpeggio + brass stab, music ducks
    this.duck(0.28, 1.15);
    [0, 4, 7, 12, 16, 19, 24].forEach((semi, i) => {
      const f = (this.curRoot || (run ? tierDef(run.t).root : 73.42)) * 4 * Math.pow(2, semi / 12);
      this.tone(f, 0.30, 'square', 0.055, null, null, i * 0.065);
      this.tone(f / 2, 0.30, 'sawtooth', 0.028, null, null, i * 0.065);
    });
    this.tone(58, 0.55, 'sine', 0.20, 34); // timpani thump
    this.noiseSweep(0.5, 0.035, 900, 5200, 'bandpass');
  },
  nova() { this.tone(88, 0.42, 'sine', 0.22, 36); this.noiseSweep(0.4, 0.09, 3200, 320, 'lowpass');
    this.tone(440, 0.22, 'square', 0.03, 110); },
  zap() { // electric crackle: fast saw drop + high noise
    this.tone(1900, 0.10, 'sawtooth', 0.032, 380);
    this.noise(0.08, 0.035, 6400, 'highpass'); },
  boss() { // cinematic boss entrance: sub pulse, low brass fifth, timpani
    this.duck(0.32, 1.5);
    const root = this.curRoot || (run ? tierDef(run.t).root : 73.42);
    [0, 0.42, 0.84].forEach((delay, i) => {
      const f = root * (i === 2 ? 1.5 : 1);
      this.tone(f, 0.85, 'triangle', 0.11, f * 0.985, null, null, delay);
      this.tone(f * 2, 0.75, 'sawtooth', 0.020, f * 1.97, null, null, delay);
      this.tone(f * 3, 0.55, 'sine', 0.018, null, null, null, delay);
      this.tone(64 - i * 5, 0.62, 'sine', 0.24, 34, null, null, delay); // timpani
    });
    this.tone(49, 1.45, 'sine', 0.20, 31); // sub drop under the sting
    this.noiseSweep(1.25, 0.028, 180, 900, 'lowpass');
  },
  bossWarn() { // short, clean telegraph pulse for boss attacks
    const n = performance.now(); if (n - (this.lastBossWarn || 0) < 420) return; this.lastBossWarn = n;
    this.tone(392, 0.20, 'triangle', 0.045, 370);
    this.tone(587, 0.16, 'sine', 0.028, null, null, null, 0.07);
    this.noise(0.14, 0.014, 1400, 'bandpass');
  },
  bossPhase(phase) { // rising fifth + drum, signals escalation without screeching
    const root = (this.curRoot || 73.42) * (phase >= 3 ? 2 : 1.5);
    this.tone(root, 0.55, 'triangle', 0.09, root * 1.01);
    this.tone(root * 1.5, 0.55, 'triangle', 0.065, null, null, null, 0.10);
    this.tone(58, 0.55, 'sine', 0.22, 32);
    this.noiseSweep(0.55, 0.025, 300, 1800, 'bandpass');
  },
  bossDown() { // deep impact resolving into a warm major chord
    this.duck(0.30, 1.4);
    this.tone(58, 1.0, 'sine', 0.30, 27);
    this.noiseSweep(0.9, 0.075, 2600, 180, 'lowpass');
    [0, 4, 7, 12].forEach((semi, i) => {
      const f = 146.83 * Math.pow(2, semi / 12);
      this.tone(f, 1.05, 'triangle', 0.065, null, null, null, 0.16 + i * 0.07);
      this.tone(f * 2, 0.75, 'sine', 0.022, null, null, null, 0.16 + i * 0.07);
    });
  },
  coin() { // metallic two-note ping, ladder climbs
    const rung = this.ladderStep('coin');
    const f = 1320 * Math.pow(2, Math.min(12, rung) / 12);
    this.tone(f, 0.07, 'square', 0.020);
    this.tone(f * 1.5, 0.16, 'square', 0.020, null, null, 0.05);
    this.tone(f * 3, 0.08, 'sine', 0.010, null, null, 0.05); },
  powerup() { // chest-style fanfare: quick major arpeggio + sparkle rain
    this.duck(0.42, 0.85);
    [0, 4, 7, 12, 16, 19, 24].forEach((semi, i) => {
      const f = (this.curRoot || (run ? tierDef(run.t).root : 73.42)) * 4 * Math.pow(2, semi / 12);
      this.tone(f, 0.24, 'triangle', 0.070, null, null, i * 0.055);
      this.tone(f * 2, 0.12, 'square', 0.018, null, null, i * 0.055 + 0.03);
    });
    this.noise(0.35, 0.025, 7800, 'highpass', null, 0.1);
  },
  magnet() { // vacuum whoosh up + gem ladder reset sparkle
    this.noiseSweep(0.9, 0.11, 420, 4600, 'bandpass');
    this.tone(320, 0.8, 'sine', 0.07, 1280);
    [0, 7, 12, 19].forEach((semi, i) =>
      this.tone(660 * Math.pow(2, semi / 12), 0.16, 'square', 0.030, null, null, 0.12 + i * 0.09));
  },
  burst() {
    this.tone(64, 0.8, 'sine', 0.30, 30); this.noiseSweep(0.7, 0.10, 5000, 400, 'lowpass');
    [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => {
      this.tone(f, 0.42, 'square', 0.050, null, null, i * 0.055);
      this.tone(f / 2, 0.42, 'sawtooth', 0.026, null, null, i * 0.055);
    });
  },
  freezeSnd() { // crystalline ice: high sine gliss + glass pings
    this.tone(2100, 0.55, 'sine', 0.055, 840);
    [1760, 2210, 2630].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.035, f * 0.94, null, null, i * 0.09));
    this.noise(0.4, 0.02, 9000, 'highpass'); },
  horn() { // clean two-note warning, warm triangle/brass blend
    [220, 185].forEach((f, i) => {
      this.tone(f, 0.42, 'triangle', 0.075, f * 0.99, null, null, i * 0.30);
      this.tone(f * 1.5, 0.38, 'sine', 0.032, null, null, null, i * 0.30);
      this.tone(f / 2, 0.45, 'sine', 0.075, null, null, null, i * 0.30);
    });
    this.noise(0.55, 0.016, 700, 'lowpass');
  },
  dash() { this.noiseSweep(0.22, 0.085, 700, 3800, 'bandpass');
    this.tone(480, 0.18, 'square', 0.026, 1150); },
  drop() { this.tone(52, 0.9, 'sine', 0.36, 28); this.noiseSweep(0.7, 0.10, 4200, 300, 'lowpass');
    [440, 660, 880, 1320, 1760].forEach((f, i) => this.tone(f, 0.32, 'square', 0.045, null, null, i * 0.05)); },
  // --- generative music sequencer ---
  stems() {
    const s = { hats: false, arp: false, pad: false, shaker: false, warm: false, pluck: false };
    if (run) for (const id in run.upgradesTaken) {
      const stem = STEM_OF[id] || '';
      if (stem.includes('HATS')) s.hats = true;
      if (stem.includes('ARP')) s.arp = true;
      if (stem.includes('PAD') && !stem.includes('WARM')) s.pad = true;
      if (stem.includes('WARM')) s.warm = true;
      if (stem.includes('SHAKER')) s.shaker = true;
      if (stem.includes('PLUCK')) s.pluck = true;
    }
    return s;
  },
  updateMusic(dt, mode) {
    if (!this.ctx || this.muted || !mode) { this.beatPhase = (globalT * 1.8) % 1; this.nextStepAt = 0; return; }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const def = (mode === 'playing' && run) ? tierDef(run.t) : TIERS[0];
    const density = run ? Math.min(1, (enemies ? enemies.length : 0) / 160) : 0;
    this.intensity = mode === 'menu' ? 0.45 : clamp(0.55 + density * 0.35 + (run && run.boss ? 0.25 : 0) + (run && run.burstT > 0 ? 0.3 : 0), 0, 1.25);
    const targetBpm = mode === 'menu' ? 150 : def.bpm + 18 + density * 6 + (run && run.boss ? 14 : 0) + (run && run.burstT > 0 ? 8 : 0);
    // Smooth sector transition: tempo/root glide, gain dips and returns.
    if (this.curBpm == null) { this.curBpm = targetBpm; this.curRoot = def.root; this.curSector = def.name; }
    if (mode === 'playing' && this.curSector !== def.name) {
      this.curSector = def.name;
      const g = this.musicGain.gain, now = this.ctx.currentTime;
      g.cancelScheduledValues(now); g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(0.35, now + 0.45); g.linearRampToValueAtTime(0.95, now + 1.5);
    }
    const glide = Math.min(1, dt * 0.55);
    this.curBpm += (targetBpm - this.curBpm) * glide;
    this.curRoot += (def.root - this.curRoot) * glide;
    const bpm = this.curBpm;
    const stepDur = 60 / clamp(isFinite(bpm) ? bpm : 150, 60, 220) / 4;
    const now = this.ctx.currentTime;
    if (!this.nextStepAt || this.nextStepAt < now - 0.25) this.nextStepAt = now + 0.06;
    this.beatPhase = ((this.step % 4) + clamp(1 - (this.nextStepAt - now) / stepDur, 0, 1)) / 4;
    let guard = 0;
    while (this.nextStepAt < now + 0.16 && guard++ < 32) {
      this.playStep(this.step, def, mode, stepDur, Math.max(0, this.nextStepAt - now));
      this.step++; this.nextStepAt += stepDur;
    }
    this.musicOn = true;
  },
  playStep(step, def, mode, stepDur, delay) { delay = delay || 0;
    // Original layered chiptune-metal composed for BONK THE VOID (no samples):
    // 8-bar chord progression, memorable square lead hook, triangle pad
    // chords, gallop bass, noise drums. Intensity adds hats/arp/harmony;
    // boss variant darkens progression and doubles the kick.
    const bar = Math.floor(step / 16) % 8, s16 = step % 16;
    const soft = mode === 'menu' ? 0.55 : 1;
    const inten = this.intensity || 0.6;
    const stems = this.stems();
    const boss = !!(run && run.boss && !run.boss.dead);
    // i - VI - III - VII - i - VI - iv - V (semitone roots), boss: i i bII i...
    const progs = [[0,-4,3,-2,0,-4,5,7],[0,5,-2,7,0,5,3,-4],[0,1,-2,0,3,1,-4,-2]];
    const prog = boss ? [0, 0, 1, 0, -2, -2, 1, 3][bar] : progs[(def.music||{}).prog || 0][bar];
    const minor = [1,3,6].includes(bar) || boss;
    const root = (this.curRoot || def.root) * Math.pow(2, prog / 12);
    const mus = def.music || { lead:'square', bass:'triangle', pad:'triangle', hook:0, prog:0, hat:1, leadVol:1 };
    const mg = this.musicGain;
    // Drums
    if (s16 % 4 === 0) this.tone(150, 0.11, 'sine', 0.34 * soft, 44, mg, delay);
    if ((boss || inten > 0.9) && (s16 === 6 || s16 === 14)) this.tone(150, 0.09, 'sine', 0.24 * soft, 48, mg, delay);
    if (s16 === 4 || s16 === 12) this.noise(0.09, 0.105 * soft, 1800, 'bandpass', mg, delay);
    if (s16 % 2 === 0) this.noise(0.03, 0.026 * soft * ((def.music||{}).hat || 1), 8200, 'highpass', mg, delay);
    else if (inten > 0.6 || stems.hats) this.noise(0.02, 0.015 * soft, 9000, 'highpass', mg, delay);
    if (s16 === 14 && inten > 0.75) this.noise(0.16, 0.045 * soft, 6800, 'highpass', mg, delay);
    // Gallop bass following chord root, fifth/octave accents
    const gallop = [0,-1,0,0,-1,0,12,0, 0,-1,0,0,7,0,10,12];
    if (gallop[s16] >= 0)
      this.tone(root * Math.pow(2, gallop[s16] / 12), stepDur * 1.55, mus.bass, mus.bass === 'sawtooth' ? 0.09 * soft : 0.19 * soft, null, mg, delay);
    // Pad chord at bar start: root + third + fifth (triangle, soft)
    if (s16 === 0 && (stems.pad || stems.warm || mode === 'menu' || inten > 0.7)) {
      const third = minor ? 3 : 4;
      [12, 12 + third, 19].forEach(semi =>
        this.tone(root * Math.pow(2, semi / 12), stepDur * 15, mus.pad, mus.pad === 'sawtooth' ? 0.014 * soft : 0.032 * soft, null, mg, delay));
    }
    // Lead hook: 2-bar call, 2-bar answer, rises in bars 5-8
    const hookA = [12,-1,15,19,-1,17,15,12,-1,10,12,-1,15,-1,-1,-1];
    const hookB = [17,-1,15,12,-1,10,12,15,-1,-1,19,-1,17,15,12,-1];
    const hookC = [19,-1,22,19,-1,17,19,22,-1,24,-1,22,19,17,15,-1];
    const hookBoss = [12,12,-1,13,12,-1,12,10,12,12,-1,13,18,-1,17,13];
    const hooks = [hookA, hookB, hookC, hookB];
    const hook = boss ? hookBoss : hooks[((mus.hook || 0) + Math.floor(bar / 2)) % hooks.length];
    if (hook[s16] >= 0 && (mode !== 'menu' || s16 % 2 === 0)) {
      const f = root * 2 * Math.pow(2, hook[s16] / 12);
      this.tone(f, stepDur * 1.8, mus.lead, 0.040 * soft * (mus.leadVol || 1), null, mg, delay);
      if (stems.pad || inten > 1.0) // harmony a third/fifth up at high intensity
        this.tone(f * Math.pow(2, 7 / 12), stepDur * 1.8, mus.lead, 0.016 * soft * (mus.leadVol || 1), null, mg, delay);
    }
    // Arp layer: broken chord, gated by stems/intensity
    if (stems.arp || inten > 0.92) {
      const seq = minor ? [0,3,7,12,15,12,7,3] : [0,4,7,12,16,12,7,4];
      this.tone(root * 4 * Math.pow(2, seq[step % seq.length] / 12), stepDur * 1.05, 'square', 0.014 * soft, null, mg, delay);
    }
    if (stems.pluck && s16 % 8 === 4)
      this.tone(root * 4 * Math.pow(2, def.scale[bar % def.scale.length] / 12), stepDur * 3, 'triangle', 0.045 * soft, null, mg, delay);
    // Risers + burst drop
    if (mode === 'playing' && run && s16 === 0) {
      const bossIn = run.bossAt - run.t;
      const waveIn = run.pendingWave ? run.pendingWave.t : 99;
      if ((bossIn > 0 && bossIn < 5) || waveIn < 2.2) {
        this.noise(stepDur * 16, 0.045, 2600, 'bandpass', mg, delay);
        this.tone(220, stepDur * 16, 'square', 0.02, 880, mg, delay);
      }
    }
    if (run && run.burstT > 0 && s16 === 0) {
      this.tone(55, stepDur * 14, 'triangle', 0.22, 32, mg, delay);
      this.noise(0.25, 0.045, 4200, 'highpass', mg, delay);
    }
  },
  setMuted(m) {
    this.muted = m; meta.muted = m; saveMeta();
    this.applyVolume();
    $('btn-mute').innerHTML = m ? '&#128263;' : '&#128266;';
  }
};

// ---------------- CrazyGames SDK v3 (guarded; standalone-safe) ----------------
const CG = {
  sdk: null, ready: false, playing: false,
  init() {
    try {
      if (window.CrazyGames && window.CrazyGames.SDK) {
        this.sdk = window.CrazyGames.SDK;
        const p = this.sdk.init && this.sdk.init();
        try { this.sdk.game && this.sdk.game.loadingStart && this.sdk.game.loadingStart(); } catch (e) {}
        const done = () => {
          this.ready = true;
          try { // CrazyGames account identity for leaderboard, if signed in
            const u = this.sdk.user && this.sdk.user.getUser && this.sdk.user.getUser();
            if (u && u.then) u.then(v => { cgUser = v || null; refreshIdentityUI(); }).catch(() => {});
            else if (u) { cgUser = u; refreshIdentityUI(); }
            if (this.sdk.user && this.sdk.user.addAuthListener)
              this.sdk.user.addAuthListener(v => { cgUser = v || null; refreshIdentityUI(); });
          } catch (e) {}
          try { this.sdk.game && this.sdk.game.loadingFinished && this.sdk.game.loadingFinished(); } catch (e) {}
        };
        if (p && p.then) p.then(done).catch(() => { this.sdk = null; }); else done();
      }
    } catch (e) { this.sdk = null; }
  },
  gameplayStart() {
    Poki.gameplayStart();
    if (!this.sdk || !this.ready || this.playing) return;
    try { this.sdk.game.gameplayStart(); this.playing = true; } catch (e) {}
  },
  gameplayStop() {
    Poki.gameplayStop();
    if (!this.sdk || !this.ready || !this.playing) return;
    try { this.sdk.game.gameplayStop(); this.playing = false; } catch (e) {}
  },
  // CrazyGames leaderboard (invite-only): score must be AES-GCM encrypted
  // with the leaderboard encryption key from the Developer Portal
  // (Leaderboard tab): 12-byte IV, base64(iv || ciphertext), plaintext is
  // the decimal score. Submitted via SDK.user.submitScore({encryptedScore, score}).
  async encryptScore(score, keyBase64) {
    const raw = Uint8Array.from(atob(keyBase64), c => c.charCodeAt(0));
    const key = await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = new Uint8Array(await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv }, key, new TextEncoder().encode(String(score))));
    const packed = new Uint8Array(iv.length + cipher.length);
    packed.set(iv); packed.set(cipher, iv.length);
    let bin = '';
    for (const b of packed) bin += String.fromCharCode(b);
    return btoa(bin);
  },
  async submitScore(score) {
    // Only when the SDK is live AND a real portal key is configured.
    if (!this.sdk || !this.ready || !CG_LEADERBOARD_KEY) return false;
    try {
      if (!this.sdk.user || typeof this.sdk.user.submitScore !== 'function') return false;
      const encryptedScore = await this.encryptScore(score, CG_LEADERBOARD_KEY);
      await this.sdk.user.submitScore({ encryptedScore, score });
      return true;
    } catch (e) { return false; } // never break the game for a leaderboard call
  },
  midgameAd(onDone) {
    if (!this.sdk || !this.ready || !this.sdk.ad || !this.sdk.ad.requestAd) { onDone && onDone(); return; }
    let done=false; const fin=()=>{if(!done){done=true;onDone&&onDone();}};
    try { this.sdk.ad.requestAd('midgame', { adStarted:()=>{}, adFinished:fin, adError:fin }); }
    catch(e){ fin(); }
    setTimeout(fin, 30000);
  },
  hasRewardedAd() { return !!(this.sdk && this.ready && this.sdk.ad && this.sdk.ad.requestAd); },
  rewardedAd(onReward, onFail) {
    if (!this.hasRewardedAd()) { onFail(); return; }
    let rewarded = false;
    try {
      this.sdk.ad.requestAd('rewarded', {
        adStarted: () => {},
        adFinished: () => { rewarded = true; onReward(); },
        adError: () => { if (!rewarded) onFail(); },
      });
    } catch (e) { onFail(); }
  }
};

// ---------------- Poki SDK (guarded; standalone-safe) ----------------
// Signed-in Poki players appear on the leaderboard under their Poki
// username automatically. getUser() returns null for guests and throws if
// User Accounts is not enabled for the game — both fall back to Guest#XXXX.
// No login prompt is forced. Firebase leaderboard calls from Poki need CSP
// approval (Settings -> CSP in Poki for Developers) for
// firestore.googleapis.com; until approved they fail cleanly and scores
// queue locally.
const Poki = {
  ready: false, playing: false,
  init() {
    try {
      if (!window.PokiSDK || !window.PokiSDK.init) return;
      const done = () => {
        this.ready = true;
        try { window.PokiSDK.gameLoadingFinished && window.PokiSDK.gameLoadingFinished(); } catch (e) {}
        try {
          const u = window.PokiSDK.getUser && window.PokiSDK.getUser();
          if (u && u.then) u.then(v => { pokiUser = v || null; refreshIdentityUI(); }).catch(() => {});
          else if (u) { pokiUser = u; refreshIdentityUI(); }
        } catch (e) { /* accounts not enabled / opted out -> guest */ }
      };
      const p = window.PokiSDK.init();
      if (p && p.then) p.then(done).catch(done); else done();
    } catch (e) {}
  },
  gameplayStart() {
    if (this.playing) return;
    try { if (window.PokiSDK && window.PokiSDK.gameplayStart) { window.PokiSDK.gameplayStart(); this.playing = true; } } catch (e) {}
  },
  gameplayStop() {
    if (!this.playing) return;
    try { if (window.PokiSDK && window.PokiSDK.gameplayStop) window.PokiSDK.gameplayStop(); } catch (e) {}
    this.playing = false;
  },
};

// ---------------- Platform leaderboard adapters (all guarded) ----------------
// Reality check: CrazyGames' own board is invite-only (portal-drawn, no
// read API); Poki has no leaderboard API. Both use our Firebase board with
// platform-account identity (username/userId) or Guest#XXXX.
// GameDistribution / Y8 / Newgrounds = score hooks only if their SDK object
// is present (and, for Y8/Newgrounds, a board id is configured above).
// itch.io = local board only. We never fake global entries anywhere.
async function submitScoreEverywhere(score) {
  const results = { crazygames: false, gamedistribution: false, y8: false, newgrounds: false };
  try { results.crazygames = await CG.submitScore(score); } catch (e) {}
  try { // GameDistribution SDK (gdsdk), if the portal injected it
    const gd = window.gdsdk || window.GDSDK;
    if (gd) {
      if (typeof gd.submitScore === 'function') { gd.submitScore(score); results.gamedistribution = true; }
      else if (typeof gd.sendScore === 'function') { gd.sendScore(score); results.gamedistribution = true; }
      else if (gd.leaderboard && typeof gd.leaderboard.submit === 'function') {
        gd.leaderboard.submit(score); results.gamedistribution = true;
      }
    }
  } catch (e) {}
  try { // Y8 (ID.net GameAPI), only with a configured table
    const idnet = window.ID;
    if (Y8_LEADERBOARD_TABLE && idnet && idnet.GameAPI && idnet.GameAPI.Leaderboards &&
        typeof idnet.GameAPI.Leaderboards.save === 'function') {
      idnet.GameAPI.Leaderboards.save({ table: Y8_LEADERBOARD_TABLE, score });
      results.y8 = true;
    }
  } catch (e) {}
  try { // Newgrounds.io, only with a configured scoreboard id
    const ng = window.NGIO || window.ngio;
    if (NG_SCOREBOARD_ID && ng) {
      if (typeof ng.postScore === 'function') { ng.postScore(NG_SCOREBOARD_ID, score); results.newgrounds = true; }
      else if (ng.scoreBoard && typeof ng.scoreBoard.postScore === 'function') {
        ng.scoreBoard.postScore(NG_SCOREBOARD_ID, score); results.newgrounds = true;
      }
    }
  } catch (e) {}
  // Poki + itch.io: Firebase board (Poki needs CSP approval for it).
  return results;
}

// ---------------- Global leaderboard (Firestore REST, no SDK) ----------------
const PROFANITY = ['fuck', 'shit', 'bitch', 'asshole', 'bastard', 'dick', 'pussy',
  'nigger', 'nigga', 'faggot', 'retard', 'whore', 'slut', 'cunt', 'motherfucker'];
function cleanName(raw) {
  let name = String(raw || 'YOU').trim().toUpperCase().slice(0, 14) || 'YOU';
  const squashed = name.toLowerCase().replace(/[^a-z]/g, '');
  for (const bad of PROFANITY) if (squashed.includes(bad)) return 'PLAYER';
  return name.replace(/[<>&"']/g, '');
}
const todaySeed = () => {
  const n = new Date();
  return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') +
         '-' + String(n.getDate()).padStart(2, '0');
};
// Score sanity is enforced by Firestore rules (0..10,000,000). The old
// client cap (3000 + 9500/min) silently rejected legit high-kill runs —
// Ronnie's 4:16 run was already near it. Never reject a finished run here.
const scoreSane = score => Number.isFinite(score) && score >= 0;
const SCORE_QUEUE_KEY = 'voidborn_score_queue_v1';
const GlobalBoard = {
  cache: null, cacheTs: 0, processing: false, lastError: '',
  base() {
    return 'https://firestore.googleapis.com/v1/projects/' +
      encodeURIComponent(FIREBASE_CONFIG.projectId) +
      '/databases/(default)/documents';
  },
  queue() {
    try { const q = JSON.parse(localStorage.getItem(SCORE_QUEUE_KEY) || '[]');
      return Array.isArray(q) ? q : []; } catch (e) { return []; }
  },
  saveQueue(q) { try { localStorage.setItem(SCORE_QUEUE_KEY, JSON.stringify(q.slice(-30))); } catch (e) {} },
  // Every finished run is queued first, then submitted. Offline/failed
  // entries stay queued and retry on next launch / menu / retry button.
  enqueue(entry) {
    if (!entry || !scoreSane(entry.score)) return entry;
    let q = this.queue();
    const pid = entryKey(entry);
    const existing = q.find(e => entryKey(e) === pid);
    if (existing && existing.score >= entry.score) return entry; // best already queued
    q = q.filter(e => entryKey(e) !== pid);
    q.push(entry); this.saveQueue(q);
    return entry;
  },
  docIdFor(entry) { return entryKey(entry); },
  dailyCollection(entry) {
    const d = (entry && entry.dailySeed) || todaySeed();
    return 'daily_' + String(d).replace(/[^0-9-]/g, '');
  },
  dequeue(id) { this.saveQueue(this.queue().filter(e => e.id !== id)); },
  fieldsFor(entry) {
    const idn = identity();
    return {
      name: { stringValue: displayName(entry.name || idn.name) },
      playerId: { stringValue: entryKey(entry) },
      playerCode: { stringValue: '' },
      hero: { stringValue: String(entry.hero || entry.ship || '') },
      heroName: { stringValue: String(entry.heroName || entry.shipName || '') },
      score: { integerValue: String(Math.min(10000000, Math.max(0, Math.floor(entry.score)))) },
      time: { integerValue: String(Math.floor(entry.time || 0)) },
      kills: { integerValue: String(Math.floor(entry.kills || 0)) },
      level: { integerValue: String(Math.floor(entry.level || 1)) },
      tier: { integerValue: String(Math.floor(entry.tier || 1)) },
      bosses: { integerValue: String(Math.floor(entry.bosses || 0)) },
      dailySeed: { stringValue: entry.dailySeed || todaySeed() },
      date: { stringValue: entry.date || new Date().toISOString() },
    };
  },
  async fetchOwn(collection, docId) {
    const res = await fetch(this.base() + '/' + collection + '/' +
      encodeURIComponent(docId) + '?key=' + encodeURIComponent(FIREBASE_CONFIG.apiKey));
    if (res && res.status === 404) return null;
    if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : '?'));
    const j = await res.json();
    const f = j && j.fields;
    if (!f) return null;
    const num = k => f[k] ? Number(f[k].integerValue ?? f[k].doubleValue ?? 0) : 0;
    const str = k => (f[k] && f[k].stringValue) || '';
    return { score: num('score'), name: str('name'), playerId: str('playerId'),
             hero: str('hero'), heroName: str('heroName'), time: num('time'),
             kills: num('kills'), level: num('level'), tier: num('tier'),
             bosses: num('bosses'), date: str('date') };
  },
  async upsertBest(entry, collection) {
    // ONE entry per identity (platform account or guest ID): doc ID = key.
    // Only overwrite when the new score beats that entry's stored best.
    const docId = this.docIdFor(entry);
    meta.lbBest = meta.lbBest || {};
    const known = meta.lbBest[collection + ':' + docId];
    if (known !== undefined && known >= entry.score)
      return { ok: true, kept: true, best: known }; // confirmed best: no write, no read
    const own = await this.fetchOwn(collection, docId);
    if (own) { meta.lbBest[collection + ':' + docId] = own.score; saveMeta(); }
    if (own && own.score >= entry.score)
      return { ok: true, kept: true, best: own.score }; // this name's best stands
    const fields = this.fieldsFor(entry);
    const mask = Object.keys(fields).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
    const res = await fetch(this.base() + '/' + collection + '/' +
      encodeURIComponent(docId) + '?key=' + encodeURIComponent(FIREBASE_CONFIG.apiKey) + '&' + mask, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    });
    if (res && res.ok) { meta.lbBest[collection + ':' + docId] = entry.score; saveMeta();
      return { ok: true, kept: false, best: entry.score }; }
    let msg = 'HTTP ' + (res ? res.status : '?');
    try { const j = await res.json(); if (j && j.error && j.error.message) msg += ' ' + j.error.message; } catch (e) {}
    throw new Error(msg);
  },
  async submitNow(entry) {
    if (!globalBoardConfigured()) return { ok: false, error: 'Leaderboard not configured' };
    try {
      const all = await this.upsertBest(entry, 'scores');
      let daily = { ok: true };
      try { daily = await this.upsertBest(entry, this.dailyCollection(entry)); }
      catch (e) { daily = { ok: false, error: String(e && e.message || e) }; }
      this.cacheTs = 0; this.lastError = daily.ok ? '' : daily.error;
      return { ok: true, kept: all.kept, best: all.best, dailyOk: daily.ok };
    } catch (e) {
      this.lastError = (e && e.message) ? e.message : 'Network error (offline?)';
      return { ok: false, error: this.lastError };
    }
  },
  async syncName() { /* no-op: identity is platform/guest, no renaming */ },
  // Back-compat: queue + attempt immediately, resolves {ok,error}.
  async submit(entry) {
    this.enqueue(entry);
    const r = await this.processQueue(entry && entry.id);
    return r;
  },
  async processQueue(focusId) {
    if (this.processing) return { ok: false, error: 'Submission in progress', pending: true };
    this.processing = true;
    let focus = { ok: true };
    try {
      let q = this.queue();
      for (const entry of q.slice()) {
        const r = await this.submitNow(entry);
        if (r.ok) this.dequeue(entry.id);
        if (entry.id === focusId) focus = r; // carry kept/best for end-screen rank
        if (!r.ok && focusId && entry.id !== focusId) { /* keep trying others */ }
      }
      q = this.queue();
      if (focusId && q.some(e => e.id === focusId) && focus.ok)
        focus = { ok: false, error: this.lastError || 'Submission failed' };
      return focus;
    } finally { this.processing = false; }
  },
  parseDocs(json) {
    const rows = [];
    for (const item of (Array.isArray(json) ? json : [])) {
      const f = item && item.document && item.document.fields;
      if (!f) continue;
      const num = k => f[k] ? Number(f[k].integerValue ?? f[k].doubleValue ?? 0) : 0;
      const str = k => (f[k] && f[k].stringValue) || '';
      rows.push({
        docId: (item.document.name || '').split('/').pop(),
        name: displayName(str('name')), playerId: str('playerId'),
        playerCode: str('playerCode'), hero: str('hero') || str('ship'), heroName: str('heroName') || str('shipName'),
        score: num('score'), time: num('time'), kills: num('kills'),
        level: num('level'), tier: num('tier'), bosses: num('bosses'),
        dailySeed: str('dailySeed'), date: str('date'),
      });
    }
    return rows.filter(r => scoreSane(r.score));
  },
  async runQuery(structuredQuery) {
    const res = await fetch(this.base() + ':runQuery?key=' +
      encodeURIComponent(FIREBASE_CONFIG.apiKey), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery }),
    });
    if (!res || !res.ok) throw new Error('firestore query failed ' + (res ? res.status : ''));
    return this.parseDocs(await res.json());
  },
  dedupe(rows) {
    // One row per identity; legacy UUID/name docs merge by name.
    const byPlayer = new Map();
    for (const r of rows) {
      const key = /^(cg_|p_|g_)/.test(String(r.playerId || '')) ? r.playerId : nameKey(r.name);
      const prev = byPlayer.get(key);
      if (!prev || r.score > prev.score) byPlayer.set(key, r);
    }
    return [...byPlayer.values()].sort((a, b) => b.score - a.score);
  },
  // Rank via Firestore count aggregation (score > best): one aggregation
  // query, billed per index entries matched — never a collection scan.
  async countAbove(score, collection) {
    const res = await fetch(this.base() + ':runAggregationQuery?key=' +
      encodeURIComponent(FIREBASE_CONFIG.apiKey), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredAggregationQuery: {
        structuredQuery: { from: [{ collectionId: collection || 'scores' }],
          where: { fieldFilter: { field: { fieldPath: 'score' },
            op: 'GREATER_THAN', value: { integerValue: String(Math.floor(score)) } } } },
        aggregations: [{ count: {}, alias: 'above' }],
      } }),
    });
    if (!res || !res.ok) throw new Error('count query failed ' + (res ? res.status : ''));
    const j = await res.json();
    const f = j && j[0] && j[0].result && j[0].result.aggregateFields;
    return f && f.above ? Number(f.above.integerValue ?? f.above.doubleValue ?? 0) : 0;
  },
  async countTotal(collection) {
    const res = await fetch(this.base() + ':runAggregationQuery?key=' +
      encodeURIComponent(FIREBASE_CONFIG.apiKey), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredAggregationQuery: {
        structuredQuery: { from: [{ collectionId: collection || 'scores' }] },
        aggregations: [{ count: {}, alias: 'total' }],
      } }),
    });
    if (!res || !res.ok) throw new Error('count query failed ' + (res ? res.status : ''));
    const j = await res.json();
    const f = j && j[0] && j[0].result && j[0].result.aggregateFields;
    return f && f.total ? Number(f.total.integerValue ?? f.total.doubleValue ?? 0) : 0;
  },
  // Top-% for a score in a collection: rank (count above + 1) of total.
  async percentileFor(score, collection) {
    if (!score || score <= 0) return null;
    const [above, total] = await Promise.all([
      this.countAbove(score, collection), this.countTotal(collection)]);
    const rank = above + 1;
    const denom = Math.max(total, rank);
    return { rank, total: denom, topPct: rank / denom * 100 };
  },
  async query(dailyOnly) {
    // Daily board lives in its own collection (daily_YYYY-MM-DD), one doc
    // per player; hero board filters these best entries client-side.
    const collection = dailyOnly ? this.dailyCollection(null) : 'scores';
    let rows = [];
    try {
      rows = await this.runQuery({ from: [{ collectionId: collection }],
        orderBy: [{ field: { fieldPath: 'score' }, direction: 'DESCENDING' }], limit: 100 });
    } catch (e) {
      if (!dailyOnly) throw e;
      rows = []; // today's daily collection may not exist yet
    }
    return this.dedupe(rows);
  },
  async fetchTop(force) {
    if (!globalBoardConfigured()) return null;
    const now = Date.now();
    if (!force && this.cache && now - this.cacheTs < 60000) return this.cache;
    try {
      const [all, daily] = await Promise.all([this.query(false), this.query(true)]);
      this.cache = { all, daily };
      this.cacheTs = now;
      try { localStorage.setItem('voidborn_global_cache',
        JSON.stringify({ ts: now, all, daily })); } catch (e) {}
      return this.cache;
    } catch (e) {
      this.lastError = (e && e.message) ? e.message : 'Network error';
      if (this.cache) { this.cache.stale = true; return this.cache; }
      try {
        const raw = localStorage.getItem('voidborn_global_cache');
        if (raw) { const c = JSON.parse(raw); this.cache = { all: c.all || [], daily: c.daily || [], stale: true }; return this.cache; }
      } catch (e2) {}
      return null;
    }
  },
};

// "TOP 4.2%" formatting: one decimal under 10%, whole above.
function fmtTopPct(p) {
  if (!p) return '';
  const v = p.topPct;
  return 'TOP ' + (v < 10 ? Math.max(0.1, v).toFixed(1) : Math.round(v)) + '%';
}
// Own global + daily standing (rank, total, top-%). Best-effort: any
// failure returns nulls so the boards still render offline.
async function ownPercentiles() {
  const idn = identity();
  const out = { global: null, daily: null };
  try {
    const [gOwn, dOwn] = await Promise.all([
      GlobalBoard.fetchOwn('scores', idn.key).catch(() => null),
      GlobalBoard.fetchOwn(GlobalBoard.dailyCollection(null), idn.key).catch(() => null),
    ]);
    // Legacy same-name doc may hold the higher global best.
    let gScore = gOwn ? gOwn.score : 0;
    const cache = GlobalBoard.cache;
    if (cache && cache.all) {
      const mine = cache.all.find(e => isMyRow(e, idn));
      if (mine) gScore = Math.max(gScore, mine.score);
    }
    const jobs = [];
    if (gScore > 0) jobs.push(GlobalBoard.percentileFor(gScore, 'scores')
      .then(r => { out.global = r; }).catch(() => {}));
    if (dOwn && dOwn.score > 0) jobs.push(
      GlobalBoard.percentileFor(dOwn.score, GlobalBoard.dailyCollection(null))
        .then(r => { out.daily = r; }).catch(() => {}));
    await Promise.all(jobs);
  } catch (e) {}
  return out;
}
function percentileLine(pct) {
  const g = pct && pct.global, d = pct && pct.daily;
  if (!g && !d) return '';
  return '🌍 GLOBAL ' + (g ? '<b>' + fmtTopPct(g) + '</b> (#' + g.rank + ' of ' + g.total.toLocaleString() + ')' : '—') +
    ' &nbsp;•&nbsp; 📅 DAILY ' + (d ? '<b>' + fmtTopPct(d) + '</b> (#' + d.rank + ' of ' + d.total.toLocaleString() + ')' : 'no score today');
}

// ---------------- Canvas & input ----------------
const canvas = $('game'), ctx = canvas.getContext('2d');
function resize() {
  // 960x540 pixel-art backing store, nearest-neighbour upscale via CSS.
  canvas.width = PIXEL_W;
  canvas.height = PIXEL_H;
  ctx.imageSmoothingEnabled = false;
  
}
window.addEventListener('resize', resize);

const keys = {}; const keyAt = {}; let keySeq = 0;
let mouse = { x: W / 2, y: H / 2, aimUntil: 0, down: false };
let joy = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
function toLogical(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return { x: (clientX - r.left) / r.width * W, y: (clientY - r.top) / r.height * H };
}
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (!keys[k]) keyAt[k] = ++keySeq; // last-pressed wins per axis (stuck opposite key can't cancel movement)
  keys[k] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  AudioSys.init();
  if (k === 'p' || k === 'escape') togglePause();
  if (k === 'm') AudioSys.setMuted(!AudioSys.muted);
  if (state === 'levelup' && ['1', '2', '3'].includes(k)) chooseCard(Number(k) - 1);
  if (k === ' ' && state === 'menu') startRun(false);
  if ((k === ' ' || k === 'shift') && state === 'playing') tryDash();
  if (k === 'e' && state === 'playing') useAbility();
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; joy.active = false; joy.dx = joy.dy = 0; });
canvas.addEventListener('mousemove', e => {
  const p = toLogical(e.clientX, e.clientY);
  mouse.x = p.x; mouse.y = p.y; mouse.aimUntil = performance.now() + 2500;
});
canvas.addEventListener('mousedown', () => { AudioSys.init(); mouse.down = true; mouse.aimUntil = performance.now() + 2500; });
window.addEventListener('mouseup', () => { mouse.down = false; });
let lastTapAt = 0;
canvas.addEventListener('touchstart', e => {
  AudioSys.init();
  const nowTap = performance.now();
  if (state === 'playing' && nowTap - lastTapAt < 320) tryDash(); // double-tap dash
  lastTapAt = nowTap;
  const t = e.changedTouches[0], p = toLogical(t.clientX, t.clientY);
  joy.active = true; joy.id = t.identifier; joy.ox = p.x; joy.oy = p.y; joy.dx = 0; joy.dy = 0;
  e.preventDefault();
}, { passive: false });
canvas.addEventListener('touchmove', e => {
  for (const t of e.changedTouches) {
    if (t.identifier !== joy.id) continue;
    const p = toLogical(t.clientX, t.clientY);
    let dx = p.x - joy.ox, dy = p.y - joy.oy;
    const len = Math.hypot(dx, dy), max = 55;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    joy.dx = dx / max; joy.dy = dy / max;
  }
  e.preventDefault();
}, { passive: false });
const endTouch = e => {
  for (const t of e.changedTouches) if (t.identifier === joy.id) { joy.active = false; joy.dx = 0; joy.dy = 0; }
};
canvas.addEventListener('touchend', endTouch);
canvas.addEventListener('touchcancel', endTouch);
['pointerdown','keydown','touchstart'].forEach(ev=>document.addEventListener(ev,()=>AudioSys.init(),{passive:true}));
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') pauseGame(); });

// ---------------- Game state ----------------
let state = 'menu'; // menu | playing | levelup | paused | dying | end
let lowFx = false; // adaptive quality: set when frames run long (freeze guard)
let player, stats, enemies, bullets, ebullets, gems, particles, dmgNums, zaps, rings, powerups, telegraphs, bubbles, spellPickups, poisonClouds, lanceFx;
let cam = { x: WORLD_W / 2, y: WORLD_H / 2 }, shake = 0, hitFlash = 0, globalT = 0, pulseT = 0;
let run = null, pendingLevels = 0, chestCardsLeft = 0, currentCards = [], toastTimer = null, subtoastTimer = null;
// Layered void scenery (generated once, tinted per tier at draw time)
const farStars = Array.from({ length: 46 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.6 + 0.4, tw: Math.random() * TAU }));
const stars = Array.from({ length: 520 }, () => ({ x: Math.random() * WORLD_W, y: Math.random() * WORLD_H, r: Math.random() * 2 + 0.5, tw: Math.random() * TAU }));
const nebulas = Array.from({ length: 30 }, (_, i) => ({
  x: Math.random() * WORLD_W, y: Math.random() * WORLD_H, r: 220 + Math.random() * 420, c: i % 4
}));
const islands = Array.from({ length: 80 }, (_, i) => ({
  x: Math.random() * WORLD_W, y: Math.random() * WORLD_H,
  r: 30 + Math.random() * 90, sides: 5 + (i % 4), rot: Math.random() * TAU,
  spin: (Math.random() - 0.5) * 0.14, rune: '✦✧⬡⬢◈✿☾♆'[i % 8], bob: Math.random() * TAU
}));

function baseStats() {
  return {
    dmg: 26 * (1 + 0.08 * shopLvl('pow')), fireRate: 3.6, projectiles: 1, pierce: 0,
    speed: 305 * (1 + 0.04 * shopLvl('swift')), magnet: Math.min(214, 150 + 16 * shopLvl('mag')),
    regen: 1.3, crit: 0.08, armor: shopLvl('arm'), maxHp: 210 + 15 * shopLvl('vit'),
    xpMul: 1, orbit: 0, lightning: 0, nova: 0, knockback: 1,
  };
}
const effDmg = () => stats.dmg * (run && run.burstT > 0 ? 1.35 : 1) * (run && run.doubleT > 0 ? 3 : 1) * (run && run.character === 'eclipse' && player && player.hp < stats.maxHp * 0.5 ? 1.4 : 1);
const xpMultiplier = () => (run && run.burstT > 0 ? 2 : 1);

let challengeSeed = null;
try { const q = new URLSearchParams(location.search).get('seed');
  if (q !== null && /^\d{1,10}$/.test(q)) challengeSeed = Number(q) >>> 0; } catch (e) {}
function startRun(daily) {
  if (run && !run.finalized && run.t >= 5) finalizeRun();
  AudioSys.init();
  const now = new Date();
  const seed = daily
    ? hashStr('voidborn-' + now.getFullYear() + '-' + (now.getMonth() + 1) + '-' + now.getDate())
    : (challengeSeed !== null ? challengeSeed : (Math.random() * 4294967295) >>> 0);
  const runChallenge = daily ? null : challengeSeed;
  if (!daily) challengeSeed = null; // one challenge run per link open
  seedRng(seed);
  stats = baseStats();
  const ch = meta.character || 'vessel';
  if (ch === 'lancer') { stats.speed *= 1.24; stats.pierce += 2; stats.fireRate *= 1.18; stats.maxHp = Math.round(stats.maxHp * 0.72); }
  if (ch === 'aegis') { stats.armor += 5; stats.orbit += 1; stats.maxHp = Math.round(stats.maxHp * 1.4); stats.speed *= 0.92; }
  if (ch === 'helios') { stats.knockback = 2.4; stats.dmg *= 1.85; stats.fireRate *= 0.62; stats.projectiles += 1; stats.speed *= 0.9; stats.maxHp = Math.round(stats.maxHp * 1.12); }
  if (ch === 'wraith') { stats.xpMul *= 1.2; stats.speed *= 1.34; stats.magnet = 260; stats.fireRate *= 1.12; stats.dmg *= 0.85; stats.maxHp = Math.round(stats.maxHp * 0.66); }
  if (ch === 'hornet') { stats.orbit += 1; stats.lightning += 1; stats.dmg *= 1.08; stats.magnet = Math.min(260, stats.magnet + 44); stats.maxHp = Math.round(stats.maxHp * 0.88); }
  if (ch === 'pyre') { stats.dmg *= 1.45; stats.nova += 1; stats.fireRate *= 1.1; stats.maxHp = Math.round(stats.maxHp * 0.9); }
  if (ch === 'glacia') { stats.armor += 6; stats.maxHp = Math.round(stats.maxHp * 1.55); stats.speed *= 0.9; stats.regen += 1.2; }
  if (ch === 'tempest') { stats.lightning += 2; stats.fireRate *= 1.35; stats.speed *= 1.12; stats.maxHp = Math.round(stats.maxHp * 0.85); }
  if (ch === 'umbra') { stats.crit += 0.28; stats.speed *= 1.28; stats.dmg *= 1.25; stats.maxHp = Math.round(stats.maxHp * 0.68); }
  if (ch === 'oracle') { stats.magnet = 260; stats.xpMul *= 1.45; stats.regen += 1.6; stats.dmg *= 0.9; }
  if (ch === 'eclipse') { stats.dmg *= 1.55; stats.nova += 1; stats.orbit += 1; stats.armor += 3; stats.speed *= 1.1; stats.maxHp = Math.round(stats.maxHp * 1.2); }
  if (ch === 'aurelion') { stats.dmg *= 1.9; stats.nova += 2; stats.orbit += 2; stats.armor += 6; stats.regen += 2.4; stats.speed *= 1.14; stats.magnet = 260; stats.maxHp = Math.round(stats.maxHp * 1.45); }
  if (ch === 'nyxar') { stats.dmg *= 2.0; stats.knockback = 1.6; stats.lightning += 2; stats.crit += 0.18; stats.speed *= 1.2; stats.magnet = 260; stats.maxHp = Math.round(stats.maxHp * 1.3); }
  if (ch === 'chronarch') { stats.dmg *= 1.6; stats.fireRate *= 1.35; stats.pierce += 3; stats.speed *= 1.22; stats.armor += 4; stats.magnet = 260; stats.maxHp = Math.round(stats.maxHp * 1.35); }
  player = {
    x: WORLD_W / 2, y: WORLD_H / 2, vx: 0, vy: 0, r: 15, hp: stats.maxHp,
    angle: -Math.PI / 2, lean: 0, squash: 0, fireCd: 0.3, hurtCd: 0, level: 1, xp: 0, xpNeed: xpNeedFor(1),
    orbitAngle: 0, zapCd: 2, novaCd: 3, dead: false, trail: [], dashCd: 0, dashT: 0, dashX: 1, dashY: 0, moveX: 1, moveY: 0, abilityCd: 0, dashCharges: 0, stuckT: 0, lastX: WORLD_W / 2, lastY: WORLD_H / 2,
  };
  enemies = []; bullets = []; ebullets = []; gems = []; particles = [];
  dmgNums = []; zaps = []; rings = []; powerups = []; telegraphs = []; bubbles = []; spellPickups = []; poisonClouds = []; lanceFx = [];
  run = {
    t: 0, kills: 0, coins: 0, spawnCd: 0.6,
    eliteAt: 22, eliteCount: 0, seed: seed, challenge: runChallenge, bossAt: 90, bossCount: 0, bossesBonked: 0, boss: null,
    tier: 1, daily: !!daily, revived: false, finalized: false, endTimer: -1,
    upgradesTaken: {}, hintShown: true,
    resonance: 0, resonanceIdle: 0, burstT: 0, resCooldown: 0, slowT: 0, mutator:null, mutatorT:0, rainCd:2, goblin:null, shrine:null, evolved:{}, character: meta.character||'vessel', overdrive: !!meta.overdrive,
    shieldT: 0, freezeT: 0, vacuumT: 0, powerCd: 7, doubleT: 0,
    cloneT: 0, cloneCd: 0, cloneCount: 0, crownT: 0, crownCd: 0, requiemT: 0, anthemT: 0, cathedralT: 0, gemT: 0, dawnT: 0, gravityT: 0, gravityX: 0, gravityY: 0, flashT: 0,
    cloakT: 0, dilationT: 0, phoenix: (meta.character==='aurelion'), dronesT: 0, droneCd: 0, solarT: 0, solarA: 0, flareT: 0, flareA: 0, auraCd: 0, contactCd: 0,
    waveCd: 52, pendingWave: null, waveCount: 0, mutator2: null, arena: null,
    combo: 0, comboT: 0, comboBest: 0, shrineCd: rr(60, 90), shrineCount: 0,
    eventCd: rr(100, 140), eventCount: 0, meteorEventT: 0, meteorEventCd: 0,
    goldRushT: 0, coinMulT: 0, curseT: 0, huntElite: null,
    race: daily ? { splits: {}, finish: null } : null,
    overclockT: 0, tauntCd: 14, bossPhase: 0, submitted: false, rewards:{}, bonusCoins:0,
    meteorT:0, meteorCd:0, stormT:0, stormCd:0, ghostT:0, critT:0,
    spells:{}, heroSlowT:0, heroSlowF:1, latchT:0, spellDropCd: 26, chestCd: rr(180, 360), chestsOpened: 0, haloT:0, haloLvl:0, haloAngle:0, dmgWindowT:0, dmgWindow:0, deathCause:null, lastHitSource:null, lastHitAt:-99,
  };
  pendingLevels = 0; chestCardsLeft = 0; shake = 0; hitFlash = 0; pulseT = 0.35;
  cam.x = player.x; cam.y = player.y;
  meta.runs++; saveMeta();
  showOnly(null);
  $('hud').classList.remove('hidden');
  $('hint').classList.remove('hidden');
  $('boss-bar').classList.add('hidden');
  $('objective').textContent = daily ? '🏁 DAILY SPEED RACE — kill Agent Raka fastest'
    : run.challenge !== null && run.challenge !== undefined ? '⚔ CHALLENGE SEED ' + run.seed + ' — beat your friend!'
    : 'BONK THE VOID';
  state = 'playing';
  CG.gameplayStart();
  toast(daily ? '🏁 DAILY SPEED RACE' : 'BONK THE VOID', '#ffd166');
  if (daily) subtoast('Same seed for everyone — first boss down = race finish');
  updateHud(true);
}

const OVERLAYS = ['menu', 'howto', 'shop', 'costumes', 'levelup', 'pause', 'end', 'leaderboard', 'achievements', 'spells'];
function showOnly(id) { OVERLAYS.forEach(o => $(o).classList.toggle('hidden', o !== id)); }
function toast(msg, color) {
  const el = $('toast');
  el.textContent = msg;
  el.style.color = color || '#ff6b81';
  el.classList.remove('hidden');
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2100);
}
function subtoast(msg) {
  const el = $('subtoast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(subtoastTimer);
  subtoastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
}

// ---------------- Spawning (faster, stronger, funnier) ----------------
const ENEMY_TYPES = {
  chaser:   { r: 16, hp: 30,  speed: 112,  dmg: 8, xp: 2,  color: '#ff3b57' },
  speeder:  { r: 12, hp: 20,  speed: 220, dmg: 8, xp: 2,  color: '#ffd23f' },
  dasher:   { r: 14, hp: 42,  speed: 128, dmg: 15, xp: 3,  color: '#9b5de5' },
  tank:     { r: 32, hp: 360, speed: 74,  dmg: 24, xp: 6,  color: '#f4842c' },
  warden:   { r: 28, hp: 300, speed: 84,  dmg: 24, xp: 6, color: '#14b8a6', shield: 220 },
  splitter: { r: 22, hp: 95,  speed: 112,  dmg: 19, xp: 3,  color: '#e84393' },
  mini:     { r: 10, hp: 18,  speed: 208, dmg: 11, xp: 2,  color: '#8be04e' },
  shooter:  { r: 16, hp: 85,  speed: 106,  dmg: 16, xp: 3,  color: '#22d3ee' },
  summoner: { r: 20, hp: 150, speed: 96,  dmg: 16, xp: 5, color: '#7c3aed' },
  goblin:   { r: 14, hp: 120, speed: 278, dmg: 0,  xp: 6, color: '#a3c614' },
  elite:    { r: 40, hp: 1150,speed: 102,  dmg: 38, xp: 15, color: '#d4af37', shield: 300 },
  worm:     { r: 24, hp: 210, speed: 96,  dmg: 18, xp: 5,  color: '#65a30d' },
  wraith:   { r: 15, hp: 110, speed: 168, dmg: 20, xp: 4,  color: '#a5f3fc' },
  beetle:   { r: 15, hp: 70,  speed: 196, dmg: 26, xp: 3,  color: '#f97316' },
  phalanx:  { r: 27, hp: 420, speed: 66,  dmg: 22, xp: 6, color: '#38bdf8', shield: 420 },
  sniper:   { r: 15, hp: 95,  speed: 118, dmg: 24, xp: 4, color: '#e879f9' },
  burrower: { r: 19, hp: 240, speed: 150, dmg: 24, xp: 5, color: '#b45309' },
  healer:   { r: 17, hp: 165, speed: 118, dmg: 10, xp: 4, color: '#4ade80' },
  stinger:  { r: 11, hp: 36,  speed: 292, dmg: 14, xp: 3,  color: '#facc15', speedCap: 790 },
  weaver:   { r: 15, hp: 125, speed: 212, dmg: 19, xp: 4,  color: '#38bdf8', speedCap: 700 },
  bulwark:  { r: 34, hp: 660, speed: 84,  dmg: 31, xp: 7,  color: '#94a3b8', shield: 520 },
  hexer:    { r: 17, hp: 185, speed: 138, dmg: 21, xp: 5,  color: '#c084fc' },
  raider:   { r: 14, hp: 115, speed: 262, dmg: 23, xp: 5,  color: '#fb7185', speedCap: 780 },
  mirage:   { r: 15, hp: 145, speed: 198, dmg: 21, xp: 5,  color: '#67e8f9', speedCap: 720 },
  pikeman:  { r: 18, hp: 245, speed: 158, dmg: 29, xp: 6,  color: '#e2e8f0' },
  reaver:   { r: 16, hp: 285, speed: 248, dmg: 34, xp: 7,  color: '#ef4444', shield: 140, speedCap: 800 },
  dreadnought:{ r: 44, hp: 1900,speed: 90, dmg: 46, xp: 18, color: '#c2410c', shield: 760 },
  voidmantis:{ r: 17, hp: 260, speed: 238, dmg: 32, xp: 7, color: '#a3e635', speedCap: 820 },
  prismgolem:{ r: 30, hp: 980, speed: 82,  dmg: 34, xp: 10,color: '#e879f9', shield: 650 },
  chronowisp:{ r: 14, hp: 190, speed: 205, dmg: 26, xp: 8, color: '#a5f3fc', speedCap: 760 },
  gravemaw: { r: 34, hp: 1250,speed: 92,  dmg: 44, xp: 12,color: '#f43f5e', shield: 420 },
  starserpent:{ r: 20, hp: 620, speed: 190, dmg: 36, xp: 11,color: '#fde047', speedCap: 800 },
  boss:     { r: 62, hp: 3800,speed: 118, dmg: 42, xp: 80,color: '#ff3b57', shield: 700 },
};
let enemyId = 1;
function spawnEnemy(type, x, y, opts) {
  opts = opts || {};
  if (enemies.length >= 215 && type !== 'boss' && type !== 'elite' && type !== 'goblin' && type !== 'dreadnought')
    return { type, x, y, vx: 0, vy: 0, r: 10, hp: 1, maxHp: 1, dead: true }; // cap: perf
  const d = ENEMY_TYPES[type];
  const hpScale = (1 + run.t / 80 + Math.max(0, run.t - 240) / 34) * Math.pow(1.22, run.tier - 1) * (run.overdrive ? 1.5 : 1);
  const bigScale = type === 'boss'
    // Flattened/capped: boss HP grows gently, never compounds away.
    ? (1 + Math.min(0.30, run.t / 3000)) * (run.overdrive ? 1.25 : 1) * (opts.hpMul || 1)
    : type === 'elite'
    ? (1 + run.t / 150) * Math.pow(1.25, run.tier - 1) * (run.overdrive ? 1.5 : 1) * (opts.hpMul || 1) : hpScale;
  const e = {
    id: enemyId++, type, x, y, vx: 0, vy: 0, r: opts.r || d.r,
    hp: d.hp * bigScale * (type==='boss'||type==='elite'?1:(opts.hpMul||1)), maxHp: d.hp * bigScale * (type==='boss'||type==='elite'?1:(opts.hpMul||1)), kind: opts.kind || null, bossTitle: opts.title || null,
    speed: Math.min(d.speedCap || 660, d.speed * 1.34 * (opts.speedMul || 1) * (opts.fixedSpeed ? 1 : rr(0.9, 1.12)) * (1 + Math.min(2.1, run.t / 390)) * (hasMutator('surge') ? 1.3 : 1)),
    dmg: Math.min(opts.dmgCap || 1e9, Math.round(d.dmg * (type === 'boss' ? (1 + Math.min(1.6, run.t / 600)) : (1 + Math.min(4.6, run.t / 330))) * (run.overdrive ? 1.45 : 1) * (opts.dmgMul || 1))),
    xp: Math.round(d.xp * (1 + (run.tier - 1) * 0.05)), // bigger/dangerous + later sectors drop much more XP
    color: opts.color || d.color,
    name: opts.name || null, icon: opts.icon || null, shield: (d.shield||0) * bigScale, maxShield:(d.shield||0)*bigScale, dashCd: rr(1.5,3), dashT:0, summonCd: rr(3,5),
    flash: 0, kbx: 0, kby: 0, touchCd: 0, shootCd: rr(1.2, 2.6), orbitCd: 0, wob: rr(0, TAU), atkCd: rr(2.5, 5), chargeT: 0, chargeX: 0, chargeY: 0, laserT: 0, laserWarnT: 0, laserA: 0, stunT: 0,
    phaseT: 0, dead: false, spiralA: rr(0, TAU), beamCd: 0, mirrorCd: 4, zoneCd: 3, enrageAnnounced: false,
    abCd: rr(2.8, 6.5), abWarn: 0, abBoostT: 0, encircleT: 0,
    dodgeCd: rr(0.4, 1.4), flankSide: enemyId % 2 ? 1 : -1, dashChain: 0, apex: false,
  };
  // Lap 2+: apex variants replace plain repeats — crowned, faster, smarter
  // (predictive + dodging), tougher, worth double XP. Previous-lap fodder
  // phases out via pickType; what remains comes back apex.
  const lapNow = Math.floor((run.tier - 1) / TIERS.length);
  if (opts.apex || (lapNow >= 1 && type !== 'boss' && type !== 'elite' && type !== 'goblin' &&
      rand() < Math.min(0.5, 0.20 + lapNow * 0.12))) {
    e.apex = true; e.hp *= 1.85; e.maxHp *= 1.85;
    e.speed = Math.min((d.speedCap || 660) + 70, e.speed * 1.18);
    e.dmg = Math.round(e.dmg * 1.35); e.xp *= 2; e.r *= 1.08;
    e.shield = Math.max(e.shield, e.maxHp * 0.12); e.maxShield = Math.max(e.maxShield, e.shield);
  }
  enemies.push(e);
  return e;
}
function spawnPos() {
  // Spawn just outside the wide camera rectangle, so the horde arrives
  // promptly instead of trickling in from far offscreen.
  const a = rr(0, TAU), ca = Math.cos(a), sa = Math.sin(a);
  const hw = W / VIEW_SCALE / 2 * 0.74 + 60, hh = H / VIEW_SCALE / 2 * 0.74 + 60; // spawn inside wide view edges, visible approaching
  const d = Math.min(Math.abs(ca) > 0.01 ? hw / Math.abs(ca) : 1e9,
                     Math.abs(sa) > 0.01 ? hh / Math.abs(sa) : 1e9);
  return {
    x: clamp(player.x + ca * d, 30, WORLD_W - 30),
    y: clamp(player.y + sa * d, 30, WORLD_H - 30),
  };
}
// Sector/lap roster: every type has an intro sector and a fade-out sector.
// Basics disappear as quality types arrive; by Sector 10 only apex-grade
// specials remain. Lap 2+ shifts the window forward (old types gone sooner)
// and spawnEnemy upgrades survivors to apex variants.
const ENEMY_WINDOW = {
  //          intro fade  base weight
  chaser:   [1, 5, 34], speeder: [1, 6, 20], dasher: [1, 9, 14],
  mini:     [1, 7, 8],  tank: [2, 10, 9],   splitter: [2, 8, 11],
  shooter:  [2, 9, 10], worm: [3, 9, 9],    warden: [2, 9, 7],
  wraith:   [3, 11, 10], beetle: [3, 10, 10], summoner: [3, 11, 6],
  phalanx:  [2, 10, 7], sniper: [2, 11, 7], burrower: [4, 11, 8],
  healer:   [4, 11, 6],
  stinger:  [2, 9, 16], weaver: [3, 11, 13], bulwark: [4, 12, 8],
  hexer:    [5, 99, 11], raider: [6, 99, 14], mirage: [7, 99, 11],
  pikeman:  [8, 99, 11], reaver: [9, 99, 13], dreadnought: [10, 99, 1.6],
  voidmantis:[5, 99, 9], prismgolem:[7, 99, 5], chronowisp:[8, 99, 8],
  gravemaw: [9, 99, 4.5], starserpent:[10, 99, 6],
};
function pickType() {
  const sector = run.tier;                       // 1,2,3... across laps
  const lap = Math.floor((sector - 1) / TIERS.length);
  const roster = tierDef(run.t).roster || [];
  const pool = [];
  for (const [type, [intro, fade, base]] of Object.entries(ENEMY_WINDOW)) {
    // Lap pressure: window slides earlier, basics vanish, quality stays.
    const fadeAt = fade - lap * 2;
    if (sector < intro || sector > fadeAt) continue;
    // Ramp in over the first sector, fade out over the last two.
    const rampIn = Math.min(1, 0.45 + (sector - intro) * 0.55);
    const fadeOut = sector > fadeAt - 2 ? Math.max(0.12, (fadeAt - sector + 1) / 3) : 1;
    let w = base * rampIn * fadeOut;
    if (roster.includes(type)) w += 34;          // sector signature types dominate
    if (lap >= 1 && ['reaver','raider','hexer','mirage','pikeman','dreadnought','stinger','weaver'].includes(type)) w *= 1.5;
    if (w > 0.2) pool.push([type, w]);
  }
  if (!pool.length) return 'reaver';
  let total = 0; for (const [, w] of pool) total += w;
  let roll = rand() * total;
  for (const [type, w] of pool) { roll -= w; if (roll <= 0) return type; }
  return pool[pool.length - 1][0];
}

function director(dt) {
  // Tier ups
  const newTier = sectorOf(run.t);
  if (newTier > run.tier) {
    run.tier = newTier;
    const def = tierDef(run.t);
    toast('Sector ' + newTier + ' — ' + def.name, def.accent);
    addCoins(75 + newTier * 35, 'sector'); subtoast(def.theme + '  •  +' + (75 + newTier * 35) + ' coins');
    run.mutator = MUTATORS[(newTier - 2) % MUTATORS.length];
    run.mutator2 = newTier >= 6 ? MUTATORS[(newTier + 1) % MUTATORS.length] : null;
    if (run.mutator2 && run.mutator2.id === run.mutator.id) run.mutator2 = MUTATORS[(newTier + 3) % MUTATORS.length];
    subtoast(run.mutator.name + (run.mutator2 ? ' + ' + run.mutator2.name : '') + ' — ' + run.mutator.desc);
    if (run.mutator.id === 'goblin') { const gp = spawnPos(); run.goblin = spawnEnemy('goblin', gp.x, gp.y); }
    if (run.mutator.id === 'shrine' && !run.shrine) { const sp = spawnPos();
      run.shrine = { x: sp.x, y: sp.y, kind: SHRINE_KINDS[run.shrineCount++ % SHRINE_KINDS.length], life: 55 }; }
    if (run.mutator.id === 'swarm') for (let i = 0; i < 3; i++) { const ep = spawnPos();
      spawnEnemy('elite', ep.x, ep.y, { name: ELITE_NAMES[(run.eliteCount + i) % ELITE_NAMES.length], hpMul: 0.7 }); }
    if (run.mutator.id === 'rush') run.bossAt = Math.min(run.bossAt, run.t + 45);
    AudioSys.boss(); AudioSys.horn();
    rings.push({ x: player.x, y: player.y, r: 10, maxR: 520, life: 0.7, color: def.accent });
    shake = Math.max(shake, 6);
  }
  run.spawnCd -= dt;
  const bossActive = run.boss && !run.boss.dead;
  const interval = Math.max(0.26, 1.15 - run.t * 0.0016 - run.tier * 0.035);
  // Crowd size grows with sector/lap: dense horde is the soul, anti-overlap
  // separation keeps silhouettes readable. 135 early -> ~205 deep/late.
  const crowdCap = Math.min(205, 128 + run.tier * 7);
  // Sealed boss arena: the horde is kept OUT — no director spawns during
  // the duel (boss-summoned adds are the only company allowed in).
  if (run.spawnCd <= 0 && enemies.length < crowdCap && !run.arena) {
    run.spawnCd = interval;
    const batch = Math.min(11, 3 + Math.floor(run.t / 55) + Math.floor(run.tier / 2));
    for (let i = 0; i < batch; i++) { const p = spawnPos(); spawnEnemy(pickType(), p.x, p.y); }
    if (run.t > 65 && rand() < 0.07 && !bossActive) {
      const n = 12, a0 = rr(0, TAU);
      for (let i = 0; i < n; i++) {
        const a = a0 + i / n * TAU;
        spawnEnemy(run.tier >= 2 && i % 2 ? 'stinger' : 'speeder', clamp(player.x + Math.cos(a) * 2150, 30, WORLD_W - 30),
                               clamp(player.y + Math.sin(a) * 2150, 30, WORLD_H - 30));
      }
      toast('AMBUSH', '#ff6b81');
    }
  }
  if (run.t >= run.eliteAt && !run.arena) {
    run.eliteAt += 75;
    run.eliteCount++;
    const p = spawnPos();
    const name = ELITE_NAMES[(run.eliteCount - 1) % ELITE_NAMES.length];
    const hunt = spawnEnemy('elite', p.x, p.y, { name, hpMul: run.eliteCount === 1 ? 0.45 : 1 + (run.eliteCount - 1) * 0.5 });
    hunt.hunt = true; run.huntElite = hunt; // ELITE HUNT: marked, guaranteed spell orb
    toast('🎯 ELITE HUNT — ' + name, '#e84393');
    subtoast('Kill it: guaranteed spell orb + 100 coins');
    say(enemies[enemies.length - 1], TAUNTS[Math.floor(rand() * TAUNTS.length)], 2.8);
    AudioSys.boss();
  }
  if (!bossActive && run.bossAt - run.t <= 3 && run.bossAt - run.t > 0 && run.bossWarnedFor !== run.bossAt) {
    run.bossWarnedFor = run.bossAt;
    toast('⚠ SOMETHING HUGE APPROACHES ⚠', '#ff2d40'); AudioSys.horn(); shake = Math.max(shake, 8);
  }
  if (run.t >= run.bossAt && !bossActive) {
    run.bossAt += BOSS_EVERY;
    run.bossCount++;
    const def = BOSSES[(run.bossCount - 1) % BOSSES.length];
    const lap = Math.floor((run.bossCount - 1) / BOSSES.length);
    const p = spawnPos();
    // Our way: the ring SEALS. Arena centred between hero and boss spawn,
    // horde cleared out and kept out; hero vs boss duel with the
    // stalk -> approach -> attack -> retreat cycle inside the ring.
    const ba = Math.atan2(p.y - player.y, p.x - player.x);
    const arenaR = 1020;
    const arenaC = { x: clamp(player.x + Math.cos(ba) * 270, arenaR * 0.72, WORLD_W - arenaR * 0.72),
                     y: clamp(player.y + Math.sin(ba) * 270, arenaR * 0.72, WORLD_H - arenaR * 0.72) };
    run.arena = { x: arenaC.x, y: arenaC.y, r: arenaR + 160, targetR: arenaR };
    const bossPos = { x: clamp(arenaC.x + Math.cos(ba) * 540, 80, WORLD_W - 80),
                      y: clamp(arenaC.y + Math.sin(ba) * 540, 80, WORLD_H - 80) };
    // Clear the horde out of the duel (banished, no rewards) — boss only.
    for (const e of enemies) if (!e.dead && e.type !== 'boss') {
      addParticles(e.x, e.y, e.color, 6, 220, 0.45, 3.5); e.dead = true; }
    ebullets = [];
    rings.push({ x: arenaC.x, y: arenaC.y, r: 20, maxR: arenaR, life: 1.0, color: '#ffd166' });
    rings.push({ x: bossPos.x, y: bossPos.y, r: 20, maxR: 720, life: 0.9, color: '#ff2d40' });
    rings.push({ x: bossPos.x, y: bossPos.y, r: 10, maxR: 420, life: 0.7, color: '#ffd166' });
    addParticles(bossPos.x, bossPos.y, def.color, 90, 520, 0.9, 5);
    subtoast('THE RING SEALS — duel the boss');
    run.boss = spawnEnemy('boss', bossPos.x, bossPos.y, {
      name: def.name + (lap ? ' ' + ['II', 'III', 'IV', 'V'][Math.min(lap - 1, 3)] : ''), icon: def.icon, color: def.color,
      kind: def.kind, title: def.title, r: def.r, speedMul: def.speedMul,
      // Flattened + hard-capped HP growth (was compounding boss# x lap x
      // level x DPS x time x tier, so HP ballooned every boss). Now each
      // factor is small and capped; total growth stays readable.
      hpMul: def.hpMul * 2 // boss HP x2
        * (1 + Math.min(0.65, (run.bossCount - 1) * 0.06))          // +6%/boss, cap +65%
        * (1 + Math.min(0.30, lap * 0.15))                          // lap bonus, cap +30%
        * (1 + Math.min(0.20, player.level * 0.004))                // hero level, cap +20%
        * Math.min(1.45, 1 + Math.max(0, stats.dmg * stats.fireRate * stats.projectiles - 80) / 2200), // build DPS, cap x1.45
      dmgMul: def.dmgMul * 2 * 1.08 * (1 + (run.bossCount - 1) * 0.18) * (1 + lap * 0.25) * (1 + player.level * 0.007),
      dmgCap: Math.min(280, 116 + (run.bossCount - 1) * 18), // contact damage ceiling per boss number
    });
    subtoast(def.title + ' — ' + ({beam:'dodge the sweeping beam',charger:'bait the royal charge',spiral:'thread the spiral',slam:'leave every red circle',mirror:'destroy the mirrors',summoner:'close the portals by killing adds',gravity:'fight the pull, avoid thorn lines',eclipse:'stay in the light',blink:'it teleports — watch the afterimage',zigzag:'it never moves straight',orbit:'it strafes in circles',phase:'it phases through your fire'}[def.kind] || 'survive'));
    run.boss.bossNum = run.bossCount; run.bossPhase = 1; run.bossDamageTaken = 0; bossSay('spawn');
    $('boss-bar').classList.remove('hidden');
    $('boss-name').textContent = def.icon + ' ' + run.boss.name + ' ' + def.icon;
    $('objective').textContent = def.name;
    toast(def.icon + ' ' + def.name + ' ' + def.icon, '#ff6b81');
    AudioSys.boss();
    shake = Math.max(shake, 11);
  }
  // Sudden waves: warned ambush events
  if (!player.dead && run.t > 40 && !run.arena) {
    if (run.pendingWave) {
      run.pendingWave.t -= dt;
      if (run.pendingWave.t <= 0) {
        const kind = run.pendingWave.kind; run.pendingWave = null; run.waveCount++;
        const n = 16 + Math.min(16, run.tier * 2), a0 = rr(0, TAU);
        if (kind === 'ring') for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU;
          spawnEnemy(i % 4 === 0 ? (run.tier >= 6 ? 'raider' : 'dasher') : (run.tier >= 2 ? 'stinger' : 'speeder'),
            clamp(player.x + Math.cos(a) * 1180, 30, WORLD_W - 30),
            clamp(player.y + Math.sin(a) * 1180, 30, WORLD_H - 30)); }
        else if (kind === 'elites') for (let i = 0; i < 3; i++) { const ep = spawnPos();
          spawnEnemy('elite', ep.x, ep.y, { name: ELITE_NAMES[(run.eliteCount + i) % ELITE_NAMES.length], hpMul: 0.8 }); }
        else for (let i = 0; i < 12; i++) { const a = a0 + i / 12 * TAU;
          spawnEnemy(run.tier >= 5 && i % 2 ? 'hexer' : 'shooter', clamp(player.x + Math.cos(a) * 1980, 30, WORLD_W - 30),
                                clamp(player.y + Math.sin(a) * 1980, 30, WORLD_H - 30)); }
        shake = Math.max(shake, 8);
      }
    } else {
      run.waveCd -= dt;
      if (run.waveCd <= 0) {
        run.waveCd = rr(55, 80);
        const kinds = ['ring', 'elites', 'shooters'];
        run.pendingWave = { t: 2.2, kind: kinds[run.waveCount % kinds.length] };
        toast('⚠ INCOMING WAVE ⚠', '#ff4757');
        AudioSys.horn();
      }
    }
  }
  // Power-up drops
  run.powerCd -= dt;
  if (run.powerCd <= 0) {
    run.powerCd = rr(12, 18); // normal power-ups float in the void often; instant card ones are rare
    dropPowerup();
  }
  run.spellDropCd -= dt;
  if (run.spellDropCd <= 0) { run.spellDropCd = rr(34, 52); dropSpell(); }
  // RISK SHRINES: periodic risk/reward altars (not during boss duel)
  if (!run.arena && !player.dead) {
    if (run.shrine) {
      run.shrine.life -= dt;
      if (run.shrine.life <= 0) { run.shrine = null; run.shrineCd = rr(90, 140); }
    } else {
      run.shrineCd -= dt;
      if (run.shrineCd <= 0) {
        const sp = spawnPos();
        const kind = SHRINE_KINDS[run.shrineCount++ % SHRINE_KINDS.length];
        run.shrine = { x: sp.x, y: sp.y, kind, life: 55 };
        toast('⛩ ' + kind.name + ' APPEARED', kind.color);
        subtoast(kind.desc);
        AudioSys.horn();
      }
    }
    // ARENA EVENTS: meteor shower / gold rush, alternating
    run.eventCd -= dt;
    if (run.eventCd <= 0) {
      run.eventCd = rr(115, 160);
      run.eventCount++;
      if (run.eventCount % 2 === 1) {
        run.meteorEventT = 6; run.meteorEventCd = 0;
        toast('☄ METEOR SHOWER — MOVE!', '#fb923c');
        subtoast('Meteors hurt everyone. Bait them into the horde.');
        AudioSys.horn(); shake = Math.max(shake, 8);
      } else {
        run.goldRushT = 30;
        for (let i = 0; i < 3; i++) { const gp = spawnPos(); spawnEnemy('goblin', gp.x, gp.y); }
        toast('🪙 GOLD RUSH — 3x COINS 30s', '#ffd166');
        subtoast('Loot goblins loose — catch them!');
        AudioSys.coin();
      }
    }
  }
  // VOID CHEST: very rare world spawn (first at 3-6 min, then every 5-9 min).
  // Timer pauses during a sealed boss duel so it never spawns unreachable.
  if (!run.arena && !player.dead) {
    run.chestCd -= dt;
    if (run.chestCd <= 0) {
      run.chestCd = rr(300, 540);
      if (!powerups.some(p => p.type === 'chest')) spawnVoidChest();
    }
  }
}
function dropPowerup(x, y, forcedType) {
  let type = forcedType;
  if (!type) {
    const types = Object.keys(POWERUPS).filter(id => id !== 'chest' && powerUnlocked(id)); // chest = dedicated very-rare spawn only
    const hurt = player.hp < stats.maxHp * 0.45;
    const weight = t => POWERUPS[t].w * (hurt && t === 'heart' ? 3.2 : 1);
    let total = 0; for (const t of types) total += weight(t);
    let roll = rand() * total; type = types[0];
    for (const t of types) { roll -= weight(t); if (roll <= 0) { type = t; break; } }
  }
  const a = rr(0, TAU), d = rr(240, 720); // close enough to spot floating in the void
  powerups.push({
    type,
    x: x !== undefined ? x : clamp(player.x + Math.cos(a) * d, 40, WORLD_W - 40),
    y: y !== undefined ? y : clamp(player.y + Math.sin(a) * d, 40, WORLD_H - 40),
    t: rr(0, TAU), life: 45, // floats in the void long enough to go grab it
  });
}
function spawnVoidChest(x, y) {
  const a = rr(0, TAU), d = rr(520, 1150);
  const cx = x !== undefined ? x : clamp(player.x + Math.cos(a) * d, 60, WORLD_W - 60);
  const cy = y !== undefined ? y : clamp(player.y + Math.sin(a) * d, 60, WORLD_H - 60);
  powerups.push({ type: 'chest', x: cx, y: cy, t: rr(0, TAU), life: 60 });
  rings.push({ x: cx, y: cy, r: 12, maxR: 300, life: 0.9, color: '#ffd166' });
  addParticles(cx, cy, '#ffd166', 46, 320, 0.8, 4);
  toast('▣ A VOID CHEST HAS APPEARED ▣', '#ffd166');
  subtoast('Very rare — open it for 10 card picks');
  AudioSys.powerup();
}
function dropSpell(x, y, forced) {
  // Only spells that can still be learned/levelled ever drop — a maxed spell
  // (or a new spell with a full 5-spell build) never pops up again.
  const ids = Object.keys(SPELLS).filter(id => {
    const owned = run.spells[id];
    return owned ? owned.lvl < 5 : Object.keys(run.spells).length < MAX_SPELLS;
  });
  if (!forced && !ids.length) { dropPowerup(x, y); return; }
  const id = forced || ids[Math.floor(rand() * ids.length)];
  const a = rr(0, TAU), d = rr(300, 900);
  spellPickups.push({ spell: id,
    x: x !== undefined ? x : clamp(player.x + Math.cos(a) * d, 40, WORLD_W - 40),
    y: y !== undefined ? y : clamp(player.y + Math.sin(a) * d, 40, WORLD_H - 40),
    t: rr(0, TAU), life: 34 });
}
function grantSpell(id, silent) {
  const def = SPELLS[id]; if (!def) return false;
  const owned = run.spells[id];
  if (owned && owned.lvl < 5) {
    owned.lvl++; owned.cd = Math.min(owned.cd, 0.4);
    if (!silent) { toast(def.icon + ' ' + (owned.lvl >= 5 ? def.evo : def.name + ' LV ' + owned.lvl), def.color);
      if (owned.lvl >= 5) subtoast('SPELL EVOLVED — ' + def.evo); }
    return true;
  }
  if (!owned && Object.keys(run.spells).length < MAX_SPELLS) {
    run.spells[id] = { lvl: 1, cd: 0.5 };
    if (!silent) toast(def.icon + ' SPELL LEARNED — ' + def.name, def.color);
    return true;
  }
  // Full build / maxed: cast it now at full power + coins, never a dead pickup.
  castSpell(id, 5);
  addCoins(80, 'chest');
  if (!silent) toast(def.icon + ' ' + def.evo + ' UNLEASHED +80', def.color);
  return false;
}

function castSpell(id, lvl) {
  const def = SPELLS[id], evo = lvl >= 5, mul = 1 + (lvl - 1) * 0.55;
  const base = effDmg();
  if (id === 'fireball') {
    const n = 3 + lvl + (evo ? 5 : 0);
    for (let i = 0; i < n; i++) { const t = nearestEnemy(player.x, player.y, 980);
      const a = t ? Math.atan2(t.y - player.y, t.x - player.x) + rr(-0.55, 0.55) : rr(0, TAU);
      bullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, life: 1.7,
        pierce: 0, hit: [], dmg: base * 2.4 * mul, mega: true, hue: 0.08, spell:'fire', splash: 92 + lvl * 14 }); }
    AudioSys.nova();
  } else if (id === 'frostnova') {
    const R = 240 + lvl * 45 + (evo ? 140 : 0);
    rings.push({ x: player.x, y: player.y, r: 14, maxR: R, life: 0.6, color: def.color });
    rings.push({ x: player.x, y: player.y, r: 10, maxR: R * 0.65, life: 0.5, color: '#ffffff' });
    for (const e of enemies) if (!e.dead && dist2(player.x, player.y, e.x, e.y) < (R + e.r) ** 2) {
      e.stunT = Math.max(e.stunT, e.type === 'boss' ? 0.5 : 1 + lvl * 0.35);
      damageEnemy(e, base * 2.8 * mul, 0, 0); }
    AudioSys.freezeSnd();
  } else if (id === 'lightning') {
    let from = { x: player.x, y: player.y }; const hit = new Set();
    const chains = 5 + lvl * 2 + (evo ? 8 : 0);
    for (let i = 0; i < chains; i++) { let best = null, bd = 460 * 460;
      for (const e of enemies) { if (e.dead || hit.has(e.id)) continue;
        const d = dist2(from.x, from.y, e.x, e.y); if (d < bd) { bd = d; best = e; } }
      if (!best) break;
      hit.add(best.id); zaps.push({ x1: from.x, y1: from.y, x2: best.x, y2: best.y, life: 0.22 });
      damageEnemy(best, base * 3 * mul, 0, 0); from = best; }
    if (hit.size) AudioSys.zap();
  } else if (id === 'missiles') {
    const n = 4 + lvl * 2 + (evo ? 8 : 0);
    for (let i = 0; i < n; i++) { const a = rr(0, TAU);
      bullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, life: 2.4,
        pierce: evo ? 1 : 0, hit: [], dmg: base * 1.7 * mul, mega: false, hue: 0.75, spell:'arcane', homing: 5.2 }); }
    AudioSys.powerup();
  } else if (id === 'poison') {
    const t = nearestEnemy(player.x, player.y, 900);
    poisonClouds.push({ x: t ? t.x : player.x, y: t ? t.y : player.y,
      r: 150 + lvl * 28 + (evo ? 90 : 0), t: 4 + lvl * 0.7, dps: base * 1.5 * mul });
    if (evo) poisonClouds.push({ x: player.x, y: player.y, r: 190, t: 5, dps: base * 1.5 * mul });
    AudioSys.nova();
  } else if (id === 'holylance') {
    const t = nearestEnemy(player.x, player.y, 1100);
    const a0 = t ? Math.atan2(t.y - player.y, t.x - player.x) : player.angle;
    const lances = evo ? 3 : lvl >= 3 ? 2 : 1;
    for (let li = 0; li < lances; li++) { const a = a0 + (li - (lances - 1) / 2) * 0.22;
      const lx = Math.cos(a), ly = Math.sin(a);
      lanceFx.push({ x: player.x, y: player.y, angle: a, len: 980, life: 0.32, color: def.color });
      for (const e of enemies) { if (e.dead) continue;
        const ex = e.x - player.x, ey = e.y - player.y, along = ex * lx + ey * ly;
        if (along > 0 && along < 980 && Math.abs(ex * -ly + ey * lx) < e.r + 30 + lvl * 5)
          damageEnemy(e, base * 7 * mul, lx * 260, ly * 260); } }
    AudioSys.zap(); shake = Math.max(shake, 5);
  } else if (id === 'meteor') {
    const n = 2 + lvl + (evo ? 5 : 0);
    for (let i = 0; i < n; i++) { const t = nearestEnemy(player.x + rr(-500,500), player.y + rr(-380,380), 700);
      const mx = t ? t.x + rr(-60,60) : player.x + rr(-520,520), my = t ? t.y + rr(-60,60) : player.y + rr(-380,380);
      telegraphs.push({ kind:'meteor', x:mx, y:my, r:105 + lvl * 12, t:0.6 + i * 0.09, max:0.6 + i * 0.09,
        dmg: base * 2.7 * mul + 40, color:'#fb923c' }); }
  } else if (id === 'shadow') {
    const n = 10 + lvl * 4 + (evo ? 18 : 0), a0 = rr(0, TAU);
    for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU;
      bullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 780, vy: Math.sin(a) * 780, life: 0.85,
        pierce: 2 + lvl, hit: [], dmg: base * 1.9 * mul, mega: false, hue: 0.8, spell:'shadow' }); }
    AudioSys.dash();
  } else if (id === 'radial') {
    const n = 16 + lvl * 6 + (evo ? 24 : 0), a0 = rr(0, TAU);
    for (let ring = 0; ring < (evo ? 2 : 1); ring++)
      for (let i = 0; i < n; i++) { const a = a0 + ring * 0.16 + i / n * TAU;
        bullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 880, vy: Math.sin(a) * 880, life: 1.25,
          pierce: 1 + lvl, hit: [], dmg: base * 1.65 * mul, mega: evo, hue: 0.12, spell:'radial' }); }
    rings.push({ x: player.x, y: player.y, r: 14, maxR: 520 + lvl * 70, life: 0.55, color: def.color });
    AudioSys.nova(); shake = Math.max(shake, 6);
  } else if (id === 'spiralnova') {
    const arms = 3 + Math.floor(lvl / 2) + (evo ? 3 : 0), per = 9 + lvl * 3;
    for (let arm = 0; arm < arms; arm++) for (let i = 0; i < per; i++) {
      const a = arm / arms * TAU + i * 0.34, sp = 560 + i * 34;
      bullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.55,
        pierce: 1 + Math.floor(lvl / 2), hit: [], dmg: base * 1.05 * mul, mega: false, hue: 0.52, spell:'spiral', curve: evo ? 1.5 : 1.05 }); }
    AudioSys.dash();
  } else if (id === 'crossfire') {
    const t = nearestEnemy(player.x, player.y, 1500);
    const a0 = t ? Math.atan2(t.y - player.y, t.x - player.x) : player.angle;
    const dirs = evo ? 8 : 4, per = 5 + lvl * 2;
    for (let dI = 0; dI < dirs; dI++) for (let i = 0; i < per; i++) {
      const a = a0 + dI / dirs * TAU + (i - (per - 1) / 2) * 0.055;
      bullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 980, vy: Math.sin(a) * 980, life: 1.15,
        pierce: 2 + lvl, hit: [], dmg: base * 1.8 * mul, mega: false, hue: 0.95, spell:'cross' }); }
    AudioSys.zap();
  } else if (id === 'bonknova') { // ULTIMATE knockback, radial from hero centre
    const R = 520 + lvl * 60 + (evo ? 160 : 0);
    rings.push({ x: player.x, y: player.y, r: 16, maxR: R, life: 0.7, color: def.color });
    rings.push({ x: player.x, y: player.y, r: 10, maxR: R * 0.62, life: 0.55, color: '#ffffff' });
    addParticles(player.x, player.y, '#ffd166', evo ? 110 : 70, 620, 0.8, 5);
    for (const e of [...enemies]) {
      if (e.dead || dist2(player.x, player.y, e.x, e.y) > (R + e.r) ** 2) continue;
      const a = Math.atan2(e.y - player.y, e.x - player.x);
      e.stunT = Math.max(e.stunT || 0, e.type === 'boss' ? 0.4 : 0.7);
      damageEnemy(e, base * 9 * mul + 120, Math.cos(a) * 2100, Math.sin(a) * 2100);
    }
    ebullets = []; // the blast clears enemy fire too
    AudioSys.bonk(); AudioSys.nova(); shake = Math.max(shake, 15);
    toast('🔨 BONK NOVA!', def.color);
  } else if (id === 'bullethalo') {
    run.haloT = 3.2 + lvl * 0.55 + (evo ? 1.4 : 0); run.haloLvl = lvl;
    toast('BULLET HALO ACTIVE', def.color); AudioSys.powerup();
  }
  addParticles(player.x, player.y, def.color, evo ? 42 : 20, 300, 0.55, 4);
}

function updateSpells(dt) {
  if (!run.spells || player.dead) return;
  for (const id of Object.keys(run.spells)) {
    const sp = run.spells[id];
    sp.cd -= dt;
    if (sp.cd <= 0) {
      const def = SPELLS[id];
      // BONK NOVA: 10s at LV1, -0.5s per level, minimum 8s at LV5.
      sp.cd = id === 'bonknova' ? Math.max(8, 10 - (sp.lvl - 1) * 0.5)
        : def.cd * (sp.lvl >= 5 ? 0.72 : 1 - (sp.lvl - 1) * 0.06);
      castSpell(id, sp.lvl);
    }
  }
  if (run.haloT > 0 && !player.dead) {
    run.haloT -= dt; run.haloAngle += dt * 3.4;
    const lvl = run.haloLvl || 1, n = 6 + lvl * 2 + (lvl >= 5 ? 4 : 0), R = 128 + lvl * 14;
    run.haloCd = (run.haloCd || 0) - dt;
    if (run.haloCd <= 0) { run.haloCd = 0.62;
      for (let i = 0; i < n; i++) { const a = run.haloAngle + i / n * TAU;
        const hx = player.x + Math.cos(a) * R, hy = player.y + Math.sin(a) * R;
        gridNear(hx, hy, 90, e => { if (!e.dead && e.orbitCd <= run.t && dist2(hx, hy, e.x, e.y) < (e.r + 24) ** 2) {
          e.orbitCd = run.t + 0.75; damageEnemy(e, effDmg() * (0.62 + lvl * 0.2), Math.cos(a) * 260, Math.sin(a) * 260); } }); } }
  }
  for (const c of poisonClouds) {
    c.t -= dt;
    for (const e of enemies) if (!e.dead && dist2(e.x, e.y, c.x, c.y) < (c.r + e.r) ** 2) {
      e.stunT = Math.max(e.stunT, 0.12); damageEnemy(e, c.dps * dt, 0, 0); }
    if (Math.random() < 0.6) addParticles(c.x + rr(-c.r, c.r) * 0.8, c.y + rr(-c.r, c.r) * 0.6, '#84cc16', 1, 45, 0.8, 5);
  }
  compact(poisonClouds, c => c.t > 0);
  for (const l of lanceFx) l.life -= dt;
  compact(lanceFx, l => l.life > 0);
  for (const p of spellPickups) {
    p.t += dt * 3; p.life -= dt;
    if (!player.dead && dist2(p.x, p.y, player.x, player.y) < (player.r + 34) ** 2) {
      p.got = true; grantSpell(p.spell); AudioSys.powerup();
      rings.push({ x: p.x, y: p.y, r: 8, maxR: 150, life: 0.5, color: SPELLS[p.spell].color });
    }
  }
  compact(spellPickups, p => !p.got && p.life > 0);
}

// ---------------- Enemy abilities: pressure, fairly telegraphed ----------------
// Every ability warns for 0.55s (enemy crouches, "!" + shrinking ring) before
// it fires. Max 5 concurrent warnings. Dash escapes slow/pull/latch.
// Challenging pressure, no zones/big circles: only some enemies throw
// projectiles; the rest charge, encircle, shield, heal or steal.
const AB_RANGE = { mini:300, goblin:620, sniper:1150, shooter:820, summoner:860,
  healer:820, phalanx:760, warden:760, tank:680, elite:900,
  stinger:720, weaver:760, bulwark:640, hexer:820, raider:780,
  mirage:760, pikeman:820, reaver:860, dreadnought:900, voidmantis:820, prismgolem:860, chronowisp:840, gravemaw:780, starserpent:900 };
const AB_CD = { mini:4.2, chaser:6.5, speeder:5.5, dasher:6, goblin:8, elite:8.5,
  stinger:4.4, weaver:5.2, bulwark:6.4, hexer:5.6, raider:5.0,
  mirage:6.0, pikeman:5.4, reaver:6.8, dreadnought:7.5, voidmantis:5.2, prismgolem:6.6, chronowisp:6.2, gravemaw:7.0, starserpent:6.4 };
function spawnEncircle(n, type, radius) {
  const a0 = rr(0, TAU);
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * TAU;
    spawnEnemy(type, clamp(player.x + Math.cos(a) * radius, 40, WORLD_W - 40),
                     clamp(player.y + Math.sin(a) * radius, 40, WORLD_H - 40));
  }
}
// Only SOME enemies throw things, each with its own pixel throwable:
// shooter/sniper = bullets, worm/summoner = bottles, tank/burrower = shoes,
// goblin = racket. Everyone else is melee / charge / support. No zones.
function throwProjectile(e, speed, dmg, color, size, spread, kind) {
  const a = Math.atan2(player.y - e.y, player.x - e.x) + (spread || 0);
  pushEBullet({ x:e.x, y:e.y - 10, vx:Math.cos(a) * speed, vy:Math.sin(a) * speed,
    life:3.4, dmg:Math.round(dmg), color, r:size || 9, thrown:true, kind:kind || 'bullet' });
  addParticles(e.x, e.y - 14, color, 8, 160, 0.3, 3.4);
}
// Pixel throwables, drawn tumbling: bottle / shoe / racket / bullet.
function drawThrowable(b) {
  const kind = b.kind || 'bullet';
  const ang = Math.atan2(b.vy, b.vx);
  ctx.save(); ctx.translate(b.x, b.y);
  if (kind !== 'bullet') ctx.scale(1.4, 1.4);
  if (kind === 'bullet') {
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(255,209,102,0.35)'; ctx.fillRect(-26, -3, 18, 6); // tracer
    ctx.fillStyle = '#ffd166'; ctx.fillRect(-10, -4, 14, 8);
    ctx.fillStyle = '#fff7d6'; ctx.fillRect(4, -3, 7, 6);
    ctx.fillStyle = '#b45309'; ctx.fillRect(-13, -4, 4, 8);
  } else if (kind === 'bottle') {
    ctx.rotate(ang + globalT * 7);
    ctx.fillStyle = b.color || '#22c55e';
    ctx.fillRect(-7, -13, 14, 22);            // body
    ctx.fillRect(-4, -20, 8, 8);              // neck
    ctx.fillStyle = '#d6a35c'; ctx.fillRect(-4, -24, 8, 5); // cork
    ctx.fillStyle = '#fef9c3'; ctx.fillRect(-7, -4, 14, 8); // label
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(-5, -11, 3, 16); // shine
    ctx.fillStyle = '#14532d'; ctx.fillRect(-7, 6, 14, 3);
  } else if (kind === 'shoe') {
    ctx.rotate(ang + globalT * 9);
    ctx.fillStyle = b.color || '#f4842c';
    ctx.fillRect(-16, -8, 24, 10);            // upper
    ctx.fillRect(4, -4, 13, 6);               // toe
    ctx.fillRect(-16, -14, 9, 7);             // heel/ankle
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-17, 2, 35, 5); // sole
    ctx.fillStyle = '#1f2937'; ctx.fillRect(-17, 7, 35, 3);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-6, -11, 3, 5); ctx.fillRect(0, -10, 3, 5); // laces
  } else if (kind === 'racket') {
    ctx.rotate(ang + globalT * 11);
    ctx.strokeStyle = b.color || '#38bdf8'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(6, 0, 17, 13, 0, 0, TAU); ctx.stroke(); // frame
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.6;
    for (const o of [-8, -3, 2, 7, 12]) { ctx.beginPath(); ctx.moveTo(6 + o, -11); ctx.lineTo(6 + o, 11); ctx.stroke(); }
    for (const o of [-7, -2, 3, 8]) { ctx.beginPath(); ctx.moveTo(-9, o); ctx.lineTo(21, o); ctx.stroke(); }
    ctx.fillStyle = '#92400e'; ctx.fillRect(-24, -3, 15, 6); // handle
    ctx.fillStyle = '#451a03'; ctx.fillRect(-24, -3, 4, 6);
  }
  ctx.restore();
}
function fireEnemyAbility(e) {
  const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
  const ux = dx / d, uy = dy / d;
  e.abCd = (AB_CD[e.type] || 7) * rr(0.85, 1.25);
  switch (e.type) {
    case 'chaser': { // PACK SURGE: nearby pack encircles + surges
      let n = 0;
      for (const o of enemies) if (!o.dead && o.type !== 'boss' && dist2(o.x, o.y, e.x, e.y) < 360 * 360) {
        o.abBoostT = 2.4; o.encircleT = 2.4; n++;
      }
      rings.push({ x:e.x, y:e.y, r:10, maxR:200, life:0.45, color:e.color });
      if (n >= 4) subtoast('PACK SURGE — they are circling you');
      break; }
    case 'speeder': // SWOOP: telegraphed dive through the hero
      telegraphs.push({ kind:'chargepath', x:e.x, y:e.y, angle:Math.atan2(dy, dx), len:640, w:44, t:0.4, max:0.4, color:e.color });
      e.chargeT = 0.4; e.chargeX = ux; e.chargeY = uy;
      break;
    case 'dasher': { // FEINT: blink sideways, then charge from the new angle
      addParticles(e.x, e.y, e.color, 24, 280, 0.4, 4);
      const side = e.id % 2 ? 1 : -1;
      e.x = clamp(e.x - uy * side * 230, 40, WORLD_W - 40);
      e.y = clamp(e.y + ux * side * 230, 40, WORLD_H - 40);
      const a = Math.atan2(player.y - e.y, player.x - e.x);
      telegraphs.push({ kind:'chargepath', x:e.x, y:e.y, angle:a, len:620, w:e.r * 1.6, t:0.45, max:0.45, color:e.color });
      e.chargeT = 0.45; e.chargeX = Math.cos(a); e.chargeY = Math.sin(a);
      break; }
    case 'tank': // BOULDER THROW: one big slow rock at the hero
      throwProjectile(e, 255, e.dmg * 0.95, '#f4842c', 17, 0, 'shoe'); // tank hurls a shoe
      shake = Math.max(shake, 4);
      break;
    case 'warden': // AEGIS PULSE: ally shields + shove (no dome)
      for (const o of enemies) if (!o.dead && o !== e && dist2(o.x, o.y, e.x, e.y) < 420 * 420) {
        o.shield = Math.max(o.shield || 0, o.maxHp * 0.14); o.maxShield = Math.max(o.maxShield || 0, o.shield);
      }
      if (d < 330 && player.dashT <= 0) { player.vx -= ux * 560; player.vy -= uy * 560; }
      rings.push({ x:e.x, y:e.y, r:14, maxR:190, life:0.5, color:'#14b8a6' });
      break;
    case 'splitter': // SPIT: launch minis to encircle the hero
      spawnEncircle(3, 'mini', 300);
      addParticles(e.x, e.y, e.color, 30, 320, 0.45, 4.4);
      break;
    case 'mini': // LATCH: slows hero + drains Resonance (dash shakes it off)
      if (d < 330) { run.latchT = 1.5; run.resonance = Math.max(0, run.resonance - 9);
        subtoast('LATCHED — dash to shake it off'); }
      else e.abBoostT = 1.6;
      break;
    case 'shooter': // THROWN FAN: projectiles only, no zones
      for (const off of [-0.35, -0.17, 0, 0.17, 0.35]) {
        const a = Math.atan2(dy, dx) + off;
        pushEBullet({ x:e.x, y:e.y, vx:Math.cos(a) * 300, vy:Math.sin(a) * 300, life:3.2, kind:'bullet', color:'#ffd166',
          dmg:Math.round(15 * (1 + run.t / 420)) });
      }
      break;
    case 'summoner': // SUMMON + one thrown magic bolt
      throwProjectile(e, 300, 16 * (1 + run.t / 420), '#a78bfa', 11, 0, 'bottle'); // summoner throws a potion bottle
      if (!run.arena) spawnEncircle(2, 'mini', 360);
      break;
    case 'goblin': { // COIN SNATCH: steals run coins, flees faster
      const steal = Math.min(35, Math.max(0, run.coins));
      if (steal > 0) { addCoins(-steal, 'kills'); subtoast('GOBLIN SNATCHED ' + steal + ' COINS — catch it!'); }
      throwProjectile(e, 380, 17 * (1 + run.t / 420), '#38bdf8', 14, 0, 'racket'); // goblin throws a racket
      e.abBoostT = 3;
      break; }
    case 'elite': // COMMAND: roar buffs the horde, ring closes in
      for (const o of enemies) if (!o.dead && o !== e && o.type !== 'boss' && dist2(o.x, o.y, e.x, e.y) < 620 * 620) {
        o.abBoostT = 3; o.encircleT = 3;
        o.shield = Math.max(o.shield || 0, o.maxHp * 0.10); o.maxShield = Math.max(o.maxShield || 0, o.shield);
      }
      if (!run.arena) spawnEncircle(4, 'mini', 420);
      rings.push({ x:e.x, y:e.y, r:16, maxR:320, life:0.6, color:'#d4af37' });
      subtoast((e.name || 'ELITE') + ' COMMANDS THE HORDE');
      AudioSys.horn(); shake = Math.max(shake, 8);
      break;
    case 'worm': // SLIME SPIT: thrown glob
      throwProjectile(e, 285, 15 * (1 + run.t / 420), '#22c55e', 11, 0, 'bottle'); // worm spits a slime bottle
      break;
    case 'wraith': { // DREAD: blink behind hero
      addParticles(e.x, e.y, e.color, 28, 300, 0.45, 4);
      e.x = clamp(player.x - ux * 235, 40, WORLD_W - 40);
      e.y = clamp(player.y - uy * 235, 40, WORLD_H - 40);
      e.vx = 0; e.vy = 0;
      break; }
    case 'beetle': // ROLL: barrels at the hero, fuse starts on arrival
      e.chargeT = 0.35; e.chargeX = ux; e.chargeY = uy;
      telegraphs.push({ kind:'chargepath', x:e.x, y:e.y, angle:Math.atan2(dy, dx), len:520, w:e.r * 1.7, t:0.35, max:0.35, color:e.color });
      break;
    case 'phalanx': // SHIELD WALL: shoves hero, guards allies (no zone)
      for (const o of enemies) if (!o.dead && o !== e && dist2(o.x, o.y, e.x, e.y) < 380 * 380) {
        o.shield = Math.max(o.shield || 0, o.maxHp * 0.12); o.maxShield = Math.max(o.maxShield || 0, o.shield);
      }
      if (d < 300 && player.dashT <= 0) { player.vx -= ux * 520; player.vy -= uy * 520; }
      break;
    case 'sniper': // THROWN BOLT: one fast, heavy projectile
      throwProjectile(e, 640, 30 * (1 + run.t / 430), '#e879f9', 8, 0, 'bullet'); // sniper bullet
      AudioSys.tone(880, 0.15, 'square', 0.03, 440);
      break;
    case 'burrower': // ROCK THROW: three rocks in a spread
      for (const off of [-0.22, 0, 0.22]) throwProjectile(e, 345, e.dmg * 0.55, '#ef4444', 13, off, 'shoe'); // burrower throws shoes
      break;
    case 'stinger': { // NEEDLE LUNGE: very fast predictive dive
      const lead = clamp(d / 900, 0, 0.4);
      const a = Math.atan2(player.y + player.vy * lead - e.y, player.x + player.vx * lead - e.x);
      telegraphs.push({ kind:'chargepath', x:e.x, y:e.y, angle:a, len:700, w:40, t:0.36, max:0.36, color:e.color });
      e.chargeT = 0.36; e.chargeX = Math.cos(a); e.chargeY = Math.sin(a);
      break; }
    case 'weaver': // SHOE WEAVE: strafing shoe throws, leads the hero
      for (const off of [-0.24, 0, 0.24]) throwProjectile(e, 430, 18 * (1 + run.t / 420), '#38bdf8', 12, off, 'shoe');
      e.abBoostT = 1.4; e.flankSide = -(e.flankSide || 1);
      break;
    case 'bulwark': { // AEGIS SLAM + shield refresh, guards the pack
      telegraphs.push({ kind:'slam', x:player.x, y:player.y, r:132, t:0.95, max:0.95, dmg:e.dmg, color:'#94a3b8' });
      e.shield = Math.max(e.shield || 0, e.maxShield * 0.7);
      for (const o of enemies) if (!o.dead && o !== e && dist2(o.x, o.y, e.x, e.y) < 400 * 400)
        o.shield = Math.max(o.shield || 0, o.maxHp * 0.12), o.maxShield = Math.max(o.maxShield || 0, o.shield);
      shake = Math.max(shake, 5);
      break; }
    case 'hexer': // HEX BOTTLES: three splitting potion bottles
      for (const off of [-0.3, 0, 0.3]) {
        const a = Math.atan2(dy, dx) + off;
        pushEBullet({ x:e.x, y:e.y - 12, vx:Math.cos(a) * 350, vy:Math.sin(a) * 350, life:3.2,
          dmg:Math.round(19 * (1 + run.t / 420)), color:'#c084fc', r:12, thrown:true, kind:'bottle', splitT:0.85 });
      }
      break;
    case 'raider': { // FLANK SLASH: blink to the hero's side, charge across
      addParticles(e.x, e.y, e.color, 26, 300, 0.4, 4);
      const side = e.flankSide || 1;
      e.x = clamp(player.x - uy * side * 330, 40, WORLD_W - 40);
      e.y = clamp(player.y + ux * side * 330, 40, WORLD_H - 40);
      const a = Math.atan2(player.y - e.y, player.x - e.x);
      telegraphs.push({ kind:'chargepath', x:e.x, y:e.y, angle:a, len:720, w:e.r * 1.8, t:0.42, max:0.42, color:e.color });
      e.chargeT = 0.42; e.chargeX = Math.cos(a); e.chargeY = Math.sin(a);
      break; }
    case 'mirage': { // DECOYS: two fake mirages + real one blinks away
      for (let i = 0; i < 2; i++) {
        const a = rr(0, TAU);
        const m = spawnEnemy('mirage', clamp(e.x + Math.cos(a) * 190, 40, WORLD_W - 40),
          clamp(e.y + Math.sin(a) * 190, 40, WORLD_H - 40), { hpMul: 0.16 });
        m.decoy = true; m.dmg = 0; m.xp = 1; m.abCd = 99;
      }
      addParticles(e.x, e.y, e.color, 34, 320, 0.45, 4);
      e.x = clamp(player.x - ux * 380, 40, WORLD_W - 40);
      e.y = clamp(player.y - uy * 380, 40, WORLD_H - 40);
      break; }
    case 'pikeman': { // SPEAR CHARGE: long telegraphed line + racket throw
      const lead = clamp(d / 820, 0, 0.45);
      const a = Math.atan2(player.y + player.vy * lead - e.y, player.x + player.vx * lead - e.x);
      telegraphs.push({ kind:'chargepath', x:e.x, y:e.y, angle:a, len:880, w:e.r * 1.5, t:0.55, max:0.55, color:'#e2e8f0' });
      e.chargeT = 0.55; e.chargeX = Math.cos(a); e.chargeY = Math.sin(a);
      throwProjectile(e, 470, 20 * (1 + run.t / 420), '#e2e8f0', 13, 0, 'racket');
      break; }
    case 'reaver': // TRIPLE DASH: three telegraphed predictive dashes
      e.dashChain = 3;
      subtoast('REAVER — triple dash incoming');
      AudioSys.tone(220, 0.25, 'triangle', 0.06, 110);
      break;
    case 'dreadnought': { // ORDNANCE: radial bottles+shoes, calls stingers
      const n = 14, a0 = rr(0, TAU);
      for (let i = 0; i < n; i++) {
        const a = a0 + i / n * TAU;
        pushEBullet({ x:e.x, y:e.y - 16, vx:Math.cos(a) * 300, vy:Math.sin(a) * 300, life:3.6,
          dmg:Math.round(24 * (1 + run.t / 430)), color:i % 2 ? '#f4842c' : '#22c55e', r:13,
          thrown:true, kind:i % 2 ? 'shoe' : 'bottle' });
      }
      if (!run.arena) spawnEncircle(3, 'stinger', 460);
      e.shield = Math.max(e.shield || 0, e.maxShield * 0.55);
      shake = Math.max(shake, 8); AudioSys.horn();
      subtoast('DREADNOUGHT ORDNANCE — keep moving');
      break; }
    case 'voidmantis': { // SCYTHE COMBO: three predictive cross-dashes
      e.dashChain = 3; e.abBoostT = 2.2;
      subtoast('VOID MANTIS — scythe combo'); AudioSys.dash(); break; }
    case 'prismgolem': { // REFRACTION: radial prism shards that split mid-flight
      const n = 12, a0 = rr(0, TAU);
      for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU;
        pushEBullet({ x:e.x, y:e.y-14, vx:Math.cos(a)*295, vy:Math.sin(a)*295, life:3.6,
          dmg:Math.round(22*(1+run.t/430)), color:'#e879f9', r:11, thrown:true, kind:'bottle', splitT:0.8 }); }
      e.shield = Math.max(e.shield||0, e.maxShield*0.6); shake = Math.max(shake,5); break; }
    case 'chronowisp': // TIME SAP: slows hero, steals dash, blinks behind
      if (d < 640 && player.dashT <= 0) { run.latchT = Math.max(run.latchT||0, 2.2);
        player.dashCd = Math.max(player.dashCd||0, 1.6); subtoast('CHRONO WISP — time sapped, dash!'); }
      addParticles(e.x,e.y,e.color,26,300,0.45,4);
      e.x = clamp(player.x - ux*340, 40, WORLD_W-40); e.y = clamp(player.y - uy*340, 40, WORLD_H-40);
      break;
    case 'gravemaw': { // EVENT HORIZON BITE: vacuum pull then slam where you stand
      if (player.dashT <= 0 && d < 720) { player.vx += ux*620; player.vy += uy*620; }
      telegraphs.push({ kind:'slam', x:player.x, y:player.y, r:150, t:0.95, max:0.95, dmg:e.dmg, color:'#f43f5e' });
      rings.push({ x:e.x, y:e.y, r:16, maxR:340, life:0.55, color:'#f43f5e' });
      shake = Math.max(shake,7); subtoast('GRAVEMAW — it pulls you in'); break; }
    case 'starserpent': { // CONSTELLATION: orbiting star bullets + serpent charge
      const n = 10, a0 = rr(0, TAU);
      for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU;
        pushEBullet({ x:e.x, y:e.y-10, vx:Math.cos(a)*260, vy:Math.sin(a)*260, life:4.0,
          dmg:Math.round(24*(1+run.t/430)), color:'#fde047', r:10, spiral:i }); }
      const lead = clamp(d/860, 0, 0.45);
      const a = Math.atan2(player.y+player.vy*lead-e.y, player.x+player.vx*lead-e.x);
      telegraphs.push({ kind:'chargepath', x:e.x, y:e.y, angle:a, len:820, w:e.r*1.7, t:0.5, max:0.5, color:'#fde047' });
      e.chargeT = 0.5; e.chargeX = Math.cos(a); e.chargeY = Math.sin(a); break; }
    case 'healer': // SANCTUARY: heal + cleanse + shield allies (no dome)
      for (const o of enemies) if (!o.dead && dist2(o.x, o.y, e.x, e.y) < 480 * 480) {
        o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.09 + 22);
        o.stunT = 0;
        o.shield = Math.max(o.shield || 0, o.maxHp * 0.08); o.maxShield = Math.max(o.maxShield || 0, o.shield);
        addParticles(o.x, o.y - 22, '#4ade80', 5, 100, 0.5, 3.6);
      }
      rings.push({ x:e.x, y:e.y, r:12, maxR:260, life:0.55, color:'#4ade80' });
      break;
  }
}
function updateEnemyAbilities(dt) {
  if (player.dead) return;
  let warns = 0;
  for (const e of enemies) if (!e.dead && e.abWarn > 0) warns++;
  for (const e of [...enemies]) {
    if (e.dead || e.type === 'boss' || e.under) continue;
    e.abBoostT = Math.max(0, (e.abBoostT || 0) - dt);
    e.encircleT = Math.max(0, (e.encircleT || 0) - dt);
    if (e.abWarn > 0) {
      e.abWarn -= dt;
      if (e.abWarn <= 0 && !e.dead) fireEnemyAbility(e);
      continue;
    }
    if (e.stunT > 0.35 || run.freezeT > 0) continue;
    e.abCd = (e.abCd ?? rr(3, 6)) - dt;
    if (e.abCd > 0) continue;
    const range = AB_RANGE[e.type] || 740;
    if (dist2(player.x, player.y, e.x, e.y) > range * range) { e.abCd = 0.7; continue; }
    if (warns >= 5) { e.abCd = 0.9; continue; } // fairness cap
    e.abWarn = 0.55; warns++;
    if (e.type === 'elite' || e.type === 'tank') AudioSys.tone(196, 0.22, 'triangle', 0.06, 98);
  }
}

function applyPowerup(p) {
  const def = POWERUPS[p.type];
  if (!def) return;
  toast(def.icon + ' ' + def.name, def.color);
  AudioSys.powerup();
  rings.push({ x: p.x, y: p.y, r: 8, maxR: 130, life: 0.45, color: def.color });
  addParticles(p.x, p.y, def.color, 30, 260, 0.6, 4);
  switch (p.type) {
    case 'vacuum': run.vacuumT = 6; AudioSys.magnet(); rings.push({ x: player.x, y: player.y, r: 14, maxR: 520, life: 0.7, color: '#22d3ee' }); break; // MAGNET: every gem flies to you
    case 'timestop': run.freezeT = 5; AudioSys.freezeSnd(); break;
    case 'doubledmg': run.doubleT = 12; break;
    case 'invincible': run.shieldT = Math.max(run.shieldT, 8); run.ghostT = Math.max(run.ghostT, 3); break;
    case 'overclock': run.overclockT = 12; break; // +45% speed, +90% fire rate
    case 'clone': run.cloneT = 24; run.cloneCount = 2; run.cloneCd = 0; break;
    case 'heart':
      player.hp = Math.min(stats.maxHp, player.hp + Math.round(stats.maxHp * 0.55));
      subtoast('♥ +' + Math.round(stats.maxHp * 0.55) + ' HP');
      break;
    case 'chest': {
      // VOID CHEST: exactly 10 card choices, one after another. Queued
      // directly (bypasses the 3-card XP merge cap, which is for gems).
      run.chestsOpened = (run.chestsOpened || 0) + 1;
      pendingLevels += 10;
      chestCardsLeft += 10;
      subtoast('▣ 10 CARD PICKS — choose wisely');
      rings.push({ x: player.x, y: player.y, r: 14, maxR: 560, life: 0.9, color: '#ffd166' });
      addParticles(player.x, player.y, '#ffd166', 80, 420, 0.9, 4.5);
      shake = Math.max(shake, 7);
      AudioSys.coin(); AudioSys.levelup();
      break;
    }
    case 'bomb': {
      AudioSys.nova(); shake = Math.max(shake, 13);
      rings.push({ x: player.x, y: player.y, r: 12, maxR: 640, life: 0.6, color: '#ff6b81' });
      for (const e of enemies) {
        if (e.dead) continue;
        if (dist2(player.x, player.y, e.x, e.y) < 760 * 760) {
          const a = Math.atan2(e.y - player.y, e.x - player.x);
          damageEnemy(e, 340 + player.level * 34, Math.cos(a) * 520, Math.sin(a) * 520);
        }
      }
      break;
    }
    case 'bonk': { // BONK KNOCKBACK: radial hammer blast
      AudioSys.bonk(); AudioSys.nova(); shake = Math.max(shake, 16);
      rings.push({ x: player.x, y: player.y, r: 16, maxR: 860, life: 0.65, color: '#ffd166' });
      rings.push({ x: player.x, y: player.y, r: 10, maxR: 560, life: 0.5, color: '#ffffff' });
      addParticles(player.x, player.y, '#ffd166', 90, 560, 0.75, 5);
      subtoast('BONK! Everything flies back');
      for (const e of [...enemies]) {
        if (e.dead || dist2(player.x, player.y, e.x, e.y) > (860 + e.r) ** 2) continue;
        const a = Math.atan2(e.y - player.y, e.x - player.x);
        e.stunT = Math.max(e.stunT || 0, e.type === 'boss' ? 0.35 : 0.85);
        damageEnemy(e, effDmg() * 4 + 180, Math.cos(a) * 1450, Math.sin(a) * 1450);
      }
      ebullets = [];
      break;
    }
    case 'meteor': run.meteorT = 8; run.meteorCd = 0; break;
    case 'lightning': {
      let from = { x: player.x, y: player.y }; const hit = new Set();
      for (let i = 0; i < 30; i++) {
        let best = null, bd = 520 * 520;
        for (const e of enemies) { if (e.dead || hit.has(e.id)) continue; const d = dist2(from.x,from.y,e.x,e.y); if (d < bd) { bd = d; best = e; } }
        if (!best) break;
        hit.add(best.id); zaps.push({ x1:from.x, y1:from.y, x2:best.x, y2:best.y, life:0.2 });
        damageEnemy(best, effDmg() * 6 + 90, 0, 0); from = best;
      }
      AudioSys.zap(); break;
    }
    case 'blackhole': {
      const t = nearestEnemy(player.x, player.y, 900);
      run.gravityT = 7; run.gravityX = t ? t.x : player.x; run.gravityY = t ? t.y : player.y;
      AudioSys.nova(); shake = Math.max(shake, 10); break;
    }
    case 'ghostdash': run.ghostT = 10; run.cloakT = Math.max(run.cloakT, 10); break;
    case 'holynova': { // screen clear; bosses take 20% max HP
      run.flashT = 0.55; shake = Math.max(shake, 18);
      AudioSys.burst();
      rings.push({ x: player.x, y: player.y, r: 16, maxR: 1500, life: 0.9, color: '#ffe9a8' });
      rings.push({ x: player.x, y: player.y, r: 16, maxR: 1050, life: 0.8, color: '#ffffff' });
      if (run.boss && !run.boss.dead) damageEnemy(run.boss, run.boss.maxHp * 0.2, 0, 0, { bypassBossCap: true });
      for (let pass = 0; pass < 4; pass++) { // splitters spawn minis as they die
        const alive = enemies.filter(e => !e.dead && e.type !== 'boss' &&
          dist2(player.x, player.y, e.x, e.y) < 980 * 980);
        if (!alive.length) break;
        for (const e of alive) damageEnemy(e, 99999, 0, 0);
      }
      ebullets = [];
      break;
    }
    case 'voidcrown': run.crownT = 12; run.crownCd = 0; shake = Math.max(shake, 10);
      rings.push({ x: player.x, y: player.y, r: 16, maxR: 520, life: 0.7, color: '#ffd166' }); AudioSys.burst(); break;
    case 'chronobloom': run.freezeT = Math.max(run.freezeT, 4); run.dilationT = Math.max(run.dilationT, 12);
      run.shieldT = Math.max(run.shieldT, 8); run.flashT = 0.4; AudioSys.freezeSnd();
      rings.push({ x: player.x, y: player.y, r: 16, maxR: 900, life: 0.9, color: '#a5f3fc' }); break;
    case 'requiem': { const t = nearestEnemy(player.x, player.y, 1100);
      run.gravityT = 10; run.requiemT = 10; run.gravityX = t ? t.x : player.x; run.gravityY = t ? t.y : player.y;
      shake = Math.max(shake, 14); AudioSys.nova(); break; }
    case 'phoenixledger': run.phoenix = true; subtoast('DEATH CANCELLED — ONCE');
      rings.push({ x: player.x, y: player.y, r: 16, maxR: 420, life: 0.8, color: '#fb923c' }); AudioSys.levelup(); break;
    case 'mirrorlegion': run.cloneT = 30; run.cloneCount = 4; run.cloneCd = 0; AudioSys.burst(); break;
    case 'solaranthem': run.anthemT = 10; run.solarT = 10; run.solarA = player.angle; AudioSys.burst(); break;
    case 'thundercathedral': run.cathedralT = 14; run.stormT = 14; run.stormCd = 0; AudioSys.zap(); break;
    case 'gemtempest': run.gemT = 10; run.vacuumT = Math.max(run.vacuumT, 10); AudioSys.coin(); break;
    case 'dawnward': run.dawnT = 12; run.shieldT = Math.max(run.shieldT, 12);
      rings.push({ x: player.x, y: player.y, r: 16, maxR: 460, life: 0.8, color: '#ffe9a8' }); AudioSys.levelup(); break;
    case 'staticheart': run.burstT = 12; run.resCooldown = 24; run.doubleT = Math.max(run.doubleT, 12);
      run.resonance = 100; shake = Math.max(shake, 12); AudioSys.burst(); break;
  }
}

// ---------------- Dark taunts (sparse, professional) ----------------
const TAUNTS = [
  'The void remembers you.', 'Run, little light.', 'Your signal fades.',
  'Every sector buries someone.', 'You shine. We hunt.', 'The dark is patient.',
  'No one leaves the Reach.', 'Your light is borrowed.', 'We were here first.',
];
const BOSS_LINES = {
  spawn: ['You enter my arena willingly.', 'The ring closes. So does your story.', 'Little light, come closer.'],
  phase2: ['You bleed light. Interesting.', 'The void leans in.', 'Still standing? Correct that.'],
  phase3: ['Enough. The dark takes all.', 'I will snuff that signal myself.', 'Endure this, if you can.'],
  death: ['The light... persists...', 'Remember me in the dark.', 'Another will take my throne.'],
};
function say(e, text, dur) {
  if (!e || bubbles.length > 3) return;
  bubbles.push({ e, text, life: dur || 2.6, max: dur || 2.6 });
}
function bossSay(kind) {
  if (run.boss && !run.boss.dead)
    say(run.boss, BOSS_LINES[kind][Math.floor(rand() * BOSS_LINES[kind].length)], 3.2);
}

// ---------------- Dash & hero ability ----------------
function tryDash() {
  if (!player || player.dead || state !== 'playing') return;
  if (player.dashCd > 0) {
    if (player.dashCharges > 0) player.dashCharges--;
    else if (player.stuckT > 0.12 || (run.boss && !run.boss.dead &&
      dist2(player.x, player.y, run.boss.x, run.boss.y) < (run.boss.r + player.r + 26) ** 2)) {
      // Escape dash: cooldown never traps the hero against boss/ring.
    } else return;
  }
  let dx = player.moveX, dy = player.moveY;
  const l = Math.hypot(dx, dy);
  if (l < 0.1) { dx = Math.cos(player.angle); dy = Math.sin(player.angle); }
  else { dx /= l; dy /= l; }
  player.dashX = dx; player.dashY = dy;
  // Usual dash: one fast fixed-direction burst (0.35s), powerful
  // shred + i-frames, 2s cooldown (Lancer 40% faster). No steering.
  player.dashT = DASH_TIME; player.dashCd = run.character === 'chronarch' ? 1.0 : run.character === 'lancer' ? 1.2 : 2.0; player.dashHit = new Set();
  player.hurtCd = Math.max(player.hurtCd, 0.45); // i-frames through the dash
  player.vx = dx * 1450; player.vy = dy * 1450;
  AudioSys.dash();
  addParticles(player.x, player.y, heroOf(run.character).trail, 30, 340, 0.5, 4.2); shake = Math.max(shake, 3);
  rings.push({ x: player.x, y: player.y, r: 6, maxR: 110, life: 0.35, color: heroOf(run.character).trail });
}
function useAbility() {
  if (!player || player.dead || state !== 'playing' || player.abilityCd > 0) return;
  const hero = heroOf(run.character);
  player.abilityCd = hero.cd;
  toast(hero.power, hero.accent);
  const R = 460 + player.level * 6;
  switch (run.character) {
    case 'vessel': // VOID NOVA shockwave
      AudioSys.burst(); shake = Math.max(shake, 14);
      rings.push({ x: player.x, y: player.y, r: 14, maxR: R, life: 0.7, color: '#2dd4bf' });
      rings.push({ x: player.x, y: player.y, r: 14, maxR: R * 0.65, life: 0.55, color: '#d4af37' });
      for (const e of enemies) { if (e.dead) continue;
        if (dist2(player.x, player.y, e.x, e.y) < (R + e.r) ** 2) {
          const a = Math.atan2(e.y - player.y, e.x - player.x);
          e.stunT = Math.max(e.stunT, 0.9);
          damageEnemy(e, effDmg() * 6 + 120, Math.cos(a) * 720, Math.sin(a) * 720); } }
      ebullets = [];
      break;
    case 'lancer': // PHANTOM CLOAK
      run.cloakT = 3; AudioSys.dash();
      addParticles(player.x, player.y, '#38bdf8', 40, 300, 0.7, 4);
      break;
    case 'aegis': { // GRAVITY SINGULARITY ahead of hero, never on top of him
      const t = nearestEnemy(player.x, player.y, 900);
      run.gravityT = 4.5; run.gravityX = t ? t.x : player.x + Math.cos(player.angle) * 320;
      run.gravityY = t ? t.y : player.y + Math.sin(player.angle) * 320;
      AudioSys.nova(); shake = Math.max(shake, 9);
      break; }
    case 'helios': { // SOLAR FLARE: radial sun spears + rotating solar cross
      run.flareT = 3.4; run.flareA = player.angle;
      AudioSys.burst(); AudioSys.zap(); shake = Math.max(shake, 13);
      rings.push({ x: player.x, y: player.y, r: 16, maxR: 680, life: 0.65, color: '#fbbf24' });
      rings.push({ x: player.x, y: player.y, r: 10, maxR: 430, life: 0.5, color: '#fff7d6' });
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + player.angle;
        bullets.push({ x: player.x + Math.cos(a) * 28, y: player.y + Math.sin(a) * 28,
          vx: Math.cos(a) * 1040, vy: Math.sin(a) * 1040, life: 1.15,
          pierce: 4, hit: [], dmg: effDmg() * 3.4 + 90, mega: true, hue: 0.11, spell:'solar' }); }
      for (const e of [...enemies]) {
        if (e.dead || dist2(player.x, player.y, e.x, e.y) > (620 + e.r) ** 2) continue;
        const a = Math.atan2(e.y - player.y, e.x - player.x);
        damageEnemy(e, effDmg() * 3 + 110, Math.cos(a) * 780, Math.sin(a) * 780);
      }
      break;
    }
    case 'wraith': // TIME DILATION
      run.dilationT = 4; AudioSys.freezeSnd();
      rings.push({ x: player.x, y: player.y, r: 12, maxR: 900, life: 0.9, color: '#a78bfa' });
      break;
    case 'pyre': run.meteorT = 6; run.meteorCd = 0; AudioSys.burst(); break;
    case 'glacia': {
      run.freezeT = Math.max(run.freezeT, 3); AudioSys.freezeSnd();
      rings.push({ x: player.x, y: player.y, r: 14, maxR: 700, life: 0.8, color: '#a5f3fc' });
      for (const e of enemies) if (!e.dead && dist2(player.x,player.y,e.x,e.y) < 700*700) { e.stunT = Math.max(e.stunT,3); damageEnemy(e, effDmg()*5+100, 0, 0); }
      break;
    }
    case 'tempest': run.stormT = 6; run.stormCd = 0; AudioSys.zap(); break;
    case 'umbra': run.cloakT = 8; run.ghostT = 8; run.cloneT = 8; run.cloneCount = 1; run.cloneCd = 0; run.critT = 8; AudioSys.dash(); break;
    case 'oracle':
      player.hp = Math.min(stats.maxHp, player.hp + Math.round(stats.maxHp * 0.45));
      run.shieldT = Math.max(run.shieldT, 5); run.vacuumT = 4; gainXp(player.xpNeed * 0.5);
      AudioSys.levelup(); break;
    case 'eclipse': {
      const t = nearestEnemy(player.x, player.y, 900);
      run.gravityT = 6; run.gravityX = t ? t.x : player.x; run.gravityY = t ? t.y : player.y;
      rings.push({ x: player.x, y: player.y, r: 14, maxR: R, life: 0.8, color: '#ffd166' });
      for (const e of enemies) if (!e.dead && dist2(player.x,player.y,e.x,e.y) < R*R) damageEnemy(e, effDmg()*7+160, 0, 0);
      AudioSys.burst(); shake = Math.max(shake, 16); break;
    }
    case 'aurelion': // DAWN OF CREATION
      player.hp = stats.maxHp; run.shieldT = Math.max(run.shieldT, 5); ebullets = [];
      rings.push({ x: player.x, y: player.y, r: 20, maxR: 1500, life: 1.0, color: '#ffd166' });
      for (const e of [...enemies]) if (!e.dead) { const a=Math.atan2(e.y-player.y,e.x-player.x);
        e.stunT=Math.max(e.stunT,1.6); damageEnemy(e, effDmg()*10+400, Math.cos(a)*900, Math.sin(a)*900); }
      AudioSys.burst(); shake = Math.max(shake, 18); break;
    case 'nyxar': { const t = nearestEnemy(player.x, player.y, 1100);
      run.gravityT = 8; run.gravityX = t ? t.x : player.x; run.gravityY = t ? t.y : player.y;
      run.blackholeT = Math.max(run.blackholeT||0, 8);
      rings.push({ x: player.x, y: player.y, r: 20, maxR: 1100, life: 0.9, color: '#e879f9' });
      AudioSys.nova(); shake = Math.max(shake, 16); break; }
    case 'chronarch': run.freezeT = Math.max(run.freezeT, 6); run.dilationT = 6; run.overclockT = Math.max(run.overclockT||0, 6);
      rings.push({ x: player.x, y: player.y, r: 16, maxR: 1200, life: 1.0, color: '#a5f3fc' });
      AudioSys.freezeSnd(); break;
    case 'hornet': // SWARM DRONES
      run.dronesT = 15; run.droneCd = 0; AudioSys.powerup();
      addParticles(player.x, player.y, '#a3e635', 44, 320, 0.7, 4);
      break;
  }
}

// ---------------- Resonance (the distinguishing factor) ----------------
function addResonance(amount) {
  if (run.burstT > 0 || run.resCooldown > 0) return;
  run.resonance = Math.min(100, run.resonance + amount * (run.character === 'aurelion' ? 1.5 : run.character === 'vessel' ? 1.3 : 1));
  run.resonanceIdle = 0;
  if (run.resonance >= 100) triggerBurst();
}
function triggerBurst() {
  run.burstT = 6; run.resCooldown = 24; pulseT = Math.max(pulseT, 0.45);
  run.slowT = 0.95;                       // brief slow-mo
  run.resonance = 100;
  toast('RESONANCE WAVE', '#ff6b81');
  AudioSys.burst(); AudioSys.drop();
  shake = Math.max(shake, 12);
  rings.push({ x: player.x, y: player.y, r: 14, maxR: 900, life: 0.85, color: '#ff6b81' });
  rings.push({ x: player.x, y: player.y, r: 14, maxR: 640, life: 0.7, color: '#7c3aed' });
  addParticles(player.x, player.y, '#ff6b81', 70, 420, 0.8, 4.5);
  // Screen-wide neon shockwave
  for (const e of enemies) {
    if (e.dead) continue;
    const d2 = dist2(player.x, player.y, e.x, e.y);
    if (d2 < 760 * 760) {
      const a = Math.atan2(e.y - player.y, e.x - player.x);
      damageEnemy(e, 90 + player.level * 10, Math.cos(a) * 560, Math.sin(a) * 560);
    }
  }
  ebullets = [];
}

// In-place array compaction: no per-frame filter allocations.
function compact(arr, keep) {
  let w = 0;
  for (let i = 0; i < arr.length; i++) if (keep(arr[i])) arr[w++] = arr[i];
  arr.length = w;
  return arr;
}
const MAX_EBULLETS = 420, MAX_BULLETS = 650;
function pushEBullet(b) {
  if (!isFinite(b.x + b.y + b.vx + b.vy)) return;
  if (ebullets.length >= MAX_EBULLETS) ebullets.splice(0, ebullets.length - MAX_EBULLETS + 1);
  ebullets.push(b);
}
function capFx() {
  if (bullets.length > MAX_BULLETS) bullets.splice(0, bullets.length - MAX_BULLETS);
  if (ebullets.length > MAX_EBULLETS) ebullets.splice(0, ebullets.length - MAX_EBULLETS);
  if (rings.length > 90) rings.splice(0, rings.length - 90);
  if (zaps.length > 60) zaps.splice(0, zaps.length - 60);
  if (telegraphs.length > 40) telegraphs.splice(0, telegraphs.length - 40);
  if (gems.length > 600) gems.splice(0, gems.length - 600);
  if (bubbles.length > 24) bubbles.splice(0, bubbles.length - 24);
  if (dmgNums.length > 48) dmgNums.splice(0, dmgNums.length - 48);
  if (poisonClouds.length > 24) poisonClouds.splice(0, poisonClouds.length - 24);
  if (lanceFx.length > 24) lanceFx.splice(0, lanceFx.length - 24);
  if (spellPickups.length > 12) spellPickups.splice(0, spellPickups.length - 12);
  if (powerups.length > 24) powerups.splice(0, powerups.length - 24);
  const pCap = lowFx ? 170 : 320;
  if (particles.length > pCap) particles.splice(0, particles.length - pCap);
}
// Spatial grid over enemies, rebuilt once per update step.
const GRID_CELL = 110;
let enemyGrid = new Map();
function buildGrid() {
  enemyGrid.clear();
  for (const e of enemies) {
    if (e.dead) continue;
    const k = ((e.x / GRID_CELL) | 0) * 4096 + ((e.y / GRID_CELL) | 0);
    let cell = enemyGrid.get(k);
    if (!cell) { cell = []; enemyGrid.set(k, cell); }
    cell.push(e);
  }
}
function gridNear(x, y, r, fn) {
  const x0 = ((x - r) / GRID_CELL) | 0, x1 = ((x + r) / GRID_CELL) | 0;
  const y0 = ((y - r) / GRID_CELL) | 0, y1 = ((y + r) / GRID_CELL) | 0;
  for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
    const cell = enemyGrid.get(gx * 4096 + gy);
    if (cell) for (const e of cell) fn(e);
  }
}

// ---------------- Combat ----------------
function nearestEnemy(x, y, maxD) {
  let best = null, bd = maxD * maxD;
  for (const e of enemies) {
    if (e.dead) continue;
    const d = dist2(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
const MAX_PARTICLES = 320;
function addParticles(x, y, color, n, speed, life, size) {
  for (let i = 0; i < n && particles.length < MAX_PARTICLES; i++) {
    const a = Math.random() * TAU, s = speed * (0.3 + Math.random() * 0.9);
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: life * (0.5 + Math.random() * 0.8), maxLife: life, color, size: size * (0.6 + Math.random()) });
  }
}
function addDmgNum(x, y, val, crit) {
  if (dmgNums.length > 42) { if (!crit) return; dmgNums.shift(); }
  dmgNums.push({ x: x + rr(-8, 8), y: y - 14, val: Math.round(val), crit, life: 0.75 });
}
function damageEnemy(e, dmg, kx, ky, opts) {
  if (e && e.under) { addParticles(e.x, e.y, '#92400e', 3, 120, 0.3, 3.5); return; }
  if (e && e.type === 'boss' && e.phased) { addParticles(e.x, e.y, '#e0e7ff', 3, 140, 0.3, 3.5); return; }
  if (e.dead) return;
  const crit = rand() < stats.crit + (run && run.critT > 0 ? 0.45 : 0);
  let final = crit ? dmg * 3 : dmg;
  if (e.type === 'boss' && !(opts && opts.bypassBossCap)) final = Math.min(final, e.maxHp * 0.03 + 40); // anti-melt
  if (e.shield > 0) { const absorbed = Math.min(e.shield, final); e.shield -= absorbed; final -= absorbed; if (e.shield<=0) rings.push({x:e.x,y:e.y,r:e.r,maxR:e.r*2.2,life:0.35,color:'#2dd4bf'}); }
  e.hp -= final; e.flash = 0.09; e.stunT = Math.max(e.stunT || 0, 0.28);
  // Knockback lives in its own velocity: enemy steering lerps vx/vy back to
  // chase speed every frame and used to erase bullet knockback (~18px, invisible).
  const kbMul = (e.type === 'phalanx' || e.type === 'bulwark' ? 0.12 : e.type === 'dreadnought' ? 0.18 : e.type === 'boss' ? 0.25 : 1) * (stats.knockback || 1);
  e.kbx = (e.kbx || 0) + (kx || 0) * kbMul; e.kby = (e.kby || 0) + (ky || 0) * kbMul;
  const kbSp = Math.hypot(e.kbx, e.kby), KB_CAP = 1900;
  if (kbSp > KB_CAP) { e.kbx *= KB_CAP / kbSp; e.kby *= KB_CAP / kbSp; }
  addDmgNum(e.x, e.y - e.r, final, crit);
  addParticles(e.x, e.y, e.color, crit ? 8 : 3, 170, 0.35, 3.2);
  if (crit && rings.length < 60) rings.push({ x: e.x, y: e.y, r: 4, maxR: e.r * 1.5, life: 0.22, color: '#ff6b81' });
  if (e.hp <= 0) killEnemy(e);
}
function killEnemy(e) {
  e.dead = true;
  run.kills++;
  run.combo = (run.combo || 0) + 1; run.comboT = 3;
  if (run.combo > (run.comboBest || 0)) run.comboBest = run.combo;
  const comboBonus = { 25: 10, 50: 25, 100: 50, 200: 100, 400: 200, 800: 400 }[run.combo];
  if (comboBonus) { addCoins(comboBonus, 'combo'); toast('🔥 COMBO x' + run.combo + ' +' + comboBonus + ' COINS', '#fb923c'); AudioSys.coin(); }
  // Funny death poof: pale cloud + squeak + kill note (the song!)
  addParticles(e.x, e.y, '#ffffff', 8, 110, 0.55, 5);
  addParticles(e.x, e.y, e.color, e.type === 'boss' ? 150 : e.type === 'elite' ? 60 : 15,
               e.type === 'tank' || e.type === 'elite' ? 280 : 210, 0.65, 4);
  rings.push({ x: e.x, y: e.y, r: 6, maxR: e.r * 2.6, life: 0.32, color: e.color });
  if (e.type !== 'boss') { AudioSys.squeak(e.r); AudioSys.killNote(run.kills); }
  addResonance(e.type === 'boss' ? 60 : e.type === 'elite' || e.type === 'dreadnought' ? 26 : e.apex ? 5 : 2.4);
  // XP gems (base enemy XP; pacing lives in the level-need formula).
  let xp = e.xp;
  while (xp > 0) {
    const v = xp >= 500 ? 500 : xp >= 100 ? 100 : xp >= 50 ? 50 : xp >= 10 ? 10 : xp >= 5 ? 5 : 1;
    xp -= v;
    gems.push({ x: e.x + rr(-16, 16), y: e.y + rr(-16, 16), vx: rr(-60, 60), vy: rr(-60, 60), v, t: rr(0, TAU) });
  }
  // Coins (x2 during burst)
  let coinGain = 0;
  if (e.type === 'boss') coinGain = 160;
  else if (e.type === 'elite' || e.type === 'dreadnought') coinGain = 38;
  else if (rand() < 0.16) coinGain = 1 + Math.floor(rand() * 4);
  if (coinGain > 0) {
    if (run.character === 'hornet') coinGain *= 1.2;
    if (run.character === 'oracle') coinGain *= 1.3;
    if (run.burstT > 0) coinGain *= 2;
    if (run.coinMulT > 0) coinGain *= 2;   // greed shrine
    if (run.goldRushT > 0) coinGain *= 3;  // gold rush event
    addCoins(Math.round(coinGain * (1 + 0.15 * shopLvl('greed'))), e.type === 'boss' || e.type === 'elite' ? 'boss' : 'kills');
    if (coinGain >= 10) AudioSys.coin();
  }
  if (run.character === 'pyre' && e.type !== 'boss' && rand() < 0.22) {
    rings.push({ x: e.x, y: e.y, r: 8, maxR: 150, life: 0.35, color: '#f97316' });
    for (const o of enemies) if (!o.dead && o !== e && dist2(e.x, e.y, o.x, o.y) < 150 * 150) o.hp -= 45;
  }
  if (e.type === 'worm') { // splitter worm bursts into minis + a baby worm chain
    for (let i = 0; i < 4; i++) { const m = spawnEnemy('mini', e.x + rr(-26, 26), e.y + rr(-26, 26));
      m.vx = rr(-240, 240); m.vy = rr(-240, 240); }
  }
  if (e.type === 'beetle') { // bomb beetle explosion (fuse or death)
    rings.push({ x: e.x, y: e.y, r: 10, maxR: 190, life: 0.45, color: '#f97316' });
    addParticles(e.x, e.y, '#fb923c', 46, 420, 0.6, 4.6); shake = Math.max(shake, 7); AudioSys.nova();
    if (!player.dead && dist2(player.x, player.y, e.x, e.y) < 175 * 175)
      hurtPlayer(Math.round(30 * (1 + run.t / 430)), 'slam', true, 'a bomb beetle');
    for (const o of enemies) if (!o.dead && o !== e && dist2(o.x, o.y, e.x, e.y) < 170 * 170) o.hp -= 60;
  }
  if (e.type === 'splitter') {
    for (let i = 0; i < 3; i++) {
      const m = spawnEnemy('mini', e.x + rr(-18, 18), e.y + rr(-18, 18));
      m.vx = rr(-180, 180); m.vy = rr(-180, 180);
    }
  }
  if (e.type === 'goblin') { addCoins(250, 'chest'); dropPowerup(e.x,e.y); dropPowerup(e.x,e.y); toast('LOOT GOBLIN DOWN +250', '#2dd4bf'); }
  if (e.type === 'elite') {
    player.hp = Math.min(stats.maxHp, player.hp + 20);
    AudioSys.bonk();
    shake = Math.max(shake, 7);
    if (e.hunt) { // ELITE HUNT complete: guaranteed spell orb
      if (run.huntElite === e) run.huntElite = null;
      toast('🎯 HUNT COMPLETE — SPELL ORB!', '#e84393');
      addCoins(100, 'hunt');
      dropSpell(e.x + 70, e.y);
      if (rand() < 0.6) dropPowerup(e.x, e.y);
    } else {
      toast((e.name || 'ELITE') + ' DOWN +20 HP', '#2dd4bf');
      if (rand() < 0.6) dropPowerup(e.x, e.y);
      if (rand() < 0.55) dropSpell(e.x + 70, e.y);
    }
  }
  if (e.type === 'boss') {
    run.bossesBonked++; meta.bossesTotal=(meta.bossesTotal||0)+1; if ((run.bossDamageTaken || 0) <= 0) { meta.noDamageBoss = true; meta.noDamageBossCount=(meta.noDamageBossCount||0)+1; subtoast('FLAWLESS BOSS '+meta.noDamageBossCount+'/25 — LEGENDARY ARMOR'); } evaluateLegendary(); if(!meta.unlocked.aegis){meta.unlocked.aegis=true; subtoast('AEGIS UNLOCKED');} saveMeta();
    $('boss-bar').classList.add('hidden');
    $('objective').textContent = 'BONK THE VOID';
    toast(e.name + ' DOWN', '#ff6b81');
    say({ x: e.x, y: e.y, r: e.r }, BOSS_LINES.death[Math.floor(rand() * BOSS_LINES.death.length)], 3);
    
    AudioSys.bossDown();
    shake = 15;
    player.hp = Math.min(stats.maxHp, player.hp + 40);
    dropPowerup(e.x, e.y); // guaranteed drop
    dropSpell(e.x - 80, e.y); // boss spell reward
    run.arena = null;
    addCoins(180 + run.bossCount * 40, 'boss');
    dropPowerup(player.x + 90, player.y);
    toast('BOSS DOWN +' + (180 + run.bossCount * 40) + ' COINS', '#e7c873');
    rings.push({ x: player.x, y: player.y, r: 16, maxR: 900, life: 0.9, color: '#d4af37' });
    run.boss = null; run.eclipseDark = 0;
    if (run.race && !run.race.finish) {
      run.race.finish = run.t;
      const bonus = Math.max(100, Math.round(900 - run.t * 2));
      addCoins(bonus, 'race');
      const today = todaySeed();
      const prev = meta.dailyRace && meta.dailyRace.date === today ? meta.dailyRace.best : null;
      if (!prev || run.t < prev) meta.dailyRace = { date: today, best: Math.round(run.t) };
      saveMeta();
      toast('🏁 RACE FINISH ' + fmtTime(run.t) + ' +' + bonus + ' COINS', '#ffd166');
      subtoast('Today best: ' + fmtTime(meta.dailyRace.best) + (prev && run.t >= prev ? '' : ' — NEW BEST!'));
    }
  }
}
const DEATH_CAUSES = {
  contact:'the horde (they wanted a hug)', laser:'a boss beam (very rude)', slam:'a slam circle (stood in the red bit)',
  line:'a beam zone', bullet:'enemy fire (dodging is a skill issue)',
  rain:'bullet rain (forgot an umbrella)', boss:'the boss (bonked back)', hit:'the void (it bonks back)',
};
const DEATH_LINES = [
  'The void bonked back.', 'Skill issue? The horde says yes.', 'Gone, but make it pixel.',
  'That run had main-character energy. Briefly.', 'The leaderboard saw that.',
  'Bonked into next week.', 'Even the gems are judging you.', 'Respawn is just Play Again with confidence.',
];
function hurtPlayer(raw, source, force, detail) {
  source = source || 'hit';
  if (!player || !stats || player.dead || state !== 'playing') return;
  if (!isFinite(player.hp)) player.hp = stats.maxHp;
  if (!isFinite(raw) || raw <= 0) return;
  if (player.hurtCd > 0) return; // i-frames are absolute: force never bypasses
  if (run.cloakT > 0 || player.dashT > 0) return;
  if (source === 'contact') {
    if (run.contactCd > 0) return;
    run.contactCd = 0.8;
  }
  if (run.shieldT > 0) {
    player.hurtCd = 0.4;
    rings.push({ x: player.x, y: player.y, r: player.r + 6, maxR: player.r + 34, life: 0.3, color: '#8fe3d0' });
    AudioSys.tone(880, 0.12, 'sine', 0.05, 1320);
    return;
  }
  // Fair damage: cap one hit and cap a rolling 0.5s window, so a dense
  // swarm / overlapping telegraphs can never delete the bar in one frame.
  let dmg = Math.max(1, raw - stats.armor);
  dmg = Math.min(dmg, source === 'boss' ? Math.max(60, Math.round(stats.maxHp * 0.34)) : source === 'contact' ? Math.max(16, Math.round(stats.maxHp * 0.09)) : Math.max(26, Math.round(stats.maxHp * 0.13)));
  const windowCap = Math.max(28, Math.round(stats.maxHp * 0.16));
  if (run.dmgWindow >= windowCap) return;
  dmg = Math.min(dmg, windowCap - run.dmgWindow);
  if (dmg <= 0) return;
  run.dmgWindow += dmg; if (run.boss && !run.boss.dead) run.bossDamageTaken = (run.bossDamageTaken || 0) + dmg;
  run.lastHitSource = source; run.lastHitAt = run.t;
  player.hp = clamp(player.hp - dmg, 0, stats.maxHp);
  const bigHit = dmg >= Math.max(16, stats.maxHp * 0.08);
  player.hurtCd = bigHit ? 1.1 : 0.75; // i-frames after every landed hit
  addDmgNum(player.x, player.y - 34, Math.round(dmg), bigHit);
  hitFlash = 0.55; shake = Math.max(shake, 6);
  run.resonance = Math.max(0, run.resonance - 6);
  addParticles(player.x, player.y, '#7ef0d4', 10, 200, 0.4, 3.5);
  AudioSys.hurt();
  updateHud(true);
  if (player.hp <= 0 && run.phoenix) { // PHOENIX LEDGER cancels death once
    run.phoenix = false; player.hp = Math.round(stats.maxHp * 0.6); player.hurtCd = 2.5;
    ebullets = []; run.flashT = 0.6; shake = Math.max(shake, 16);
    rings.push({ x: player.x, y: player.y, r: 16, maxR: 760, life: 0.9, color: '#fb923c' });
    addParticles(player.x, player.y, '#fb923c', 90, 380, 0.9, 4.6);
    for (const e of enemies) if (!e.dead && dist2(player.x, player.y, e.x, e.y) < 620 * 620) {
      const a = Math.atan2(e.y - player.y, e.x - player.x);
      damageEnemy(e, effDmg() * 8 + 160, Math.cos(a) * 640, Math.sin(a) * 640);
    }
    toast('PHOENIX LEDGER — DEATH CANCELLED', '#fb923c'); AudioSys.burst(); updateHud(true); return;
  }
  if (player.hp <= 0) {
    player.hp = 0; player.dead = true;
    run.deathCause = detail || DEATH_CAUSES[source] || DEATH_CAUSES.hit;
    run.endTimer = 1.0; pendingLevels = 0; chestCardsLeft = 0; currentCards = [];
    if (particles.length > 220) particles.length = 220;
    if (dmgNums.length > 24) dmgNums.length = 24;
    addParticles(player.x, player.y, '#7ef0d4', 100, 340, 1.0, 4.5);
    addParticles(player.x, player.y, '#ff6b81', 50, 260, 0.9, 4);
    rings.push({ x: player.x, y: player.y, r: 8, maxR: 240, life: 0.6, color: '#7ef0d4' });
    shake = 14;
    state = 'dying';
  }
}

function clonePos(ci, nClones) {
  const a = globalT * 1.7 + ci * TAU / Math.max(1, nClones || 1);
  return { x: player.x + Math.cos(a) * 130, y: player.y + Math.sin(a) * 130, a };
}
// ---------------- Update ----------------
function update(dt) {
  capFx();
  if (!isFinite(player.x + player.y)) { player.x = run.arena ? run.arena.x : WORLD_W / 2; player.y = run.arena ? run.arena.y : WORLD_H / 2; player.vx = player.vy = 0; }
  if (run.boss && !isFinite(run.boss.x + run.boss.y + run.boss.hp)) { run.boss.x = run.arena ? run.arena.x + 260 : player.x + 300; run.boss.y = player.y; run.boss.vx = run.boss.vy = 0; }
  run.t += dt;
  if (run.t > 11 && run.hintShown) { run.hintShown = false; $('hint').classList.add('hidden'); }
  // Resonance economy
  if (run.burstT > 0) {
    run.burstT -= dt;
    run.resonance = Math.max(0, run.burstT / 6 * 100);
  } else if (run.resCooldown > 0) {
    run.resCooldown = Math.max(0, run.resCooldown - dt);
    run.resonance = 0;
  } else {
    run.resonanceIdle += dt;
    if (run.resonanceIdle > 3.5) run.resonance = Math.max(0, run.resonance - dt * 2.2);
  }
  run.slowT = Math.max(0, run.slowT - dt);
  run.shieldT = Math.max(0, run.shieldT - dt);
  if (run.character === 'aegis') { run.wardCd = (run.wardCd ?? 20) - dt;
    if (run.wardCd <= 0) { run.wardCd = 20; run.shieldT = Math.max(run.shieldT, 2); } }
  if (run.character === 'helios' && !player.dead) { // RADIANT AURA passive: permanent
    run.auraCd = (run.auraCd || 0) - dt;
    if (run.auraCd <= 0) {
      run.auraCd = 0.25;
      for (const e of [...enemies]) {
        if (e.dead || dist2(player.x, player.y, e.x, e.y) > (300 + e.r) ** 2) continue;
        const a = Math.atan2(e.y - player.y, e.x - player.x);
        damageEnemy(e, effDmg() * 0.55 + 8, Math.cos(a) * 360, Math.sin(a) * 360);
      }
    }
    if (Math.random() < 0.75) { const a = rr(0, TAU);
      addParticles(player.x + Math.cos(a) * rr(150, 295), player.y + Math.sin(a) * rr(150, 295), '#fbbf24', 1, 55, 0.45, 3.6); }
  }
  if (run.character === 'glacia') for (const e of enemies)
    if (!e.dead && dist2(e.x, e.y, player.x, player.y) < 340 * 340) e.frostT = 0.25;
  run.freezeT = Math.max(0, run.freezeT - dt);
  run.vacuumT = Math.max(0, run.vacuumT - dt);
  run.cloneT = Math.max(0, run.cloneT - dt);
  run.gravityT = Math.max(0, run.gravityT - dt);
  run.flashT = Math.max(0, run.flashT - dt);
  run.doubleT = Math.max(0, run.doubleT - dt);
  run.cloakT = Math.max(0, run.cloakT - dt);
  run.dilationT = Math.max(0, run.dilationT - dt);
  run.dronesT = Math.max(0, run.dronesT - dt);
  run.solarT = Math.max(0, run.solarT - dt);
  run.flareT = Math.max(0, (run.flareT || 0) - dt);
  if (run.flareT > 0) run.flareA += dt * 2.35; // rotating solar cross
  run.contactCd = Math.max(0, run.contactCd - dt);
  run.heroSlowT = Math.max(0, (run.heroSlowT || 0) - dt);
  if (run.heroSlowT <= 0) run.heroSlowF = 1;
  run.latchT = Math.max(0, (run.latchT || 0) - dt);
  if (player && player.dashT > 0) run.latchT = 0; // dash shakes latchers off
  run.dmgWindowT = (run.dmgWindowT || 0) + dt;
  if (run.dmgWindowT >= 0.5) { run.dmgWindowT = 0; run.dmgWindow = 0; }
  if (!isFinite(player.hp)) player.hp = stats.maxHp;
  if (!player.dead) player.hp = clamp(player.hp, 1, stats.maxHp); // death only via hurtPlayer hp<=0
  run.overclockT = Math.max(0, run.overclockT - dt);
  run.meteorT = Math.max(0, run.meteorT - dt); run.stormT = Math.max(0, run.stormT - dt);
  run.ghostT = Math.max(0, run.ghostT - dt);
  run.crownT = Math.max(0, (run.crownT || 0) - dt); run.requiemT = Math.max(0, (run.requiemT || 0) - dt);
  run.anthemT = Math.max(0, (run.anthemT || 0) - dt); run.cathedralT = Math.max(0, (run.cathedralT || 0) - dt);
  run.gemT = Math.max(0, (run.gemT || 0) - dt); run.dawnT = Math.max(0, (run.dawnT || 0) - dt);
  if (run.anthemT > 0) run.solarA += dt * 1.9; // rotating sun-beam
  run.critT = Math.max(0, run.critT - dt);
  // Combo timer: kills refresh it; expiry resets the chain.
  if (run.comboT > 0) { run.comboT -= dt; if (run.comboT <= 0) run.combo = 0; }
  run.goldRushT = Math.max(0, (run.goldRushT || 0) - dt);
  run.coinMulT = Math.max(0, (run.coinMulT || 0) - dt);
  run.curseT = Math.max(0, (run.curseT || 0) - dt);
  if (run.meteorEventT > 0 && !player.dead) {
    run.meteorEventT -= dt; run.meteorEventCd -= dt;
    if (run.meteorEventCd <= 0) {
      run.meteorEventCd = 0.42;
      const a = rr(0, TAU), d = rr(60, 780);
      telegraphs.push({ kind:'meteor', hostile:true,
        x: clamp(player.x + Math.cos(a) * d, 40, WORLD_W - 40),
        y: clamp(player.y + Math.sin(a) * d, 40, WORLD_H - 40),
        r: 120, t: 0.85, max: 0.85, dmg: effDmg() * 2.2 + 60, playerDmg: 26, color:'#fb923c' });
    }
  }
  if (run.race && !run.race.finish) { // daily speed race splits
    if (!run.race.splits.lv10 && player.level >= 10) { run.race.splits.lv10 = run.t; subtoast('🏁 SPLIT LV10 — ' + fmtTime(run.t)); }
    if (!run.race.splits.sector2 && run.tier >= 2) { run.race.splits.sector2 = run.t; subtoast('🏁 SPLIT SECTOR 2 — ' + fmtTime(run.t)); }
  }
  if (player) { player.dashCd = Math.max(0, player.dashCd - dt);
    player.dashT = Math.max(0, player.dashT - dt);
    player.abilityCd = Math.max(0, player.abilityCd - dt); }
  const enemyDt = dt * (run.slowT > 0 ? 0.32 : 1) * (run.freezeT > 0 ? 0 : 1) * (run.dilationT > 0 ? 0.25 : 1);
  // Sparse taunts + boss phase lines
  run.tauntCd -= dt;
  if (run.tauntCd <= 0) {
    run.tauntCd = rr(16, 26);
    const near = enemies.filter(e => !e.dead && dist2(e.x, e.y, player.x, player.y) < 620 * 620);
    const speaker = near.find(e => e.type === 'elite') || near[Math.floor(rand() * near.length)];
    if (speaker && rand() < 0.75) say(speaker, TAUNTS[Math.floor(rand() * TAUNTS.length)]);
  }
  if (run.boss && !run.boss.dead) {
    const frac = run.boss.hp / run.boss.maxHp;
    const phase = frac < 0.18 ? 4 : frac < 0.35 ? 3 : frac < 0.65 ? 2 : 1;
    if (phase > run.bossPhase) { run.bossPhase = phase; AudioSys.bossPhase(phase); bossSay(phase === 2 ? 'phase2' : 'phase3');
      const b = run.boss;
      const burstN = 14 + phase * 8, ba0 = rr(0, TAU);
      for (let i = 0; i < burstN; i++) { const a = ba0 + i / burstN * TAU;
        pushEBullet({ x: b.x, y: b.y, vx: Math.cos(a) * (250 + phase * 35), vy: Math.sin(a) * (250 + phase * 35), life: 4.2, dmg: Math.min(42, Math.round(b.dmg * 0.45)), spiral: i }); }
      if (phase >= 3) for (let i = 0; i < phase + 2; i++) { const a = rr(0, TAU);
        spawnEnemy(i % 2 ? 'dasher' : 'mini', clamp(b.x + Math.cos(a) * 260, 40, WORLD_W - 40), clamp(b.y + Math.sin(a) * 260, 40, WORLD_H - 40)); }
      if (phase >= 3) { toast(b.name + (phase === 4 ? ' — FINAL FURY' : ' ENRAGED'), '#ff2d40'); shake = Math.max(shake, 14);
        rings.push({ x: b.x, y: b.y, r: 20, maxR: 620, life: 0.7, color: '#ff2d40' }); } }
  }
  director(dt);
  buildGrid();
  if (hasMutator('rain') && !player.dead) {
    run.rainCd -= dt;
    if (run.rainCd <= 0) { run.rainCd = 0.55; const a=rr(0,TAU),d=rr(260,520);
      pushEBullet({x:player.x+Math.cos(a)*d,y:player.y+Math.sin(a)*d,vx:-Math.cos(a)*240,vy:-Math.sin(a)*240,life:3,dmg:18,rain:true}); }
  }
  if (run.shrine && !player.dead && dist2(player.x,player.y,run.shrine.x,run.shrine.y) < 70*70) {
    const kind = run.shrine.kind || SHRINE_KINDS[0];
    run.shrine = null; run.shrineCd = rr(90, 140);
    rings.push({ x: player.x, y: player.y, r: 16, maxR: 420, life: 0.7, color: kind.color });
    addParticles(player.x, player.y, kind.color, 60, 420, 0.7, 4.5);
    AudioSys.bonk(); shake = Math.max(shake, 7);
    if (kind.id === 'blood') {
      stats.dmg *= 1.30; player.hp = Math.max(1, player.hp - Math.round(stats.maxHp * 0.25));
      toast('🩸 BLOOD SHRINE — DAMAGE +30%', kind.color); subtoast('Hull sacrificed');
    } else if (kind.id === 'greed') {
      run.coinMulT = 60;
      const p = spawnPos();
      const hunt = spawnEnemy('elite', p.x, p.y, { name: ELITE_NAMES[run.eliteCount % ELITE_NAMES.length], hpMul: 0.9 });
      hunt.hunt = true; run.huntElite = hunt;
      toast('🪙 GREED SHRINE — 2x COINS 60s', kind.color); subtoast('🎯 An elite hunts you — kill it for a spell orb');
    } else {
      stats.speed *= 1.15; stats.fireRate *= 1.15; run.curseT = 40;
      toast('💨 HASTE SHRINE — SPEED +15%', kind.color); subtoast('The horde quickens too (40s)');
    }
  }

  // --- Player movement: buttery acceleration + lean ---
  let mx = 0, my = 0;
  const axis = (neg, pos) => {
    const n = neg.some(k => keys[k]), p = pos.some(k => keys[k]);
    if (n && p) return Math.max(...pos.map(k => keyAt[k] || 0)) > Math.max(...neg.map(k => keyAt[k] || 0)) ? 1 : -1;
    return p ? 1 : n ? -1 : 0;
  };
  mx = axis(['a', 'arrowleft'], ['d', 'arrowright']);
  my = axis(['w', 'arrowup'], ['s', 'arrowdown']);
  if (joy.active && (Math.abs(joy.dx) > 0.12 || Math.abs(joy.dy) > 0.12)) { mx = joy.dx; my = joy.dy; }
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  if (ml > 0.05) { player.moveX = mx; player.moveY = my; }
  const accel = ml > 0.05 ? 10.5 : 7; // snappy start, glidey stop
  const moveSpeed = stats.speed * (run.cloakT > 0 ? 1.6 : 1) * (run.overclockT > 0 ? 1.45 : 1) * (run.ghostT > 0 ? 1.3 : 1)
    * (player.dashT > 0 ? 1 : run.latchT > 0 ? 0.55 : run.heroSlowT > 0 ? run.heroSlowF : 1);
  if (!isFinite(player.vx + player.vy)) { player.vx = 0; player.vy = 0; }
  if (player.dashT > 0) {
    // Fixed-direction burst: speed eases 1450 -> 950 over 0.35s, then
    // normal movement resumes. Direction never bends mid-dash.
    const dashSpeed = 950 + 500 * (player.dashT / DASH_TIME);
    player.vx = player.dashX * dashSpeed; player.vy = player.dashY * dashSpeed;
    if (Math.random() < 0.55) addParticles(player.x, player.y, heroOf(run.character).trail, 2, 120, 0.4, 3.6);
  }
  else {
    player.vx += (mx * moveSpeed - player.vx) * Math.min(1, dt * accel);
    player.vy += (my * moveSpeed - player.vy) * Math.min(1, dt * accel);
    // Movement guarantee: input always produces real velocity along its
    // direction — no external force/collision state can pin the hero.
    if (ml > 0.3 && !player.dead) {
      const along = player.vx * mx + player.vy * my, minAlong = moveSpeed * 0.62;
      if (along < minAlong) { player.vx += mx * (minAlong - along); player.vy += my * (minAlong - along); }
    }
  }
  player.x = clamp(player.x + player.vx * dt, 24, WORLD_W - 24);
  player.y = clamp(player.y + player.vy * dt, 24, WORLD_H - 24);
  player.r = 15;
  if (player.dashT > 0 && !player.dead) { // dash shreds through the horde, once per enemy
    player.dashHit = player.dashHit || new Set();
    for (const e of enemies) {
      if (e.dead || player.dashHit.has(e.id)) continue;
      if (dist2(player.x, player.y, e.x, e.y) < (e.r + 72) * (e.r + 72)) {
        player.dashHit.add(e.id);
        damageEnemy(e, effDmg() * 1.6 + 16, player.dashX * 620, player.dashY * 620);
      }
    }
  }
  // --- Boss arena ring: SOFT boundary, applied BEFORE the stuck check ---
  // (v7 bug: stuck detection measured pre-clamp movement, so pushing
  // against the ring looked like moving and the failsafe never fired —
  // the hero stayed pinned at the ring edge, e.g. under the boss beam.)
  // Soft push: excess distance is eased back and only the outward radial
  // velocity is cancelled, so tangential sliding along the ring always works.
  if (run.arena) {
    const ar = run.arena;
    ar.targetR = Math.max(820, ar.targetR - dt * 2.2); // ring slowly tightens
    ar.r += (ar.targetR - ar.r) * Math.min(1, dt * 0.55);
    const softIn = (o, pad, strength) => {
      const dx = o.x - ar.x, dy = o.y - ar.y, d = Math.hypot(dx, dy);
      const maxD = ar.r - pad;
      if (d > maxD && d > 0.01) {
        const ux = dx / d, uy = dy / d, excess = d - maxD;
        const pull = Math.min(excess, excess * Math.min(1, dt * strength) + 2.5);
        o.x -= ux * pull; o.y -= uy * pull;
        const vr = o.vx * ux + o.vy * uy;      // outward radial velocity
        if (vr > 0) { o.vx -= ux * vr; o.vy -= uy * vr; }
      }
    };
    if (!player.dead) softIn(player, player.r + 6, 14);
    if (run.boss && !run.boss.dead) softIn(run.boss, run.boss.r + 4, 8);
    for (const e of enemies) if (!e.dead && e.type !== 'boss') softIn(e, e.r + 2, 10);
  }
  // Stuck failsafe: measured on POST-clamp displacement, works everywhere
  // including inside the boss arena. Escape direction blends input with
  // "toward arena centre / tangential" so it never phases into the ring.
  {
    // Net displacement from an anchor over 0.3s — oscillation against the
    // ring/boss can't fake movement and defeat the failsafe.
    if (ml > 0.3 && player.dashT <= 0 && !player.dead) {
      if (player.stuckT === 0) { player.anchorX = player.x; player.anchorY = player.y; }
      player.stuckT += dt;
      if (Math.hypot(player.x - player.anchorX, player.y - player.anchorY) > 46) player.stuckT = 0;
    } else player.stuckT = 0;
    player.lastX = player.x; player.lastY = player.y;
    if (player.stuckT > 0.3) {
      player.stuckT = 0;
      player.hurtCd = Math.max(player.hurtCd, 0.7);
      let ex = mx, ey = my;
      if (run.arena) {
        const dx = run.arena.x - player.x, dy = run.arena.y - player.y;
        const d = Math.hypot(dx, dy) || 1;
        // If input points outward past the ring, escape inward+tangential.
        if ((mx * -dx + my * -dy) / d > 0.35) { ex = dx / d - dy / d * 0.7; ey = dy / d + dx / d * 0.7; }
        else { ex = mx + dx / d * 0.45; ey = my + dy / d * 0.45; }
      }
      const el = Math.hypot(ex, ey) || 1; ex /= el; ey /= el;
      // Phase step guarantees real displacement even if fully surrounded.
      player.x = clamp(player.x + ex * 110, 24, WORLD_W - 24);
      player.y = clamp(player.y + ey * 110, 24, WORLD_H - 24);
      if (run.arena) {
        const dx = player.x - run.arena.x, dy = player.y - run.arena.y;
        const d = Math.hypot(dx, dy), maxD = run.arena.r - player.r - 10;
        if (d > maxD && d > 0.01) { player.x = run.arena.x + dx / d * maxD; player.y = run.arena.y + dy / d * maxD; }
      }
      player.lastX = player.x; player.lastY = player.y;
      player.vx = ex * 720; player.vy = ey * 720;
      player.dashCd = 0; // dash immediately available after an escape
      rings.push({ x: player.x, y: player.y, r: 8, maxR: 280, life: 0.45, color: '#e7c873' });
      for (const e of enemies) { if (e.dead) continue;
        const d2 = dist2(player.x, player.y, e.x, e.y);
        if (d2 < 300 * 300) { const a = Math.atan2(e.y - player.y, e.x - player.x);
          e.vx += Math.cos(a) * 820; e.vy += Math.sin(a) * 820; e.stunT = Math.max(e.stunT, 0.8); } }
      AudioSys.nova();
    }
  }
  const speedNow = Math.hypot(player.vx, player.vy);
  if (speedNow > 24) {
    const targetAngle = Math.atan2(player.vy, player.vx);
    let da = targetAngle - player.angle;
    while (da > Math.PI) da -= TAU;
    while (da < -Math.PI) da += TAU;
    player.angle += da * Math.min(1, dt * 14);
    player.lean += ((da * 1.6) - player.lean) * Math.min(1, dt * 8);
  } else player.lean *= (1 - dt * 6);
  player.squash = clamp(speedNow / stats.speed, 0, 1.3);
  player.trail.push({ x: player.x, y: player.y, life: 0.32 });
  if (player.trail.length > 18) player.trail.shift();
  for (const tr of player.trail) tr.life -= dt;
  compact(player.trail, tr => tr.life > 0);
  if (speedNow > 90 && Math.random() < 0.6)
    addParticles(player.x - Math.cos(player.angle) * 16, player.y - Math.sin(player.angle) * 16,
      run.burstT > 0 ? '#ff6b81' : '#7ef0d4', 1, 40, 0.32, 3);
  player.hurtCd = Math.max(0, player.hurtCd - dt);
  if (stats.regen > 0) player.hp = Math.min(stats.maxHp, player.hp + stats.regen * dt);
  player.r = 15;

  // --- Auto-fire: cinematic energy orbs ---
  player.fireCd -= dt;
  const target = nearestEnemy(player.x, player.y, 1900); // ultra-wide camera engagement range
  let aim = null;
  if (performance.now() < mouse.aimUntil || mouse.down) {
    const wx = cam.x + (mouse.x - W / 2) / VIEW_SCALE, wy = cam.y + (mouse.y - H / 2) / VIEW_SCALE;
    if (dist2(wx, wy, player.x, player.y) > 900) aim = Math.atan2(wy - player.y, wx - player.x);
  } else if (target) {
    aim = Math.atan2(target.y - player.y, target.x - player.x);
  }
  if (aim !== null && player.fireCd <= 0 && !player.dead) {
    player.fireCd = 1 / (stats.fireRate * (run.overclockT > 0 ? 1.9 : 1));
    const n = stats.projectiles, spread = 0.13, mega = run.burstT > 0;
    for (let i = 0; i < n; i++) {
      const a = aim + (i - (n - 1) / 2) * spread;
      bullets.push({
        x: player.x + Math.cos(a) * 20, y: player.y + Math.sin(a) * 20,
        vx: Math.cos(a) * (mega ? 1080 : 1020), vy: Math.sin(a) * (mega ? 1080 : 1020),
        life: 1.9, pierce: stats.pierce + (mega ? 2 : 0), hit: [],
        dmg: effDmg(), mega, hue: Math.random(),
      });
    }
    // Muzzle flash
    addParticles(player.x + Math.cos(aim) * 24, player.y + Math.sin(aim) * 24,
      mega ? '#ff6b81' : '#d9fbf2', mega ? 6 : 3, 130, 0.16, 3.4);
    AudioSys.shoot();
  }

  // --- Solar flare beam (HELIOS ability) ---
  if (run.solarT > 0 && !player.dead) {
    const lx = Math.cos(run.solarA), ly = Math.sin(run.solarA);
    for (const e of enemies) { if (e.dead) continue;
      const ex = e.x - player.x, ey = e.y - player.y, along = ex * lx + ey * ly;
      if (along < 0 || along > 1050) continue;
      if (Math.abs(ex * -ly + ey * lx) < e.r + 46) damageEnemy(e, effDmg() * 11 * dt, lx * 90, ly * 90); }
    if (Math.random() < 0.8) addParticles(player.x + lx * rr(60, 700), player.y + ly * rr(-30, 30), '#fbbf24', 2, 120, 0.4, 4);
  }
  if (run.flareT > 0 && !player.dead) { // SOLAR FLARE rotating cross (4 beams)
    for (let bi = 0; bi < 4; bi++) {
      const a = run.flareA + bi * Math.PI / 2, lx = Math.cos(a), ly = Math.sin(a);
      for (const e of enemies) { if (e.dead) continue;
        const ex = e.x - player.x, ey = e.y - player.y, along = ex * lx + ey * ly;
        if (along < 0 || along > 920) continue;
        if (Math.abs(ex * -ly + ey * lx) < e.r + 42)
          damageEnemy(e, effDmg() * 7 * dt, lx * 300, ly * 300); }
    }
    if (Math.random() < 0.85) { const a = run.flareA + Math.floor(rr(0, 4)) * Math.PI / 2;
      addParticles(player.x + Math.cos(a) * rr(80, 820), player.y + Math.sin(a) * rr(80, 820), '#fbbf24', 2, 120, 0.4, 4); }
  }
  // --- Swarm drones (BUZZKILL ability): 4 allies orbit + fire ---
  if (run.dronesT > 0 && !player.dead) {
    run.droneCd -= dt;
    if (run.droneCd <= 0) {
      run.droneCd = 0.34;
      for (let i = 0; i < 4; i++) {
        const a = globalT * 2.1 + i / 4 * TAU;
        const dxp = player.x + Math.cos(a) * 118, dyp = player.y + Math.sin(a) * 118;
        const t = nearestEnemy(dxp, dyp, 760);
        if (!t) continue;
        const fa = Math.atan2(t.y - dyp, t.x - dxp);
        bullets.push({ x: dxp, y: dyp, vx: Math.cos(fa) * 680, vy: Math.sin(fa) * 680,
          life: 1.2, pierce: 0, hit: [], dmg: effDmg() * 0.85, mega: false, hue: 0.6 });
      }
    }
  }
  // --- Orbit blades ---
  player.orbitAngle += dt * 3.6;
  if (stats.orbit > 0) {
    const orbitR = 78;
    for (let i = 0; i < stats.orbit; i++) {
      const a = player.orbitAngle + i / stats.orbit * TAU;
      const bx = player.x + Math.cos(a) * orbitR, by = player.y + Math.sin(a) * orbitR;
      gridNear(bx, by, 90, e => {
        if (e.dead || e.orbitCd > run.t) return;
        if (dist2(bx, by, e.x, e.y) < (e.r + 18) * (e.r + 18)) {
          e.orbitCd = run.t + 0.38;
          const ka = Math.atan2(e.y - player.y, e.x - player.x);
          damageEnemy(e, effDmg() * 1.5, Math.cos(ka) * 140, Math.sin(ka) * 140);
        }
      });
    }
  }

  // --- Chain lightning ---
  if (stats.lightning > 0) {
    player.zapCd -= dt;
    if (player.zapCd <= 0) {
      player.zapCd = Math.max(1.1, 2.9 - stats.lightning * 0.28);
      let from = { x: player.x, y: player.y };
      const hitSet = new Set(), chains = 2 + stats.lightning;
      for (let i = 0; i < chains; i++) {
        let best = null, bd = 320 * 320;
        for (const e of enemies) {
          if (e.dead || hitSet.has(e.id)) continue;
          const d = dist2(from.x, from.y, e.x, e.y);
          if (d < bd) { bd = d; best = e; }
        }
        if (!best) break;
        hitSet.add(best.id);
        zaps.push({ x1: from.x, y1: from.y, x2: best.x, y2: best.y, life: 0.16 });
        damageEnemy(best, effDmg() * (1.1 + stats.lightning * 0.35), 0, 0);
        from = best;
      }
      if (hitSet.size) AudioSys.zap();
    }
  }

  // --- Void nova ---
  if (stats.nova > 0) {
    player.novaCd -= dt;
    if (player.novaCd <= 0) {
      player.novaCd = Math.max(2.0, 4.6 - stats.nova * 0.45);
      const R = 140 + stats.nova * 22;
      rings.push({ x: player.x, y: player.y, r: 10, maxR: R, life: 0.38, color: '#8b5cf6' });
      addParticles(player.x, player.y, '#8b5cf6', 26, 310, 0.45, 3.5);
      AudioSys.nova();
      for (const e of enemies) {
        if (e.dead) continue;
        if (dist2(player.x, player.y, e.x, e.y) < (R + e.r) * (R + e.r)) {
          const a = Math.atan2(e.y - player.y, e.x - player.x);
          damageEnemy(e, effDmg() * (1.4 + stats.nova * 0.5), Math.cos(a) * 340, Math.sin(a) * 340);
        }
      }
    }
  }

  // --- Clone buddies: orbit at the drawn radius and auto-fire visibly ---
  if (run.cloneT > 0 && !player.dead) {
    run.cloneCd -= dt;
    if (run.cloneCd <= 0) {
      let fired = false;
      const nClones = Math.max(1, run.cloneCount || 1);
      for (let ci = 0; ci < nClones; ci++) {
        const cp = clonePos(ci, nClones);
        const ct = nearestEnemy(cp.x, cp.y, 1500);
        if (ct) { fired = true;
          const a = Math.atan2(ct.y - cp.y, ct.x - cp.x);
          bullets.push({ x: cp.x + Math.cos(a) * 24, y: cp.y + Math.sin(a) * 24,
            vx: Math.cos(a) * 980, vy: Math.sin(a) * 980,
            life: 1.6, pierce: stats.pierce, hit: [], dmg: effDmg(), mega: false, hue: 0.5, clone: true });
          addParticles(cp.x + Math.cos(a) * 28, cp.y + Math.sin(a) * 28, '#c4b5fd', 5, 150, 0.2, 3.6);
        }
      }
      if (fired) AudioSys.shoot();
      run.cloneCd = fired ? 1 / stats.fireRate : 0.12;
    }
  }
  // --- Gravity well: sucks the horde in and grinds it ---
  if (run.gravityT > 0) {
    for (const e of enemies) {
      if (e.dead || e.type === 'boss') continue;
      const dx = run.gravityX - e.x, dy = run.gravityY - e.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < (run.requiemT > 0 ? 780 : 560)) {
        const pull = (run.requiemT > 0 ? 2600 : 1500) * (1 - d / (run.requiemT > 0 ? 950 : 700));
        e.vx += dx / d * pull * dt; e.vy += dy / d * pull * dt;
        if (d < (run.requiemT > 0 ? 230 : 150)) damageEnemy(e, effDmg() * (run.requiemT > 0 ? 6 : 2.2) * dt, 0, 0);
      }
    }
    if (Math.random() < 0.8)
      addParticles(run.gravityX + rr(-150, 150), run.gravityY + rr(-150, 150), '#5b5bd6', 2, 130, 0.4, 3.4);
  }

  updateSpells(dt);
  updateEnemyAbilities(dt);
  // --- Timed power-up / hero effects ---
  if (run.meteorT > 0 && !player.dead) {
    run.meteorCd -= dt;
    if (run.meteorCd <= 0) {
      run.meteorCd = 0.42;
      const t = nearestEnemy(player.x, player.y, 950);
      const mx = t ? t.x + rr(-70,70) : player.x + rr(-420,420), my = t ? t.y + rr(-70,70) : player.y + rr(-300,300);
      telegraphs.push({ kind:'meteor', x:mx, y:my, r:118, t:0.55, max:0.55, dmg:effDmg()*5+90, color:'#fb923c' });
    }
  }
  if (run.stormT > 0 && !player.dead) {
    run.stormCd -= dt;
    if (run.stormCd <= 0) {
      run.stormCd = run.cathedralT > 0 ? 0.22 : 0.5;
      let from = { x: player.x, y: player.y }; const hit = new Set();
      for (let i = 0; i < (run.cathedralT > 0 ? 14 : 7); i++) {
        let best = null, bd = (run.cathedralT > 0 ? 620 : 430) ** 2;
        for (const e of enemies) { if (e.dead || hit.has(e.id)) continue; const d = dist2(from.x,from.y,e.x,e.y); if (d<bd){bd=d;best=e;} }
        if (!best) break;
        hit.add(best.id); zaps.push({x1:from.x,y1:from.y,x2:best.x,y2:best.y,life:0.18});
        damageEnemy(best, effDmg()*(run.cathedralT > 0 ? 5.5 : 2.8)+40, 0, 0); from = best;
      }
      if (hit.size) AudioSys.zap();
    }
  }
  if (run.crownT > 0 && !player.dead) { // VOIDFALL CROWN orbital strikes
    run.crownCd -= dt;
    if (run.crownCd <= 0) {
      run.crownCd = 0.45;
      const near = enemies.filter(e => !e.dead && dist2(player.x, player.y, e.x, e.y) < 1150 * 1150)
        .sort((a, b) => dist2(player.x, player.y, a.x, a.y) - dist2(player.x, player.y, b.x, b.y)).slice(0, 5);
      for (const t of near) telegraphs.push({ kind:'meteor', x:t.x, y:t.y, r:132, t:0.4, max:0.4, dmg:effDmg()*7+140, color:'#ffd166' });
      if (near.length) AudioSys.zap();
    }
  }
  if (run.dawnT > 0 && !player.dead) { // DAWNWARD aura burns the horde
    for (const e of enemies) if (!e.dead && dist2(player.x, player.y, e.x, e.y) < 300 * 300)
      damageEnemy(e, effDmg() * 3.2 * dt, (e.x - player.x) * 0.35, (e.y - player.y) * 0.35);
    if (Math.random() < 0.85) { const a = rr(0, TAU);
      addParticles(player.x + Math.cos(a) * rr(120, 290), player.y + Math.sin(a) * rr(120, 290), '#ffe9a8', 2, 90, 0.4, 4); }
    rings.push({ x: player.x, y: player.y, r: 280, maxR: 300, life: 0.12, color: 'rgba(255,233,168,0.5)' });
  }
  if (run.ghostT > 0 && !player.dead && Math.hypot(player.vx,player.vy) > 120) {
    for (const e of enemies) if (!e.dead && dist2(player.x,player.y,e.x,e.y) < 120*120) damageEnemy(e, effDmg()*3.6*dt, player.vx*0.25, player.vy*0.25);
  }
  // --- Bullets (spatial grid collision) ---
  for (const b of bullets) {
    if (b.homing) { const t = nearestEnemy(b.x, b.y, 720);
      if (t) { const a = Math.atan2(t.y - b.y, t.x - b.x), sp = Math.hypot(b.vx, b.vy) || 420;
        const ca = Math.atan2(b.vy, b.vx); let da = a - ca;
        while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
        const na = ca + clamp(da, -b.homing * dt, b.homing * dt);
        b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp; } }
    if (b.curve) { const ca = Math.cos(b.curve * dt), sa = Math.sin(b.curve * dt);
      const nvx = b.vx * ca - b.vy * sa; b.vy = b.vx * sa + b.vy * ca; b.vx = nvx; }
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (Math.random() < (b.mega ? 0.45 : 0.16))
      addParticles(b.x, b.y, b.mega ? '#c084fc' : '#ffd166', 1, 26, 0.26, b.mega ? 4.6 : 2.8);
    if (b.life <= 0) continue;
    const hitR = b.mega ? 13 : 7;
    gridNear(b.x, b.y, 80, e => {
      if (b.life <= 0 || e.dead || b.hit.includes(e.id)) return;
      const rr2 = e.r + hitR;
      if (dist2(b.x, b.y, e.x, e.y) < rr2 * rr2) {
        b.hit.push(e.id);
        const ka = Math.atan2(b.vy, b.vx);
        damageEnemy(e, b.dmg, Math.cos(ka) * (b.mega ? 460 : 230), Math.sin(ka) * (b.mega ? 460 : 230));
        if (b.splash) { rings.push({ x: b.x, y: b.y, r: 8, maxR: b.splash, life: 0.35, color: '#fb923c' });
          addParticles(b.x, b.y, '#fb923c', 18, 300, 0.45, 4);
          for (const o of enemies) if (!o.dead && o !== e && dist2(o.x, o.y, b.x, b.y) < (b.splash + o.r) ** 2) {
            const sa = Math.atan2(o.y - b.y, o.x - b.x);
            damageEnemy(o, b.dmg * 0.55, Math.cos(sa) * 200, Math.sin(sa) * 200); } }
        if (rings.length < 40) rings.push({ x: b.x, y: b.y, r: 3, maxR: b.mega ? 44 : 22, life: 0.2, color: b.mega ? '#c084fc' : '#ffd166' });
        if (b.pierce > 0) b.pierce--; else b.life = 0;
      }
    });
  }
  compact(bullets, b => b.life > 0 && b.x > -60 && b.x < WORLD_W + 60 && b.y > -60 && b.y < WORLD_H + 60);

  // --- Enemies ---
  for (const e of enemies) {
    if (e.dead) continue;
    e.flash = Math.max(0, e.flash - dt);
    e.touchCd = Math.max(0, e.touchCd - dt);
    const dx = player.x - e.x, dy = player.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    if (enemyDt <= 0) continue; // frozen solid
    let wantX = dx / d, wantY = dy / d;
    // ---- Quality AI: predictive, flanking, dodging (new types + apex) ----
    const SMART = ['stinger','weaver','raider','mirage','pikeman','reaver','hexer'];
    if (!player.dead && (SMART.includes(e.type) || e.apex) && e.type !== 'boss') {
      // Predictive intercept: aim where the hero is going, not where he is.
      const lead = clamp(d / Math.max(180, e.speed) * 0.62, 0, 0.55);
      const tx = player.x + player.vx * lead - e.x, ty = player.y + player.vy * lead - e.y;
      const tl = Math.hypot(tx, ty) || 1;
      wantX = tx / tl; wantY = ty / tl;
      const px = -wantY, py = wantX, side = e.flankSide || 1;
      if (e.type === 'stinger') { // very fast zigzag weave on approach
        const sw = Math.sin(run.t * 7.5 + e.wob) * (d > 260 ? 0.75 : 0.25);
        wantX += px * sw; wantY += py * sw;
      } else if (e.type === 'weaver' || e.type === 'hexer') { // ranged: hold band, strafe
        const band = e.type === 'hexer' ? 430 : 360;
        if (d < band - 90) { wantX = -wantX * 0.9 + px * side * 0.7; wantY = -wantY * 0.9 + py * side * 0.7; }
        else if (d < band + 110) { wantX = px * side; wantY = py * side; }
      } else if (e.type === 'raider' || e.type === 'reaver') { // flank orbit, cut in close
        if (d > 300) { wantX += px * side * 0.55; wantY += py * side * 0.55; }
        else if (d > 150) { wantX = wantX * 0.45 + px * side; wantY = wantY * 0.45 + py * side; }
      } else if (e.type === 'pikeman') { // hold spear range until the charge
        if (d < 300) { wantX = -wantX * 0.7 + px * side * 0.5; wantY = -wantY * 0.7 + py * side * 0.5; }
        else if (d < 430) { wantX = px * side * 0.8; wantY = py * side * 0.8; }
      } else if (e.type === 'mirage') { // erratic phase-steps sideways
        const sw = Math.sin(run.t * 4.2 + e.wob * 3) > 0.55 ? 1.1 : 0;
        wantX += px * side * sw; wantY += py * side * sw;
      }
      const wl = Math.hypot(wantX, wantY) || 1; wantX /= wl; wantY /= wl;
      // Bullet dodge: sidestep incoming hero bolts (cooldown-gated, fair).
      e.dodgeCd = Math.max(0, (e.dodgeCd || 0) - enemyDt);
      if (e.dodgeCd <= 0 && e.chargeT <= 0 && e.dashT <= 0) {
        for (const b of bullets) {
          if (b.life <= 0) continue;
          const bx = e.x - b.x, by = e.y - b.y, bd2 = bx * bx + by * by;
          if (bd2 > 190 * 190 || bd2 < 1) continue;
          const bs = Math.hypot(b.vx, b.vy) || 1;
          if ((b.vx * bx + b.vy * by) / (bs * Math.sqrt(bd2)) > 0.86) {
            const ds = (b.vx * by - b.vy * bx) > 0 ? -1 : 1;
            e.vx += -b.vy / bs * ds * 520; e.vy += b.vx / bs * ds * 520;
            e.dodgeCd = rr(1.1, 1.9);
            addParticles(e.x, e.y, e.color, 6, 160, 0.3, 3);
            break;
          }
        }
      }
      // Reaver triple-dash chain (each dash telegraphed).
      if (e.dashChain > 0 && e.chargeT <= 0 && e.dashT <= 0 && d < 760) {
        e.dashChain--; e.chargeT = 0.32;
        e.chargeX = wantX; e.chargeY = wantY;
        telegraphs.push({ kind:'chargepath', x:e.x, y:e.y, angle:Math.atan2(wantY, wantX),
          len:620, w:e.r * 1.7, t:0.32, max:0.32, color:e.color });
      }
    }
    if (e.type === 'bulwark' || e.type === 'dreadnought') { wantX *= 0.92; wantY *= 0.92; }
    if (e.type === 'shooter') {
      if (d < 240) { wantX = -wantX; wantY = -wantY; }
      else if (d < 310) { const px = -wantY, py = wantX; wantX = px * 0.7; wantY = py * 0.7; }
      e.shootCd -= enemyDt;
      if (e.shootCd <= 0 && d < 480 && !player.dead) {
        e.shootCd = 2.4;
        const a = Math.atan2(dy, dx);
        [-0.22,0,0.22].forEach(off=>{const aa=a+(run.t>240?off:0); pushEBullet({ x: e.x, y: e.y, vx: Math.cos(aa) * 285, vy: Math.sin(aa) * 285, life: 3.2, kind:'bullet', color:'#ffd166', dmg: Math.round(16*(1+run.t/400)) });});
        AudioSys.tone(430, 0.12, 'sine', 0.028, 190);
      }
    }
    // --- v14 crazy enemy behaviors ---
    if (e.type === 'worm') { const px=-wantY, py=wantX, sw=Math.sin(run.t*6+e.wob)*0.85;
      wantX+=px*sw; wantY+=py*sw; const l=Math.hypot(wantX,wantY)||1; wantX/=l; wantY/=l; }
    if (e.type === 'wraith') { // mirror hero movement + blink
      const pv=Math.hypot(player.vx,player.vy);
      if (pv>40) { wantX = wantX*0.35 - player.vx/pv*0.9; wantY = wantY*0.35 - player.vy/pv*0.9;
        const l=Math.hypot(wantX,wantY)||1; wantX/=l; wantY/=l; }
      e.blinkCd=(e.blinkCd??rr(2,3.4))-enemyDt;
      if (e.blinkCd<=0 && d>300) { e.blinkCd=rr(2.6,3.8);
        addParticles(e.x,e.y,e.color,22,260,0.4,4);
        const a=Math.atan2(dy,dx)+rr(-1.4,1.4);
        e.x=clamp(player.x-Math.cos(a)*rr(240,340),40,WORLD_W-40);
        e.y=clamp(player.y-Math.sin(a)*rr(240,340),40,WORLD_H-40); e.vx=e.vy=0; } }
    if (e.type === 'beetle') { // bomb beetle: fuse near hero, explode
      if (d<150 && !e.fuseT) e.fuseT=0.55;
      if (e.fuseT) { e.fuseT-=enemyDt; wantX*=0.25; wantY*=0.25;
        if (Math.floor(run.t*14)%2===0) addParticles(e.x,e.y-20,'#fde68a',2,120,0.25,3.5);
        if (e.fuseT<=0 && !e.dead) { e.exploded=true; killEnemy(e); } } }
    if (e.type === 'phalanx') { // shield wall: slow, buffs nearby allies
      wantX*=0.8; wantY*=0.8;
      if (!e.auraCd || run.t>e.auraCd) { e.auraCd=run.t+1;
        for (const o of enemies) if(!o.dead && o!==e && dist2(o.x,o.y,e.x,e.y)<340*340) o.buffT=1.2; } }
    if (e.buffT>0) { e.buffT-=enemyDt; wantX*=1.35; wantY*=1.35; }
    if (e.type === 'sniper') { // keeps range, telegraphed piercing shot
      if (d<560) { wantX=-wantX; wantY=-wantY; }
      else if (d>820) { /* approach */ }
      else { const px=-wantY, py=wantX; wantX=px*0.55; wantY=py*0.55; }
      e.shootCd-=enemyDt;
      if (e.shootCd<=0 && d<1050 && !player.dead) { e.shootCd=3.4;
        telegraphs.push({kind:'beamzone',x:e.x,y:e.y,angle:Math.atan2(dy,dx),len:1050,w:26,t:0.75,max:0.75,
          dmg:Math.round(26*(1+run.t/420)),color:'#e879f9'}); AudioSys.tone(880,0.15,'square',0.03,440); } }
    if (e.type === 'burrower') { // dives underground, erupts under hero
      e.burrowCd=(e.burrowCd??rr(1.5,3))-enemyDt;
      if (!e.under && e.burrowCd<=0 && d>260) { e.under=true; e.burrowCd=rr(1.6,2.4);
        addParticles(e.x,e.y,'#b45309',26,300,0.5,4.5); }
      else if (e.under) { wantX*=2.1; wantY*=2.1;
        if (Math.random()<0.5) addParticles(e.x,e.y,'#92400e',2,90,0.4,4);
        if (e.burrowCd<=0 || d<90) { e.under=false; e.burrowCd=rr(2.6,3.8);
          for (const off of [-0.25,0,0.25]) throwProjectile(e, 330, 20*(1+run.t/430), '#ef4444', 13, off, 'shoe');
          addParticles(e.x,e.y,'#f59e0b',40,380,0.6,4.5); shake=Math.max(shake,6); } } }
    if (e.type === 'healer') { // stays mid-range, heals wounded allies, flees hero
      if (d < 420) { wantX = -wantX; wantY = -wantY; }
      else if (d > 700) { /* approach horde */ }
      else { const px = -wantY, py = wantX; wantX = px * 0.6; wantY = py * 0.6; }
      e.healCd = (e.healCd ?? 1.2) - enemyDt;
      if (e.healCd <= 0) { e.healCd = 2.2;
        let healed = 0;
        for (const o of enemies) if (!o.dead && o !== e && o.hp < o.maxHp && dist2(o.x, o.y, e.x, e.y) < 460 * 460) {
          o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.06 + 18); healed++;
          addParticles(o.x, o.y - 20, '#4ade80', 4, 90, 0.5, 3.5);
          if (healed >= 6) break;
        }
        if (healed) rings.push({ x: e.x, y: e.y, r: 12, maxR: 300, life: 0.5, color: '#4ade80' });
      }
    }
    if (e.type === 'boss') {
      e.phaseT += enemyDt;
      e.shootCd -= enemyDt; e.beamCd = Math.max(0, (e.beamCd || 0) - enemyDt);
      const frac = e.hp / e.maxHp;
      const enraged = frac < 0.35, phase2 = frac < 0.65;
      const kind = e.kind || 'beam';
      const bdmg = Math.min(64, Math.round(e.dmg * 0.42));
      const bInt = Math.min(1.15, 0.62 + 0.08 * (e.bossNum || 1)); // first boss gentler, late bosses full intensity
      if (e.shootCd <= 0 && !player.dead) {
        if (kind === 'spiral' || kind === 'eclipse') {
          e.shootCd = (enraged ? 0.10 : phase2 ? 0.14 : 0.19) * 0.56 / bInt;
          e.spiralA += enraged ? 0.62 : 0.48;
          const arms = kind === 'eclipse' ? (enraged ? 7 : 5) : (enraged ? 6 : 4);
          for (let i = 0; i < arms; i++) { const a = e.spiralA + i / arms * TAU;
            pushEBullet({ x: e.x, y: e.y, vx: Math.cos(a) * 234 * bInt, vy: Math.sin(a) * 234 * bInt, life: 4.2, dmg: bdmg, spiral: i }); }
        } else if (kind === 'blink' || kind === 'phase') {
          e.shootCd = (enraged ? 0.65 : 0.95) * 0.56 / bInt;
          const n = enraged ? 28 : 20, a0 = Math.atan2(dy, dx);
          for (let i = 0; i < n; i++) { const a = a0 + (i / n - 0.5) * 3.4 + Math.sin(e.phaseT * 3 + i) * 0.08;
            pushEBullet({ x: e.x, y: e.y, vx: Math.cos(a) * 292 * bInt, vy: Math.sin(a) * 292 * bInt, life: 3.6, dmg: bdmg, spiral: kind === 'phase' ? i : undefined }); }
        } else if (kind === 'zigzag') {
          e.shootCd = (enraged ? 0.55 : 0.8) * 0.56 / bInt;
          for (const off of [-0.5, -0.25, 0, 0.25, 0.5]) { const a = Math.atan2(dy, dx) + off;
            pushEBullet({ x: e.x, y: e.y, vx: Math.cos(a) * 335 * bInt, vy: Math.sin(a) * 335 * bInt, life: 3.4, dmg: bdmg, spiral: 1 }); }
        } else if (kind === 'orbit') {
          e.shootCd = (enraged ? 0.8 : 1.1) * 0.56 / bInt;
          const n = enraged ? 38 : 28, a0 = e.phaseT * 1.7;
          for (let i = 0; i < n; i++) { if (i % 5 === 0) continue; const a = a0 + i / n * TAU;
            pushEBullet({ x: e.x, y: e.y, vx: Math.cos(a) * 242 * bInt, vy: Math.sin(a) * 242 * bInt, life: 4.0, dmg: bdmg }); }
        } else if (kind === 'mirror') {
          e.shootCd = (enraged ? 0.75 : 1.05) * 0.56 / bInt;
          const n = enraged ? 34 : 24, a0 = Math.atan2(dy, dx);
          for (let i = 0; i < n; i++) { const a = a0 + (i / n - 0.5) * 2.4;
            pushEBullet({ x: e.x, y: e.y, vx: Math.cos(a) * 265 * bInt, vy: Math.sin(a) * 265 * bInt, life: 3.4, dmg: bdmg }); }
        } else if (kind === 'summoner' || kind === 'gravity') {
          e.shootCd = (enraged ? 0.95 : 1.3) * 0.56 / bInt;
          const n = enraged ? 26 : 18, a0 = rr(0, TAU);
          for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU;
            pushEBullet({ x: e.x, y: e.y, vx: Math.cos(a) * 168 * bInt, vy: Math.sin(a) * 168 * bInt, life: 3.8, dmg: bdmg, homing: kind === 'gravity' ? 0.95 : 0.25 }); }
        } else if (kind === 'frost' || kind === 'chrono') {
          e.shootCd = (enraged ? 0.7 : 1.0) * 0.56 / bInt;
          const n = enraged ? 30 : 22, a0 = e.phaseT * (kind === 'chrono' ? -2.1 : 1.6);
          for (let i = 0; i < n; i++) { if (i % 6 === 0) continue; const a = a0 + i / n * TAU;
            pushEBullet({ x:e.x, y:e.y, vx:Math.cos(a)*225*bInt, vy:Math.sin(a)*225*bInt, life:4.2, dmg:bdmg, spiral:i }); }
        } else if (kind === 'voidmaw' || kind === 'stormking') {
          e.shootCd = (enraged ? 0.75 : 1.05) * 0.56 / bInt;
          const n = enraged ? 34 : 24, a0 = Math.atan2(dy, dx);
          for (let i = 0; i < n; i++) { const a = a0 + (i / n - 0.5) * 3.0;
            pushEBullet({ x:e.x, y:e.y, vx:Math.cos(a)*275*bInt, vy:Math.sin(a)*275*bInt, life:3.8, dmg:bdmg, homing: kind === 'voidmaw' ? 0.7 : 0.15 }); }
        } else if (kind === 'slam') {
          e.shootCd = (enraged ? 1.05 : 1.45) * 0.56 / bInt;
          for (let i = 0; i < (enraged ? 10 : 7); i++) { const a = rr(0, TAU);
            pushEBullet({ x: e.x, y: e.y, vx: Math.cos(a) * rr(135, 220) * bInt, vy: Math.sin(a) * rr(135, 220) * bInt, life: 3.2, dmg: bdmg + 6 }); }
        } else { // beam / charger: aimed bursts with gaps
          e.shootCd = (enraged ? 0.8 : 1.15) * 0.56 / bInt;
          const n = enraged ? 32 : 23, a0 = rr(0, TAU), gap = Math.atan2(dy, dx);
          for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU;
            let da = a - gap; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
            if (Math.abs(da) < 0.34) continue; // dodge gap toward hero
            pushEBullet({ x: e.x, y: e.y, vx: Math.cos(a) * 238 * bInt, vy: Math.sin(a) * 238 * bInt, life: 3.8, dmg: bdmg }); }
        }
        AudioSys.tone(175, 0.25, 'triangle', 0.07, 72);
      }
      // Signature mechanics per boss
      if (kind === 'mirror') {
        e.mirrorCd -= enemyDt;
        const mirrors = enemies.filter(o => !o.dead && o.mirror).length;
        if (e.mirrorCd <= 0 && mirrors < (enraged ? 4 : 3)) {
          e.mirrorCd = enraged ? 4 : 6;
          for (let i = 0; i < 2; i++) { const a = rr(0, TAU);
            const m = spawnEnemy('elite', clamp(e.x + Math.cos(a) * 240, 40, WORLD_W - 40), clamp(e.y + Math.sin(a) * 240, 40, WORLD_H - 40),
              { name: 'MIRROR', color: '#fde68a', hpMul: 0.22 });
            m.mirror = true; m.r = 42; }
          toast('MIRRORS RISE', '#fde68a');
        }
      }
      if (kind === 'gravity' && !player.dead) {
        const pull = (enraged ? 360 : 250) * clamp(1 - d / 900, 0, 1) * (d < 430 ? 0.2 : 1); // never drag hero into hug range
        player.vx -= dx / d * pull * enemyDt; player.vy -= dy / d * pull * enemyDt; // drag hero toward boss
      }
      if (kind === 'eclipse') run.eclipseDark = enraged ? 0.82 : phase2 ? 0.62 : 0.4;
      else if (run.eclipseDark) run.eclipseDark = 0;
      e.speed = ENEMY_TYPES.boss.speed * 2.15 * (kind === 'slam' ? 1.02 : kind === 'charger' ? 1.5 : kind === 'gravity' ? 1.05 : 1.28)
        * (kind === 'zigzag' ? 1.55 : kind === 'blink' ? 1.4 : kind === 'orbit' ? 1.38 : kind === 'phase' ? 1.3 : 1) * (frac < 0.18 ? 1.7 : enraged ? 1.45 : phase2 ? 1.25 : 1.0) * (1 + Math.min(0.9, run.t / 900));
    }
    // ---- Special attacks (telegraphed, dodgeable) ----
    e.atkCd -= enemyDt; e.stunT = Math.max(0, (e.stunT || 0) - enemyDt);
    if (e.burnT > 0) { e.burnT -= enemyDt; e.hp -= 26 * enemyDt; if (e.hp <= 0 && !e.dead) killEnemy(e); }
    const stunned = e.stunT > 0.35;
    if (e.chargeT > 0) { // telegraphed charge: hold, then lunge
      e.chargeT -= enemyDt;
      wantX = 0; wantY = 0;
      if (e.chargeT <= 0) { e.dashT = 0.34; const cs = e.type === 'stinger' ? 1080 : e.type === 'reaver' ? 980 : e.type === 'raider' ? 940 : e.type === 'pikeman' ? 900 : 760; e.vx = e.chargeX * cs; e.vy = e.chargeY * cs; AudioSys.dash(); }
    } else if (!stunned && !player.dead && e.atkCd <= 0) {
      if ((e.type === 'dasher' || e.type === 'elite') && d > 170 && d < 560) {
        e.atkCd = rr(3.2, 4.6); e.chargeT = 0.45; e.chargeX = dx / d; e.chargeY = dy / d;
        telegraphs.push({ kind: 'chargepath', x: e.x, y: e.y, angle: Math.atan2(dy, dx), len: 560, w: e.r * 1.5, t: 0.45, max: 0.45, color: '#fb7185' });
      } else if ((e.type === 'tank' || e.type === 'warden') && d < 430) {
        e.atkCd = rr(4.2, 6);
        telegraphs.push({ kind: 'slam', x: player.x, y: player.y, r: 112, t: 1.0, max: 1.0, dmg: e.dmg, color: '#f97316' });
      } else if (e.type === 'shooter' && d < 560 && run.t > 90) {
        e.atkCd = rr(4.6, 6.4);
        const n = 14, a0 = rr(0, TAU);
        for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU;
          pushEBullet({ x: e.x, y: e.y, vx: Math.cos(a) * 215, vy: Math.sin(a) * 215, life: 3.6, dmg: 15, spiral: i }); }
        AudioSys.tone(520, 0.2, 'sine', 0.03, 260);
      } else if (e.type === 'summoner' && d < 700) {
        e.atkCd = rr(5, 7);
        telegraphs.push({ kind: 'summon', x: e.x, y: e.y, r: 74, t: 0.75, max: 0.75, color: '#8b5cf6' });
      } else if (e.type === 'boss') {
        const frac = e.hp / e.maxHp, enraged = frac < 0.35;
        e.atkCd = (frac < 0.18 ? rr(0.5, 0.7) : enraged ? rr(0.65, 0.9) : rr(0.9, 1.25)) / (1 + Math.min(0.7, run.t / 900)); // boss attacks x2 as often
        const kind = e.kind || 'beam', roll = rand();
        const lineAtk = (ang, len, w, warn) => { e.chargeT = warn; e.chargeX = Math.cos(ang); e.chargeY = Math.sin(ang);
          telegraphs.push({ kind: 'chargepath', x: e.x, y: e.y, angle: ang, len, w, t: warn, max: warn, color: '#fb7185' }); };
        const slamAt = (x, y, r, warn) => telegraphs.push({ kind: 'slam', x, y, r, t: warn, max: warn, dmg: Math.min(96, Math.round(e.dmg * 0.68)), color: '#e11d48' });
        if (kind === 'beam') {
          if (roll < 0.55) { e.laserWarnT = 0.9; e.laserA = Math.atan2(dy, dx); AudioSys.bossWarn(); subtoast('BEAM — move out of the line!'); }
          else if (roll < 0.8) { // cross of damaging rectangles
            const a0 = Math.atan2(dy, dx);
            for (const off of [0, Math.PI / 2]) telegraphs.push({ kind: 'beamzone', x: e.x, y: e.y, angle: a0 + off, len: 820, w: 74, t: 0.85, max: 0.85, dmg: Math.min(92, Math.round(e.dmg * 0.62)), color: '#e11d48', both: true });
            AudioSys.horn();
          } else slamAt(player.x, player.y, 175, 0.9);
        } else if (kind === 'charger') {
          if (roll < 0.65) lineAtk(Math.atan2(dy, dx), 780, e.r * 1.9, 0.55);
          else { slamAt(e.x, e.y, 240, 0.8); slamAt(player.x, player.y, 165, 1.0); }
        } else if (kind === 'spiral') {
          if (roll < 0.5) { const n = enraged ? 36 : 26, a0 = rr(0, TAU);
            for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU;
              pushEBullet({ x: e.x, y: e.y, vx: Math.cos(a) * 205, vy: Math.sin(a) * 205, life: 4.4, dmg: Math.min(64, Math.round(e.dmg * 0.42)), spiral: i }); }
          } else if (roll < 0.8) slamAt(player.x, player.y, 185, 0.9);
          else lineAtk(Math.atan2(dy, dx), 720, 86, 0.6);
        } else if (kind === 'slam') {
          const n = enraged ? 5 : 3;
          for (let i = 0; i < n; i++) slamAt(clamp(player.x + rr(-260, 260), 60, WORLD_W - 60), clamp(player.y + rr(-200, 200), 60, WORLD_H - 60), rr(145, 205), 0.95);
          if (roll < 0.4) lineAtk(Math.atan2(dy, dx), 760, e.r * 2.1, 0.65);
        } else if (kind === 'mirror') {
          if (roll < 0.45) { e.laserWarnT = 0.9; e.laserA = Math.atan2(dy, dx); AudioSys.bossWarn(); }
          else if (roll < 0.75) { for (const off of [-0.5, 0, 0.5])
            telegraphs.push({ kind: 'beamzone', x: e.x, y: e.y, angle: Math.atan2(dy, dx) + off, len: 760, w: 64, t: 0.8, max: 0.8, dmg: Math.min(88, Math.round(e.dmg * 0.60)), color: '#e11d48' }); }
          else slamAt(player.x, player.y, 180, 0.9);
        } else if (kind === 'summoner') {
          if (roll < 0.55) telegraphs.push({ kind: 'summon', x: e.x, y: e.y, r: 130, t: 0.8, max: 0.8, boss: true, color: '#8b5cf6' });
          else if (roll < 0.8) { slamAt(player.x, player.y, 190, 0.9); slamAt(player.x + rr(-300,300), player.y + rr(-220,220), 150, 1.1); }
          else lineAtk(Math.atan2(dy, dx), 740, 92, 0.6);
        } else if (kind === 'gravity') {
          if (roll < 0.5) { for (const off of [-0.65, 0, 0.65])
            telegraphs.push({ kind: 'beamzone', x: e.x, y: e.y, angle: Math.atan2(dy, dx) + off, len: 800, w: 58, t: 0.85, max: 0.85, dmg: Math.min(88, Math.round(e.dmg * 0.60)), color: '#059669' }); }
          else if (roll < 0.8) telegraphs.push({ kind: 'summon', x: e.x, y: e.y, r: 110, t: 0.8, max: 0.8, boss: true, color: '#059669' });
          else slamAt(player.x, player.y, 200, 0.95);
        } else if (kind === 'blink') {
          if (roll < 0.45) { // honest telegraph: shown path is the real charge path
            const real = Math.atan2(dy, dx);
            telegraphs.push({ kind: 'chargepath', x: e.x, y: e.y, angle: real, len: 760, w: 70, t: 0.75, max: 0.75, color: '#22d3ee' });
            e.chargeT = 0.75; e.chargeX = Math.cos(real); e.chargeY = Math.sin(real);
          } else if (roll < 0.75) { slamAt(player.x, player.y, 175, 0.8); slamAt(player.x + rr(-340,340), player.y + rr(-240,240), 145, 1.0); }
          else { e.laserWarnT = 0.8; e.laserA = Math.atan2(dy, dx); AudioSys.bossWarn(); }
        } else if (kind === 'zigzag') {
          if (roll < 0.55) { for (let i = 0; i < 4; i++) slamAt(clamp(player.x + (i - 1.5) * 230, 60, WORLD_W - 60), clamp(player.y + ((i % 2) ? 190 : -190), 60, WORLD_H - 60), 140, 0.75 + i * 0.14); }
          else if (roll < 0.82) lineAtk(Math.atan2(dy, dx) + rr(-0.5, 0.5), 860, 82, 0.5);
          else telegraphs.push({ kind: 'summon', x: e.x, y: e.y, r: 110, t: 0.8, max: 0.8, boss: true, color: '#84cc16' });
        } else if (kind === 'orbit') {
          if (roll < 0.5) { for (const off of [-0.9, -0.45, 0, 0.45, 0.9])
            telegraphs.push({ kind: 'beamzone', x: e.x, y: e.y, angle: Math.atan2(dy, dx) + off, len: 900, w: 54, t: 0.85, max: 0.85, dmg: Math.min(88, Math.round(e.dmg * 0.60)), color: '#f472b6' }); }
          else if (roll < 0.8) { const n = enraged ? 36 : 26, a0 = rr(0, TAU);
            for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU;
              pushEBullet({ x: e.x, y: e.y, vx: Math.cos(a) * 225, vy: Math.sin(a) * 225, life: 4.2, dmg: Math.min(64, Math.round(e.dmg * 0.42)), spiral: i }); } }
          else slamAt(player.x, player.y, 205, 0.9);
        } else if (kind === 'phase') {
          if (roll < 0.4) { e.phaseShiftT = 1.4; slamAt(player.x, player.y, 210, 0.9); slamAt(e.x, e.y, 240, 1.05); }
          else if (roll < 0.72) { for (const off of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4])
            telegraphs.push({ kind: 'beamzone', x: e.x, y: e.y, angle: Math.atan2(dy, dx) + off, len: 880, w: 58, t: 0.85, max: 0.85, dmg: Math.min(92, Math.round(e.dmg * 0.62)), color: '#e0e7ff', both: true }); }
          else lineAtk(Math.atan2(dy, dx), 880, 96, 0.55);
        } else if (kind === 'frost') {
          if (roll < 0.45) { for (const off of [-0.6,-0.3,0,0.3,0.6])
            telegraphs.push({ kind:'beamzone', x:e.x, y:e.y, angle:Math.atan2(dy,dx)+off, len:860, w:56, t:0.85, max:0.85, dmg:Math.min(90,Math.round(e.dmg*0.6)), color:'#a5f3fc' }); }
          else if (roll < 0.75) { slamAt(player.x,player.y,190,0.9); slamAt(player.x+rr(-320,320),player.y+rr(-240,240),155,1.05); }
          else lineAtk(Math.atan2(dy,dx), 840, 92, 0.55);
        } else if (kind === 'voidmaw') {
          if (player.dashT <= 0 && d < 900) { player.vx += dx/d*520; player.vy += dy/d*520; }
          if (roll < 0.5) slamAt(player.x,player.y,215,0.95);
          else if (roll < 0.8) telegraphs.push({ kind:'summon', x:e.x, y:e.y, r:125, t:0.8, max:0.8, boss:true, color:'#f43f5e' });
          else lineAtk(Math.atan2(dy,dx), 800, 120, 0.6);
        } else if (kind === 'stormking') {
          if (roll < 0.5) { for (let i=0;i<5;i++) slamAt(clamp(player.x+rr(-420,420),60,WORLD_W-60), clamp(player.y+rr(-320,320),60,WORLD_H-60), 135, 0.7+i*0.13); }
          else if (roll < 0.8) lineAtk(Math.atan2(dy,dx), 900, 84, 0.5);
          else { e.laserWarnT = 0.85; e.laserA = Math.atan2(dy,dx); AudioSys.bossWarn(); }
        } else if (kind === 'chrono') {
          if (roll < 0.4) { e.phaseShiftT = 1.3; for (const off of [0,Math.PI/3,2*Math.PI/3])
            telegraphs.push({ kind:'beamzone', x:e.x, y:e.y, angle:Math.atan2(dy,dx)+off, len:900, w:54, t:0.85, max:0.85, dmg:Math.min(92,Math.round(e.dmg*0.62)), color:'#c084fc', both:true }); }
          else if (roll < 0.72) { slamAt(player.x,player.y,200,0.85); slamAt(e.x,e.y,250,1.0); }
          else lineAtk(Math.atan2(dy,dx), 920, 96, 0.5);
        } else { // eclipse: everything, enrage worse
          if (roll < 0.35) { e.laserWarnT = 0.85; e.laserA = Math.atan2(dy, dx); AudioSys.bossWarn(); subtoast('ECLIPSE BEAM — move!'); }
          else if (roll < 0.6) { slamAt(player.x, player.y, 200, 0.9); slamAt(e.x, e.y, 260, 1.0); }
          else if (roll < 0.82) lineAtk(Math.atan2(dy, dx), 820, 110, 0.55);
          else telegraphs.push({ kind: 'summon', x: e.x, y: e.y, r: 120, t: 0.8, max: 0.8, boss: true, color: '#7c3aed' });
        }
      }
    }
    if (e.type === 'summoner') {
      e.summonCd -= enemyDt;
      if (e.summonCd <= 0) { e.summonCd = 5.5; for (let i = 0; i < 2; i++) spawnEnemy('mini', e.x + rr(-50, 50), e.y + rr(-50, 50)); }
    }
    // Boss beam: long telegraph, then a narrower, slower, weaker sweep
    // with safe gaps. Damage is a fraction of contact damage.
    if (e.laserWarnT > 0) {
      e.laserWarnT -= enemyDt;
      if (e.laserWarnT <= 0) { e.laserT = 1.5; e.beamCd = 0; AudioSys.zap(); }
    } else if (e.laserT > 0) {
      e.laserT -= enemyDt;
      e.laserA += enemyDt * (e.hp < e.maxHp * 0.18 ? 0.78 : e.hp < e.maxHp * 0.35 ? 0.62 : 0.46) * (e.id % 2 ? 1 : -1);
      if (!player.dead && d < 820 && e.beamCd <= 0) {
        const lx = Math.cos(e.laserA), ly = Math.sin(e.laserA);
        const along = dx * lx + dy * ly, perp = Math.abs(dx * -ly + dy * lx);
        if (along > 30 && along < 820 && perp < 34 + player.r * 0.4) {
          e.beamCd = 0.45;
          hurtPlayer(Math.min(80, Math.round(e.dmg * 0.5)), 'laser', true, (e.name || 'the boss') + ' beam'); // real beam damage, ticked, dodgeable
          addParticles(player.x, player.y, '#fb7185', 16, 260, 0.4, 4);
        }
      }
    }
    if (e.type === 'goblin') { wantX = -wantX; wantY = -wantY; }
    if (e.type === 'boss' && !stunned) {
      const bk = e.kind || 'beam', bt = e.phaseT || 0;
      // v17.1 toned-down movement: bosses reposition rarely, with a readable
      // 0.5s windup telegraph first. Difficulty stays in attacks/base speed.
      e.moveCd = (e.moveCd ?? rr(3.5, 5.0)) - enemyDt;
      if (e.moveWarnT > 0) { e.moveWarnT -= enemyDt; e.vx *= 0.86; e.vy *= 0.86; }
      else if (e.moveCd <= 0 && !player.dead && e.chargeT <= 0) {
        e.moveWarnT = 0.5; e.moveSide = rand() < 0.5 ? -1 : 1;
        const warnA = Math.atan2(dy, dx) + (['beam','charger','gravity','orbit'].includes(bk) ? e.moveSide * Math.PI / 2 : 0);
        telegraphs.push({ kind: 'chargepath', x: e.x, y: e.y, angle: warnA, len: 280, w: e.r * 1.3, t: 0.5, max: 0.5, color: e.color });
        rings.push({ x: e.x, y: e.y, r: 10, maxR: e.r * 2.4, life: 0.5, color: e.color });
      }
      if (e.moveWarnT !== undefined && e.moveWarnT <= 0 && e.moveCd <= 0 && !player.dead && e.chargeT <= 0) {
        const enr = e.hp < e.maxHp * 0.35;
        e.moveCd = enr ? rr(3.2, 4.2) : rr(4.5, 6.0);
        e.moveWarnT = undefined;
        const px2 = -wantY, py2 = wantX, side = e.moveSide || 1;
        const dash = (vx, vy, dur) => { if (d < 430 && bk !== 'charger' && bk !== 'slam') { const inw = vx * wantX + vy * wantY; if (inw > 0) { vx -= wantX * inw; vy -= wantY * inw; } } // no dashing into hug range
          e.vx = vx; e.vy = vy; e.dashT = dur || 0.30;
          addParticles(e.x, e.y, e.color, 26, 300, 0.45, 4.5); AudioSys.dash(); };
        const teleport = (dist, spread) => { addParticles(e.x, e.y, e.color, 40, 340, 0.5, 4.5);
          const ba = Math.atan2(dy, dx) + rr(-spread, spread);
          e.x = clamp(player.x - Math.cos(ba) * dist, 50, WORLD_W - 50);
          e.y = clamp(player.y - Math.sin(ba) * dist, 50, WORLD_H - 50);
          if (run.arena) { const adx = e.x - run.arena.x, ady = e.y - run.arena.y, ad = Math.hypot(adx, ady), maxD = run.arena.r - e.r - 30;
            if (ad > maxD && ad > 0.01) { e.x = run.arena.x + adx / ad * maxD; e.y = run.arena.y + ady / ad * maxD; } }
          e.vx = Math.cos(ba) * 200; e.vy = Math.sin(ba) * 200; e.dashT = 0.22;
          rings.push({ x: e.x, y: e.y, r: 10, maxR: 210, life: 0.45, color: e.color }); AudioSys.dash(); };
        if (bk === 'beam') dash(px2 * side * 520, py2 * side * 520); // sidestep feint
        else if (bk === 'charger') { dash(px2 * side * 480, py2 * side * 480, 0.24); // fake-out, then real charge telegraph
          e.chargeT = 0.75; e.chargeX = dx / d; e.chargeY = dy / d;
          telegraphs.push({ kind: 'chargepath', x: e.x, y: e.y, angle: Math.atan2(dy, dx), len: 820, w: e.r * 1.9, t: 0.75, max: 0.75, color: '#fb7185' }); }
        else if (bk === 'spiral') dash((wantX * 0.55 + px2 * side) * 500, (wantY * 0.55 + py2 * side) * 500, 0.38); // spiral dash arc
        else if (bk === 'slam') { dash((wantX + px2 * side * 0.85) * 620, (wantY + py2 * side * 0.85) * 620, 0.38); // leap past hero, not onto him // leap at hero, slam on landing zone
          telegraphs.push({ kind: 'slam', x: clamp(e.x + wantX * 330, 60, WORLD_W - 60), y: clamp(e.y + wantY * 330, 60, WORLD_H - 60), r: 200, t: 0.85, max: 0.85, dmg: Math.min(96, Math.round(e.dmg * 0.68)), color: '#e11d48' }); }
        else if (bk === 'mirror') teleport(rr(430, 550), 1.2);
        else if (bk === 'summoner') { teleport(rr(480, 620), 0.7);
          telegraphs.push({ kind: 'summon', x: e.x, y: e.y, r: 120, t: 0.8, max: 0.8, boss: true, color: '#8b5cf6' }); }
        else if (bk === 'gravity') dash((px2 * side - wantX * 0.4) * 500, (py2 * side - wantY * 0.4) * 500, 0.36); // orbit strafe
        else if (bk === 'eclipse') teleport(rr(460, 580), 1.4);
        else if (bk === 'blink') teleport(rr(410, 530), 0.8);
        else if (bk === 'zigzag') dash((wantX + px2 * side * 1.3) * 540, (wantY + py2 * side * 1.3) * 540, 0.26);
        else if (bk === 'orbit') dash(px2 * side * 560, py2 * side * 560, 0.32); // strafe reversal
        else if (bk === 'phase') { e.phaseShiftT = 1.15; teleport(rr(440, 560), 1.1); }
      }
      if (bk === 'zigzag') { const px2 = -wantY, py2 = wantX, sw = Math.sin(bt * 3.4 + e.wob) * 0.7;
        wantX += px2 * sw; wantY += py2 * sw; const l = Math.hypot(wantX, wantY) || 1; wantX /= l; wantY /= l; }
      else if (bk === 'orbit') { const px2 = -wantY, py2 = wantX, dir = Math.sin(bt * 0.45 + e.wob) > 0 ? 1 : -1;
        const radial = d > 520 ? 0.75 : d < 360 ? -0.65 : 0.08;
        wantX = wantX * radial + px2 * dir * 0.6; wantY = wantY * radial + py2 * dir * 0.6; } // v17.1: slower strafe, not full-speed circling
      else if (bk === 'blink') { /* v17.1: repositions only via the warned move timer above */ }
      else if (bk === 'phase') { e.phaseShiftT = (e.phaseShiftT || 0) - enemyDt;
        if (e.phaseShiftT <= -2.4) { e.phaseShiftT = 1.15; toast('PHASELESS SAINT PHASES', '#e0e7ff'); }
        e.phased = e.phaseShiftT > 0;
        const px2 = -wantY, py2 = wantX, sw = Math.cos(bt * 1.8) * 0.45;
        wantX += px2 * sw; wantY += py2 * sw; const l = Math.hypot(wantX, wantY) || 1; wantX /= l; wantY /= l; }
      else if (bk === 'charger') { const px2 = -wantY, py2 = wantX, sw = Math.sin(bt * 2.2) * 0.2;
        wantX += px2 * sw; wantY += py2 * sw; }
    }
    if (e.type === 'boss' && !stunned && e.chargeT <= 0 && !player.dead) {
      // Fight cycle, repeating: STALK at distance -> APPROACH -> ATTACK window
      // (hero dodges + hits back) -> RETREAT -> repeat. Telegraphed charge/slam
      // (chargeT/dashT) remain the only lunges; boss never just hugs the hero.
      const bk2 = e.kind || 'beam', bt2 = e.phaseT || 0;
      const closeKind = (bk2 === 'charger' || bk2 === 'slam') ? 70 : 0;
      e.cycleT = (e.cycleT ?? 0) - enemyDt;
      if (!e.cyclePhase) { e.cyclePhase = 'stalk'; e.cycleT = 2.6; }
      if (e.cycleT <= 0) {
        if (e.cyclePhase === 'stalk') { e.cyclePhase = 'approach'; e.cycleT = 1.7;
          rings.push({ x: e.x, y: e.y, r: 12, maxR: e.r * 2.6, life: 0.55, color: '#ff2d40' }); AudioSys.horn(); }
        else if (e.cyclePhase === 'approach') { e.cyclePhase = 'attack'; e.cycleT = 2.2; e.atkCd = Math.min(e.atkCd, 0.05); }
        else if (e.cyclePhase === 'attack') { e.cyclePhase = 'retreat'; e.cycleT = 1.9; }
        else { e.cyclePhase = 'stalk'; e.cycleT = rr(2.2, 3.2); }
      }
      const target = e.cyclePhase === 'stalk' ? 540 - closeKind
        : e.cyclePhase === 'approach' ? 270 - closeKind
        : e.cyclePhase === 'attack' ? 150 - closeKind
        : 580 - closeKind; // retreat
      const radial = clamp((d - target) / 170, -1.2, 1.15);
      const tangDir = Math.sin(bt2 * 0.21 + (e.wob || 0)) > 0 ? 1 : -1;
      const tang = (e.cyclePhase === 'attack' ? 0.75 : 0.5) * tangDir;
      const rx = dx / d, ry = dy / d;
      wantX = rx * radial + (-ry) * tang;
      wantY = ry * radial + rx * tang;
      const wl = Math.hypot(wantX, wantY) || 1; wantX /= wl; wantY /= wl;
      if (d < 235 && e.cyclePhase !== 'attack') { wantX = -rx; wantY = -ry; } // hard back-off outside attack window
    }
    if (hasMutator('gravity') && !player.dead) { player.vx += Math.sin(run.t * 0.7) * 55 * dt; player.vy += Math.cos(run.t * 0.55) * 55 * dt; }
    // Anti-overlap separation: chaotic horde, but bodies don't stack into
    // one unreadable blob. No formations — just personal space.
    gridNear(e.x, e.y, e.r + 95, o => {
      if (o === e || o.dead) return;
      let sx = e.x - o.x, sy = e.y - o.y;
      let sd2 = sx * sx + sy * sy;
      const min = (e.r + o.r) * 1.62 + 8;
      if (sd2 < min * min) {
        if (sd2 < 0.01) { const a = (e.id * 2.399963) % TAU; sx = Math.cos(a); sy = Math.sin(a); sd2 = 1; }
        const sd = Math.sqrt(sd2), push = (min - sd) * 0.62;
        const wgt = o.type === 'boss' ? 1 : o.type === 'elite' ? 0.8 : 0.55;
        e.x += sx / sd * push * wgt; e.y += sy / sd * push * wgt;
        e.vx += sx / sd * 560 * enemyDt; e.vy += sy / sd * 560 * enemyDt;
      }
    });
    if (e.encircleT > 0 && e.type !== 'boss') { // orbit the hero, cut off escape
      const px2 = -wantY, py2 = wantX, side = e.id % 2 ? 1 : -1;
      const radial = d > 330 ? 0.85 : d < 210 ? -0.55 : 0.08;
      wantX = wantX * radial + px2 * side; wantY = wantY * radial + py2 * side;
      const wl2 = Math.hypot(wantX, wantY) || 1; wantX /= wl2; wantY /= wl2;
    }
    const steer = stunned ? 0.25 : 3.4;
    const abF = (e.abWarn > 0 ? 0.30 : e.abBoostT > 0 ? 1.55 : 1) * (run.curseT > 0 && e.type !== 'boss' ? 1.14 : 1); // telegraph crouch, then surge
    if (e.dashT > 0) { e.dashT -= enemyDt; }
    else {
      e.vx += (wantX * e.speed * abF - e.vx) * Math.min(1, enemyDt * steer);
      e.vy += (wantY * e.speed * abF - e.vy) * Math.min(1, enemyDt * steer);
    }
    const frostF = e.frostT > 0 ? 0.55 : 1; e.frostT = Math.max(0, (e.frostT || 0) - enemyDt);
    e.x = clamp(e.x + (e.vx + (e.kbx || 0)) * enemyDt * frostF, 16, WORLD_W - 16);
    e.y = clamp(e.y + (e.vy + (e.kby || 0)) * enemyDt * frostF, 16, WORLD_H - 16);
    const kbDecay = Math.exp(-5.5 * enemyDt); // ~1/5.5s of travel: bullet ~42px, BONK ~260px
    e.kbx = (e.kbx || 0) * kbDecay; e.kby = (e.kby || 0) * kbDecay;
    if (Math.abs(e.kbx) < 4) e.kbx = 0; if (Math.abs(e.kby) < 4) e.kby = 0;
    // Soft hero collision: enemy is pushed out, hero is never pinned.
    {
      const hx = e.x - player.x, hy = e.y - player.y;
      const hd = Math.hypot(hx, hy), minD = e.r + player.r - 3;
      if (!player.dead && hd > 0.01 && hd < minD) {
        const pushOut = 1; // boss included: body never rests on the hero
        e.x += hx / hd * (minD - hd) * pushOut;
        e.y += hy / hd * (minD - hd) * pushOut;
        e.vx += hx / hd * 190 * enemyDt; e.vy += hy / hd * 190 * enemyDt;
        if (e.type === 'boss') { const vr = e.vx * -hx / hd + e.vy * -hy / hd;
          if (vr > 0) { e.vx += hx / hd * vr; e.vy += hy / hd * vr; } }
      }
      const touchR = e.r + player.r + (e.type === 'boss' ? 30 : 2);
      if (!player.dead && e.touchCd <= 0 && hd < touchR) {
        const hpBefore = player.hp;
        hurtPlayer(e.dmg, e.type === 'boss' ? 'boss' : 'contact', false, e.name || ('a ' + e.type));
        // Only consume the touch cooldown if damage actually landed; a boss
        // hit swallowed by i-frames/contactCd retries instead of vanishing.
        e.touchCd = player.hp < hpBefore ? 0.7 : 0.15;
        e.vx -= wantX * 170; e.vy -= wantY * 170;
      }
    }
  }
  compact(enemies, e => !e.dead);
  if (run.boss && run.boss.dead) run.boss = null;

  // --- Telegraphs resolve ---
  for (const tg of telegraphs) {
    tg.t -= dt;
    if (tg.t > 0) continue;
    if (tg.kind === 'meteor') {
      shake = Math.max(shake, 7); AudioSys.nova();
      rings.push({ x: tg.x, y: tg.y, r: 12, maxR: tg.r * 1.3, life: 0.5, color: tg.color });
      addParticles(tg.x, tg.y, '#fb923c', 36, 360, 0.6, 4.4);
      for (const e of enemies) if (!e.dead && dist2(e.x,e.y,tg.x,tg.y) < (tg.r+e.r)**2) damageEnemy(e, tg.dmg, 0, 0);
      if (tg.hostile && !player.dead && dist2(player.x, player.y, tg.x, tg.y) < (tg.r + player.r * 0.4) ** 2)
        hurtPlayer(tg.playerDmg || 24, 'slam', true, 'a meteor');
    } else if (tg.kind === 'slam') {
      shake = Math.max(shake, 9); AudioSys.nova();
      rings.push({ x: tg.x, y: tg.y, r: 12, maxR: tg.r * 1.25, life: 0.5, color: tg.color });
      rings.push({ x: tg.x, y: tg.y, r: 8, maxR: tg.r * 1.7, life: 0.65, color: '#ffffff' });
      rings.push({ x: tg.x, y: tg.y, r: 20, maxR: tg.r * 0.9, life: 0.4, color: tg.color });
      addParticles(tg.x, tg.y, tg.color, 42, 380, 0.6, 4.4);
      if (!player.dead && dist2(player.x, player.y, tg.x, tg.y) < (tg.r + player.r * 0.4) ** 2)
        hurtPlayer(tg.dmg, 'slam', true, 'a slam circle');
    } else if (tg.kind === 'beamzone') {
      // Glowing beam resolves into a real damage zone.
      AudioSys.zap(); shake = Math.max(shake, 6);
      const lx = Math.cos(tg.angle), ly = Math.sin(tg.angle);
      for (let dd = 30; dd < tg.len; dd += 55)
        addParticles(tg.x + lx * dd, tg.y + ly * dd, tg.color, 3, 190, 0.4, 4);
      if (!player.dead && tg.dmg) {
        const dx = player.x - tg.x, dy = player.y - tg.y;
        const along = dx * lx + dy * ly, perp = Math.abs(dx * -ly + dy * lx);
        const inLen = tg.both ? Math.abs(along) < tg.len : (along > -10 && along < tg.len);
        if (inLen && perp < tg.w / 2 + player.r * 0.45) hurtPlayer(tg.dmg, 'line', true, 'a beam zone');
      }
    } else if (tg.kind === 'summon') {
      const n = tg.boss ? 7 : 4;
      for (let i = 0; i < n; i++) { const a = i / n * TAU;
        spawnEnemy(tg.boss && i % 3 === 0 ? 'dasher' : 'mini',
          clamp(tg.x + Math.cos(a) * 80, 30, WORLD_W - 30),
          clamp(tg.y + Math.sin(a) * 80, 30, WORLD_H - 30)); }
      rings.push({ x: tg.x, y: tg.y, r: 10, maxR: tg.r * 1.5, life: 0.5, color: tg.color });
      AudioSys.zap();
    }
  }
  compact(telegraphs, tg => tg.t > 0);

  // --- Enemy bullets (slowed by slow-mo too) ---
  const ebDt = dt * (run.slowT > 0 ? 0.45 : 1) * (run.freezeT > 0 ? 0.25 : 1) * (run.dilationT > 0 ? 0.35 : 1);
  for (const b of ebullets) {
    if (b.homing && !player.dead) { const a = Math.atan2(player.y - b.y, player.x - b.x), sp = Math.hypot(b.vx, b.vy) || 220;
      b.vx += Math.cos(a) * b.homing * 260 * ebDt; b.vy += Math.sin(a) * b.homing * 260 * ebDt;
      const ns = Math.hypot(b.vx, b.vy) || 1; b.vx = b.vx / ns * sp; b.vy = b.vy / ns * sp; }
    if (b.spiral !== undefined) { const ca = Math.cos(0.9 * ebDt), sa = Math.sin(0.9 * ebDt);
      const nvx = b.vx * ca - b.vy * sa; b.vy = b.vx * sa + b.vy * ca; b.vx = nvx; }
    if (b.splitT !== undefined) { b.splitT -= ebDt;
      if (b.splitT <= 0) { b.splitT = undefined;
        const ba = Math.atan2(b.vy, b.vx), bs = Math.hypot(b.vx, b.vy);
        for (const off of [-0.55, 0.55]) pushEBullet({ x:b.x, y:b.y,
          vx:Math.cos(ba + off) * bs * 0.92, vy:Math.sin(ba + off) * bs * 0.92,
          life:2.2, dmg:Math.round(b.dmg * 0.7), color:b.color, r:10, thrown:true, kind:'bottle' });
        addParticles(b.x, b.y, b.color, 14, 220, 0.4, 3.6);
      } }
    b.x += b.vx * ebDt; b.y += b.vy * ebDt; b.life -= ebDt;
    if (!player.dead && b.life > 0 && dist2(b.x, b.y, player.x, player.y) < (player.r + (b.r || 6)) ** 2) {
      b.life = 0; hurtPlayer(b.dmg, b.rain ? 'rain' : 'bullet');
    }
  }
  compact(ebullets, b => b.life > 0);

  // --- Power-ups ---
  for (const p of powerups) {
    p.t += dt * 3.2; p.life -= dt;
    if (!player.dead && dist2(p.x, p.y, player.x, player.y) < (player.r + 30) ** 2) {
      p.got = true;
      applyPowerup(p);
    }
  }
  compact(powerups, p => !p.got && p.life > 0);

  // --- XP gems (magnet + vacuum); merge overflow so counts stay bounded ---
  if (gems.length > 350) {
    let total = 0, cxm = 0, cym = 0; const take = gems.length - 200;
    for (let i = 0; i < take; i++) { total += gems[i].v; cxm += gems[i].x; cym += gems[i].y; }
    gems.splice(0, take);
    while (total > 0) { const v = Math.min(500, total); total -= v;
      gems.push({ x: cxm / take + rr(-30, 30), y: cym / take + rr(-30, 30), vx: 0, vy: 0, v, t: rr(0, TAU) }); }
  }
  const magnetR = Math.min(260, stats.magnet);
  for (const g of gems) {
    g.t += dt * 4;
    const dx = player.x - g.x, dy = player.y - g.y;
    const d = Math.hypot(dx, dy) || 1;
    if (!player.dead && (run.vacuumT > 0 || d < magnetR)) {
      // v17 smooth steering: velocity eases toward a capped homing speed,
      // step never overshoots the hero — golden chunks glide in, no jitter.
      const want = run.vacuumT > 0 ? 1700 : 520 + 420 * (1 - d / magnetR);
      const k = Math.min(1, dt * 7);
      g.vx += (dx / d * want - g.vx) * k;
      g.vy += (dy / d * want - g.vy) * k;
    } else { g.vx *= Math.max(0, 1 - dt * 3); g.vy *= Math.max(0, 1 - dt * 3); }
    let mx = g.vx * dt, my = g.vy * dt;
    const step = Math.hypot(mx, my);
    if (step > d) { mx *= d / step; my *= d / step; }
    g.x += mx; g.y += my;
    if (!player.dead && Math.hypot(player.x - g.x, player.y - g.y) < player.r + 26) {
      g.got = true;
      gainXp(g.v * stats.xpMul * xpMultiplier());
      AudioSys.gem(Math.floor(run.resonance / 9));
      addParticles(g.x, g.y, '#7ef0d4', 3, 90, 0.3, 2.5);
    }
  }
  compact(gems, g => !g.got);

  updateFx(dt);
  cam.x += (player.x + player.vx * 0.24 - cam.x) * Math.min(1, dt * 5.5);
  cam.y += (player.y + player.vy * 0.24 - cam.y) * Math.min(1, dt * 5.5);
  const halfVW = W / VIEW_SCALE / 2, halfVH = H / VIEW_SCALE / 2;
  cam.x = clamp(cam.x, halfVW - 160, WORLD_W - halfVW + 160);
  cam.y = clamp(cam.y, halfVH - 160, WORLD_H - halfVH + 160);
  shake = Math.max(0, shake - dt * 26); pulseT = Math.max(0, pulseT - dt);
  hitFlash = Math.max(0, hitFlash - dt * 1.8);
  updateHud();

  if (pendingLevels > 0 && state === 'playing' && !player.dead && run.endTimer < 0) openLevelUp();
  if (run.endTimer > 0) {
    run.endTimer -= dt;
    if (run.endTimer <= 0) finishRun();
  }
}
function updateFx(dt) {
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= (1 - dt * 2.4); p.vy *= (1 - dt * 2.4); p.life -= dt; }
  compact(particles, p => p.life > 0);
  for (const d of dmgNums) { d.y -= 48 * dt; d.life -= dt; }
  compact(dmgNums, d => d.life > 0);
  for (const z of zaps) z.life -= dt;
  compact(zaps, z => z.life > 0);
  for (const r of rings) { r.r += (r.maxR - r.r) * Math.min(1, dt * 11); r.life -= dt; }
  for (const b of bubbles) b.life -= dt;
  compact(bubbles, b => b.life > 0);
  compact(rings, r => r.life > 0);
}
// Level-need formula: exactly 3x the original (not 10x):
//   need(L) = 3 * (8 + 6L + L^1.65)
// Cumulative: LV10 ~1,467 · LV50 ~58,266 · LV100 ~314,372.
function xpNeedFor(level) { return Math.round((8 + level * 6 + Math.pow(level, 1.65)) * 3); }
function gainXp(v, uncapped) {
  if (!isFinite(v) || v <= 0 || !player || player.dead) return;
  // Gem XP is capped per pickup; guaranteed level-ups (chest) bypass the cap
  // so they still level you when xpNeed grows past 5000 at high level.
  player.xp += uncapped ? v : Math.min(v, 5000) * (run && run.gemT > 0 ? 3 : 1);
  let gained = 0;
  while (player.xp >= player.xpNeed && gained < 40) {
    player.xp -= player.xpNeed;
    player.level++; gained++;
    player.xpNeed = xpNeedFor(player.level);
  }
  if (!gained) return;
  // v15: never queue 10+ cards. Max 3 choices waiting; extra levels auto-merge
  // into coins + heal so one huge XP vacuum cannot bury the player in cards.
  const room = Math.max(0, 3 - pendingLevels);
  pendingLevels += Math.min(room, gained);
  const merged = gained - Math.min(room, gained);
  if (merged > 0) {
    addCoins(merged * 90, 'chest');
    player.hp = Math.min(stats.maxHp, player.hp + merged * 12);
    toast('+' + merged + ' LEVELS MERGED → COINS + HP', '#ffd166');
  }
}

// ---------------- Pixel-art render ----------------
// Canvas backing store is 960x540, nearest-neighbour upscale. Sprites are
// hand-defined maps (string grids) rasterised as crisp pixel cells.
function makeSprite(rows, pal, flash) {
  // v6/v7 character pixels: each map cell is one flat hard block.
  // No shading rows, no blur, no gradients, no rounding.
  const SS = 4;
  const w = Math.max(...rows.map(r => r.length)), h = rows.length;
  const c = document.createElement('canvas'); c.width = w * SS; c.height = h * SS;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++) for (let x = 0; x < rows[y].length; x++) {
    const ch = rows[y][x];
    if (ch === '.' || ch === ' ') continue;
    g.fillStyle = flash ? '#ffffff' : (pal[ch] || '#f0f');
    g.fillRect(x * SS, y * SS, SS, SS);
  }
  return c;
}
function shadeCss(col, f) {
  if (col[0] === '#') return shade(col, f);
  const m = col.match(/\d+/g); if (!m) return col;
  return 'rgb(' + m.slice(0,3).map(v => Math.round(v * f)).join(',') + ')';
}
const spriteCache = new Map();
function cachedSprite(key, rows, pal, flash) {
  const k = key + (flash ? '|F' : '');
  let c = spriteCache.get(k);
  if (!c) { c = makeSprite(rows, pal, flash); spriteCache.set(k, c); }
  return c;
}
// Frame B: mirror the leg rows so walk cycles alternate feet.
function frameB(rows, legRows) {
  const out = rows.slice();
  for (let i = 0; i < legRows; i++) {
    const y = rows.length - 1 - i;
    out[y] = rows[y].split('').reverse().join('');
  }
  return out;
}
const HERO_MAP = [
  '......KKKK......',
  '.....KAAAAK.....',
  '....KAAAAAAK....',
  '....KDDDDDDK....',
  '....KSSSSSSK....',
  '....KSKSSKSK....',
  '.....KSSSSK.....',
  '..CCKAAAAAAKCC..',
  '.CCCKAAGGGAAKCCC',
  '.CC.KAAAAAAK.CC.',
  '....KABBBBAK....',
  '....KAAAAAAK....',
  '.....KKKKKK.....',
  '....KKK..KKK....',
  '...KBBK..KBBK...',
  '...KKKK..KKKK...',
];
const HELIOS_MAP = [ // armored sun knight: dark mask, bronze plate, no cartoon face
  '......KKKK......',
  '.....KGGGGK.....',
  '....KAAAAAAK....',
  '....KDDDDDDK....',
  '....KSSSSSSK....',
  '....KSWSSWSK....',
  '.....KSSSSK.....',
  '..CCKAAAAAAKCC..',
  '.CCCKAAGGGAAKCCC',
  '.CC.KAAAAAAK.CC.',
  '....KABBBBAK....',
  '....KAAAAAAK....',
  '.....KKKKKK.....',
  '....KKK..KKK....',
  '...KBBK..KBBK...',
  '...KKKK..KKKK...',
];
const HERO_ACC = { // per-hero accessory pixels [x,y,char]
  vessel: [[7,0,'D'],[8,0,'D'],[7,1,'W']],
  lancer: [[4,2,'C'],[11,2,'C'],[3,3,'C'],[12,3,'C'],[7,0,'W']],
  aegis:  [[2,8,'G'],[2,9,'G'],[2,10,'G'],[3,9,'W'],[13,8,'G'],[13,9,'G'],[13,10,'G']],
  helios: [[7,-1,'G'],[3,1,'G'],[12,1,'G'],[2,4,'G'],[13,4,'G']],
  wraith: [[5,0,'C'],[6,0,'C'],[4,1,'C'],[11,1,'C'],[3,6,'C'],[12,6,'C']],
  hornet: [[4,0,'D'],[11,0,'D'],[3,-1,'W'],[12,-1,'W'],[1,7,'D'],[14,7,'D']],
  pyre: [[7,-1,'G'],[8,-1,'D'],[6,0,'D'],[9,0,'D'],[2,7,'G'],[13,7,'G']],
  glacia: [[7,-1,'W'],[4,0,'W'],[11,0,'W'],[3,3,'D'],[12,3,'D'],[7,8,'W']],
  tempest: [[7,-1,'G'],[6,0,'G'],[8,1,'G'],[2,6,'D'],[13,6,'D']],
  umbra: [[4,1,'C'],[11,1,'C'],[5,2,'C'],[10,2,'C'],[7,3,'D'],[1,9,'C'],[14,9,'C']],
  oracle: [[6,-1,'G'],[9,-1,'G'],[7,0,'W'],[8,0,'W'],[4,8,'D'],[11,8,'D']],
  eclipse: [[5,-1,'G'],[10,-1,'G'],[4,0,'D'],[11,0,'D'],[7,8,'G'],[8,8,'G'],[2,7,'C'],[13,7,'C']],
};
const HERO_GEAR = { // big readable silhouette gear per hero
  vessel: [[10,-3,4,4,'D'],[11,-5,2,3,'D'],[-2,6,4,10,'A'],[-2,6,4,2,'G'],[0,9,1,4,'W']], // plume + shield
  lancer: [[3,0,3,3,'D'],[18,-4,2,16,'W'],[19,-6,1,3,'G'],[16,10,6,2,'K']], // tall lance
  aegis: [[-4,4,6,13,'G'],[-3,6,4,9,'A'],[-2,9,2,3,'W'],[7,-3,10,3,'G']], // tower shield + crest
  helios: [[7,-7,10,3,'G'],[8,-11,3,5,'G'],[13,-11,3,5,'G'],[-4,4,5,11,'B'],[23,4,5,11,'B'],[-5,2,4,4,'G'],[25,2,4,4,'G'],[11,7,2,5,'W']], // spiked sun crown + pauldrons
  wraith: [[4,-2,16,5,'C'],[2,2,4,12,'C'],[18,2,4,12,'C'],[10,-4,4,3,'D']], // deep hood + cloak
  hornet: [[-4,2,7,3,'W'],[21,2,7,3,'W'],[-3,6,6,2,'W'],[21,6,6,2,'W'],[6,-5,2,4,'K'],[16,-5,2,4,'K'],[5,-7,3,3,'G'],[16,-7,3,3,'G']], // wings+antennae
  pyre: [[9,-7,3,5,'D'],[12,-5,3,4,'A'],[6,-4,3,4,'A'],[15,-3,2,3,'D'],[-3,8,4,6,'D'],[23,8,4,6,'D']], // flame hair+hands
  glacia: [[5,-6,3,6,'W'],[10,-8,4,8,'W'],[16,-6,3,6,'W'],[3,4,3,10,'D'],[18,4,3,10,'D']], // ice crown+shards
  tempest: [[10,-8,4,4,'G'],[8,-4,4,3,'G'],[12,-2,4,3,'D'],[-3,6,4,8,'D'],[23,6,4,8,'D']], // lightning mohawk
  umbra: [[2,-4,4,6,'C'],[18,-4,4,6,'C'],[0,0,3,4,'D'],[21,0,3,4,'D'],[9,6,6,3,'D']], // horns
  oracle: [[6,-6,12,2,'G'],[10,-9,4,4,'W'],[11,-8,2,2,'K'],[2,8,3,8,'D'],[19,8,3,8,'D']], // eye halo
  eclipse: [[1,-6,4,8,'G'],[19,-6,4,8,'G'],[7,-5,10,3,'K'],[10,-4,4,2,'G'],[-3,7,4,9,'C'],[23,7,4,9,'C']], // eclipse horns+ring
};
function heroSprite(hero, frame, flash) {
  const key = 'hero:' + hero.id + ':' + frame + (flash ? '|F' : '');
  if (spriteCache.has(key)) return spriteCache.get(key);
  let rows = (hero.id === 'helios' ? HELIOS_MAP : HERO_MAP).map(r => r.split(''));
  if (rows[8]) rows[8][7] = 'W';
  rows = rows.map(r => r.join(''));
  if (frame % 2) rows = frameB(rows, 3);
  const pal = hero.id === 'helios'
    ? { K: '#0d0906', A: shade(hero.hull, 0.62), B: '#3f2408', C: '#5c320d',
        D: '#b9974f', G: '#d4af37', S: '#211408', W: '#ffe9a8' }
    : { K: '#14101f', A: hero.hull, B: shade(hero.hull, 0.55),
        C: shade(hero.hull, 0.38), D: hero.accent, G: '#ffd166',
        S: '#f2c79b', W: '#ffffff' };
  const base = makeSprite(rows, pal, flash);
  const SS = 4, c = document.createElement('canvas');
  c.width = 32 * SS; c.height = 28 * SS;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  g.drawImage(base, 8 * SS, 8 * SS);
  for (const [x, y, w, h, ch] of (HERO_GEAR[hero.id] || [])) {
    g.fillStyle = flash ? '#ffffff' : (pal[ch] || '#f0f');
    g.fillRect((x + 8) * SS, (y + 8) * SS, w * SS, h * SS);
  }
  spriteCache.set(key, c);
  return c;
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) * f, 0, 255) | 0;
  const g = clamp(((n >> 8) & 255) * f, 0, 255) | 0;
  const b = clamp((n & 255) * f, 0, 255) | 0;
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
const ENEMY_MAPS = {
  chaser: [
    '.....KKKKKKKK.....',
    '...KKWWWWWWWWKK...',
    '..KWWWWWWWWWWWWK..',
    '..KWWKKWWWWKKWWK..',
    '..KWKEKWWWWKEKWK..',
    '..KWWWWKKKKWWWWK..',
    '...KWWKWWWWKWWK...',
    '....KKKKKKKKKK....',
    '......KWWWWK......',
    '.KKK.KWWWWWWK.KKK.',
    'KWWK.KWKWWKWK.KWWK',
    'KWWK.KWWWWWWK.KWWK',
    '.KK..KWWWWWWK..KK.',
    '.....KKKKKKKK.....',
    '....KWWK..KWWK....',
    '....KWWK..KWWK....',
    '...KWWWK..KWWWK...',
    '...KKKK....KKKK...'],
  speeder: [
    'KKK..................KKK.',
    'KAAAK......KK......KAAAK.',
    'KAAAAK....KAAK....KAAAAK.',
    '.KAAAAK..KAAAAK..KAAAAK..',
    '..KAAAAKKAAAAAAKKAAAAK...',
    '...KAAAKAAEEAAKAAAK......',
    '....KAAKAAAAAAAAKAAK.....',
    '.....KKAAAKKKAAAKK.......',
    '.......KAAAAAAK..........',
    '........KAK.KAK..........',
    '.........K...K...........'],
  dasher: [
    '........................',
    '.KK.................KK..',
    'KAAAK..............KAAAK',
    'KAAAAK...KKKKKK...KAAAAK',
    '.KAAAAKKAAAAAAAAKKAAAAK.',
    '..KAAAAAAAAAAAAAAAAAAK..',
    '...KAAEEAAAAAAAAEEAAK...',
    '....KAAAAAAAAAAAAAAK....',
    '.....KAAKKKKKKKKAAK.....',
    '.....KAKWKWKWKWKAK......',
    '......KAAAAAAAAAAK......',
    '.....KAAK.KAAK.KAAK.....',
    '....KAAK...KAAK..KAAK...',
    '....KKK.....KKK...KKK...'],
  tank: [
    '.......KKKKKK.........',
    '......KAAAAAAK........',
    '.....KAAEAAEAAK.......',
    '.....KAAKKKKAAK.......',
    '....KAKWKWKWKAK.......',
    '..KKKKAAAAAAAAKKKK....',
    '.KAAAKAAAAAAAAKAAAK...',
    'KAAAAKAAABBBBAAKAAAAK.',
    'KAAAAKAAABBBBAAKAAAAK.',
    'KAAAK.KAAAAAAAAK.KAAAK',
    'KKKK..KAAADDAAAK..KKKK',
    '......KAAAAAAAAK......',
    '......KABBBBBBAK......',
    '.....KAAK....KAAK.....',
    '....KAAAK....KAAAK....',
    '....KAAAK....KAAAK....',
    '...KKKKK......KKKKK...'],
  warden: [
    '...KKKKKKKKKKKKKK.....',
    '..KAAAAAAAAAAAAAAK....',
    '..KAAKKEKAAKEKKAAK....',
    '..KAAAAAAAAAAAAAAK....',
    '..KKKKKKKKKKKKKKKK....',
    '.KKKKKAAAAAAAAKKKKK...',
    'KAAAAAKAAADDAAAKAAAAK.',
    'KAAAAAKAAADDAAAKAAAAK.',
    'KAAKAAKAAADDAAAKAAKAAK',
    'KAAKAAKAAAAAAAAKAAKAAK',
    'KKKKKKKAAABBBAAKKKKKK.',
    '.......KAAAAAAK.......',
    '......KAAK..KAAK......',
    '.....KAAAK..KAAAK.....',
    '.....KAAAK..KAAAK.....',
    '....KKKKK....KKKKK....'],
  splitter: [
    '.......KKKKKKKK.......',
    '.....KKAAAAAAAAKK.....',
    '....KAAAACCCAAAAAK....',
    '...KAAAAAAAAAAAAAAK...',
    '..KAAKKKAAAAAAKKKAAK..',
    '.KAAKAAKAAAAAAKAAKAAK.',
    '.KAAKEKAAAAAAKEKAAK...',
    'KAAAAKKAAAAAAKKAAAAAAK',
    'KAAAAAAAAAAAAAAAAAAAAK',
    'KAAKAAKAAKAAKAAKAAKAAK',
    '.KKKKKKKKKKKKKKKKKKKK.',
    '..K.K...K....K...K.K..'],
  mini: [
    '.KK..........KK.',
    'KAAK..KKKK..KAAK',
    '.KAAKKAAAAKKAAK.',
    '..KAAAAAAAAAAK..',
    '..KAAAKKKKAAAK..',
    '..KAAKEEEKKAAK..',
    '..KAAAKKKKAAAK..',
    '...KAAAAAAAAK...',
    '....KAAKKAAK....',
    '...KAAK..KAAK...',
    '...KKK....KKK...'],
  shooter: [
    '......KKKKKK......',
    '....KKAAAAAAKK....',
    '...KAAAAAAAAAAK...',
    '...KAAKKKKKKAAK...',
    '...KAAKEAAKEAAK...',
    '....KAAAAAAAAK....',
    '.....KAKKKKAK.....',
    '..KKKKAAAAAAKKKK..',
    '.KAAAKAAAAAAKAAAK.',
    'KKKKK.KADDAK.KKKKK',
    'KDDDK.KAAAAK.KDDDK',
    '.KKK..KAAAAK..KKK.',
    '......KAAAAK......',
    '.....KAAAAAAK.....',
    '....KAAAKKAAAK....',
    '...KAAAK..KAAAK...',
    '...KKKK....KKKK...'],
  summoner: [
    '.........KK.........',
    '........KAAK....KK..',
    '.......KAAAAK..KWWK.',
    '......KAAAAAAK.KWEK.',
    '.....KAAAAAAAAKKWWK.',
    '....KKKKKKKKKKK.KK..',
    '....KSSSSSSSSK..D...',
    '....KSEKSSKESK..D...',
    '.....KSSSSSSK...D...',
    '..KKKKAAAAAAKKK.D...',
    '.KAAAKAAAGGGAAK.D...',
    '.KAAK.KAAAAAAK..D...',
    '.KKK..KABBBBAK..D...',
    '......KAAAAAAK..D...',
    '.....KAAAAAAAAK.....',
    '....KAAAAAAAAAAK....',
    '...KAAAKAAAAKAAAK...',
    '..KKKKKKKKKKKKKKKK..'],
  goblin: [
    'KKK..............KKK',
    'KAAAK...KKKK...KAAAK',
    '.KAAAKKAAAAAAKKAAAK.',
    '..KKKAAAAAAAAAAKKK..',
    '....KAAEAAAAEAAK....',
    '....KAAAKKKKAAAK....',
    '.....KAKWKWKAK......',
    '..KKKKAAAAAAAAKKKK..',
    '.KAAAKAAADDAAAKAAAK.',
    '.KAAK.KAAAAAAK.KDDK.',
    '.KKK..KAGGGGAK..KK..',
    '......KAGGGGAK......',
    '.....KAAKAAKAAK.....',
    '....KAAAK..KAAAK....',
    '....KKKK....KKKK....'],
  elite: [
    '.KKK............KKK.',
    'KAAAK..KKKKKK..KAAAK',
    '.KAAAKKAAAAAAKKAAAK.',
    '..KKKAAAAAAAAAAKKK..',
    '....KAAEEAAEEAAK....',
    '....KAAAAAAAAAAK....',
    '.....KAAKKKKAAK.....',
    '..KKKKAAAAAAAAKKKK..',
    '.KBBBKAAADDAAAKWWWK.',
    'KBBBBKAAAAAAAAKWWWWK',
    'KBBBK.KAAAAAAK.KWWK.',
    'KBBK..KABBBBAK..K.K.',
    '.KK...KAAAAAAK...W..',
    '......KAAAAAAK......',
    '.....KAAKAAKAAK.....',
    '....KAAAK..KAAAK....',
    '....KAAAK..KAAAK....',
    '...KKKKK....KKKKK...'],
  worm: [
    '................................',
    '..KKKKKK........................',
    '.KAAAAAAK..KKKK....KKKK.........',
    'KAAAAAAAAKKAAAAKKKKAAAAKKKKKK...',
    'KAAKEEAAKAAAAAAAAAAAAAAAABBBBK..',
    'KAAAKKKKAAKAAKAAKAAKAAKAAKAAAK..',
    '.KAAAAAAAAKAAKAAKAAKAAKAAKAAK...',
    '..KKKKKKKKKKKKKKKKKKKKKKKKKK....'],
  wraith: [
    '......KKKKKK......',
    '....KKAAAAAAKK....',
    '...KAAAAAAAAAAK...',
    '...KAWWWWWWWWAK...',
    '...KAWKWWWWKWAK...',
    '...KAWWWWWWWWAK...',
    '....KAAKKKKAAK....',
    '..KKKAAAAAAAAKKK..',
    '.KAAAKAAAAAAKAAAK.',
    'KAAAK.KAAAAK.KAAAK',
    'KAAK..KAAAAK..KAAK',
    '.KK...KAAAAK...KK.',
    '......KAAAAK......',
    '.....KAAKAAK......',
    '....KAAK.KAAK.....',
    '...KAAK...KAAK....',
    '..KKK......KKK....'],
  beetle: [
    '..........KK............',
    '.........KDDK...........',
    '........KDDDDK..........',
    '.......KKKKKKKK.........',
    '....KKKAAAAAAAAKKK......',
    '..KKAAKAAAAAAAAKAAKK....',
    '.KAAAKAAABBBBAAAKAAAK...',
    'KAAAK.KAABBBBAAK.KAAAK..',
    'KAAK..KAAABBBBAAK..KAAK.',
    '.KK...KAAEEAAEEAK...KK..',
    '......KAAAAAAAAAAK......',
    '.....KAAKAAAAAAKAAK.....',
    '....KAAK.KAAAAK.KAAK....',
    '...KKK....KKKK....KKK...'],
  phalanx: [
    '....KDDDDDDK....DD..',
    '...KAAAAAAAAK...DD..',
    '...KAAEAAEAAK...DD..',
    '....KAAAAAAK....DD..',
    '..KKKKKKKKKKKK..DD..',
    '.KAAAAAAAAAAAAK.DD..',
    '.KAAADDDDDDDDAAKDD..',
    '.KAAADKAAAAKDAAKDD..',
    '.KAAADKAWWA KDAAKDD..'.replace(' ','K'),
    '.KAAADDDDDDDDAAKDD..',
    '.KAAAAAAAAAAAAAKDD..',
    '.KAAKAAKAAKAAKAKDD..',
    '..KKKKKKKKKKKKK.....',
    '...KAAK....KAAK.....',
    '...KKKK....KKKK.....'],
  sniper: [
    '.....KKKKKK...........',
    '...KKAAAAAAKK.........',
    '..KAAAAAAAAAAK........',
    '..KAAKKKKEAAAK...DDD..',
    '..KAAAAAAAAAAK.KDDD...',
    '...KAKKKKKKAKKDDDDDDD.',
    '..KKKAAAAAAKKDDDD.....',
    '.KAAAKAAAAKAAK........',
    '.KAAK.KAAAAK.KAAK.....',
    '..KK..KAAAAK..KK......',
    '......KAAAAK..........',
    '....KKAAAAAAKK........',
    '...KAAAKKKKAAAK.......',
    '...KKKK....KKKK.......'],
  healer: [
    '...KKKKKKKKKKKK...D.',
    '..KAAAAAAAAAAAAK..D.',
    '..KKKKKKKKKKKKKKK.D.',
    '....KAAAAAAAAK....D.',
    '...KAAKWWWWKAAK...D.',
    '...KAKWWWWWWKAK...D.',
    '....KAAKWWKAAK....D.',
    '.....KAAKKAAK...DDD.',
    '......KAAAAK....D...',
    '..KKKKAAAAAAKKK.D...',
    '.KAAAKAAADDAAAK.D...',
    '.KAAK.KAAAAAAK..D...',
    '.KKK..KAAAAAAK..D...',
    '......KAAAAAAK......',
    '.....KAAKAAKAAK.....',
    '....KAAAK..KAAAK....',
    '....KKKK....KKKK....'],
  burrower: [
    '.........KKKK.........',
    '........KAAAAK........',
    '.......KAAAAAAK.......',
    'KKK...KAAEAAEAAK...KKK',
    'KAAAK.KAAAAAAAAK.KAAAK',
    'KAAAAKAAAKKKKAAAKAAAAK',
    '.KAAAKAKWKWKWKAKAAAK..',
    '..KKK.KAAAAAAAAK.KKK..',
    '.....KAAABBBBAAAK.....',
    '....KAAAKAAAAKAAAK....',
    '...KAAAK.KAAK.KAAAK...',
    '..KKKK....KK....KKKK..',
    '.KBBBBK.KBBBBK.KBBBBK.',
    'KKKKKKKKKKKKKKKKKKKKKK'],
  stinger: [ // needle wasp: long sting, swept wings
    'KKK................KKK','KAAAK....KKKK....KAAAK','.KAAAKKAAAAAAAAKKAAAK.',
    '..KAAKAAEEAAEEAAKAAK..','...KAAKAAAAAAAAKAAK...','....KKAAAKKKKAAAKK....',
    '......KAAAAAAAAK......','.....KAAKAAAAKAAK.....','....KAAK.KAAK.KAAK....',
    '.......KAAKAAK........','........KAAK..........','.........KK...........'],
  weaver: [ // hooded duelist, twin shoe-blades
    '......KKKKKK......','....KKAAAAAAKK....','...KAAAAAAAAAAK...','...KAAKEAAKEAAK...',
    '....KAAKKKKAAK....','..KKKAAAAAAAAKKK..','.KAAAKAAAAAAKAAAK.','KWWK.KAADDAAK.KWWK',
    '.KK..KAAAAAAK..KK.','.....KAAKKAAK.....','....KAAK..KAAK....','...KAAAK..KAAAK...',
    '...KKKK....KKKK...'],
  bulwark: [ // walking fortress, tower shield + horned helm
    '.KKK....KKKKKK....KKK.','KAAAK..KAAAAAAAAK..KAAK','.KAAKKAAAAAAAAAAKKAAK.',
    '..KAAKAAEEAAEEAAKAAK..','...KAAAKKKKKKAAAK.....','..KKKKAAAAAAAAAAKKKK..',
    '.KDDDKAAAAAAAAAAKDDDK.','KDDDDKAAADDDDAAAKDDDDK','KDDDK.KAAAAAAAAK.KDDDK',
    'KDDK..KABBBBBBAK..KDDK','.KK...KAAAAAAAAK...KK.','......KAAKAAKAAK......',
    '.....KAAAK..KAAAK.....','....KAAAK....KAAAK....','...KKKKK......KKKKK...'],
  hexer: [ // potion witch, tall hat, bottle staff
    '.........KK.....KK..','........KAAK...KGGK.','.......KAAAAK.KGGGGK',
    '......KAAAAAAKKGWWGK','.....KKKKKKKKKK.KK..','....KSSSSSSSSK......',
    '....KSEKSSKESK......','.....KSSSSSSK.......','..KKKKAAAAAAKKK.....',
    '.KAAAKAAAGGGAAK.....','.KAAK.KAAAAAAK......','.KKK..KABBBBAK......',
    '......KAAAAAAK......','.....KAAAAAAAAK.....','....KAAAKAAAAKAAAK..',
    '...KKKKKKKKKKKKKKKK.'],
  raider: [ // masked flank runner, curved blades
    'KKK.....KKKK.....KKK','KAAAK.KAAAAAAAAK.KAAAK','.KAAKAAEEAAEEAAKAAK..',
    '..KAAKAAAAAAAAKAAK...','...KAAAKKKKAAAK......','..KKKAAAAAAAAKKK.....',
    '.KWWKAAADDAAAKWWK....','KWWK.KAAAAAAK.KWWK...','.KK..KAAKKAAK..KK....',
    '....KAAK..KAAK.......','...KAAAK..KAAAK......','..KAAAK....KAAAK.....',
    '..KKKK......KKKK.....'],
  mirage: [ // split-mask phantom, triple eyes
    '......KKKKKK......','....KKAAAAAAKK....','...KAAKAAAAKAAK...','...KAAKEAAKEAAK...',
    '...KAAAAEEAAAAK...','....KAAKKKKAAK....','..KKKAAAAAAAAKKK..','.KAAAKAAAAAAKAAAK.',
    'KAAAK.KAAAAK.KAAAK','KAAK..KAAAAK..KAAK','.KK...KAAAAK...KK.',
    '......KAAKAAK.....','.....KAAK.KAAK....','....KAAK...KAAK...','...KKK......KKK...'],
  pikeman: [ // spear knight, long lance + plume
    '.....KKKKKK.....DD..','...KKAAAAAAKK...DD..','..KAAAAAAAAAAK..DD..',
    '..KAAKEAAKEAAK.KDD..','...KAAKKKKAAK.KDD...','..KKKAAAAAAKKKDD....',
    '.KAAAKAAAAAAKDD.....','KAAAK.KADDAK.DD.....','KAAK..KAAAAK.DD.....',
    '.KK...KAAKKAAK......','.....KAAK..KAAK.....','....KAAAK..KAAAK....',
    '...KAAAK....KAAAK...','...KKKK......KKKK...'],
  reaver: [ // crimson triple-dash assassin, horn crown
    '.KKK....KKKK....KKK.','KAAAK.KAAAAAAAAK.KAAAK','.KAAKAAEEAAEEAAKAAK..',
    '..KAAKAAAAAAAAKAAK...','...KAAAKKKKAAAK......','..KKKAAAAAAAAKKK.....',
    '.KWWKAAADDAAAKWWK....','KWWK.KAAAAAAK.KWWK...','.KK..KABBBBAK..KK....',
    '.....KAAKKAAK........','....KAAK..KAAK.......','...KAAAK..KAAAK......',
    '..KAAAK....KAAAK.....','..KKKK......KKKK.....'],
  dreadnought: [ // siege titan, cannon shoulders, furnace core
    'KKKK.....KKKKKK.....KKKK','KDDDK..KAAAAAAAAK..KDDDK','KDDDK.KAAAAAAAAAAK.KDDDK',
    '.KKKKKAAEEAAEEAAKKKKK...','....KAAAAAAAAAAAAK......','..KKKKAAAAAAAAAAKKKK....',
    '.KAAAKAAADDDDAAAKAAAK...','KAAAAKAAADDDDAAAKAAAAK..','KAAAK.KAAAAAAAAK.KAAAK..',
    'KKKK..KABBBBBBAK..KKKK..','......KAAAAAAAAK........','.....KAAKAAAAKAAK.......',
    '....KAAAK....KAAAK......','...KAAAK......KAAAK.....','..KKKKK........KKKKK....'],
  voidmantis: [ // scythe mantis: triangular head, huge blade arms, folded wings
    'KKK....KKKKKK....KKK','KAAAK.KAAAAAAAAK.KAAK','.KAAKAAEEAAEEAAKAAK..',
    '..KAAKAAAAAAAAKAAK...','...KAAAKKKKAAAK......','KKK.KAAAAAAAAAAK.KKK.',
    'KAAAKAAADDAAAKAAAK...','.KAAK.KAAAAAAK.KAAK..','..KK..KAAKKAAK..KK...',
    '.....KAAK..KAAK......','....KAAAK..KAAAK.....','...KAAAK....KAAAK....',
    '..KKKK......KKKK.....'],
  prismgolem: [ // crystal golem: faceted prism head, shard shoulders, core
    '.......KKKK.......','......KAAAAK......','.....KAAEEAAK.....','....KAAAAAAAAK....',
    '.KKK.KAAKKKKAAK.KKK.','KAAAKAAAAAAAAAAKAAAK','KAAKAAADDDDAAAAKAAK.',
    '.KK.KAAADDDDAAAK.KK.','....KAAAAAAAAAAK....','...KAAKAAAAAAKAAK...',
    '..KAAAK.KAAK.KAAAK..','..KKKK..KAAK..KKKK..','.......KAAAAK.......',
    '......KAAK.KAAK.....','.....KKKK...KKKK....'],
  chronowisp: [ // clock wisp: hourglass body, ring halo, clock hands
    '....KKKKKKKK....','..KKAAAAAAAAKK..','.KAAK.KKKK.KAAK.','KAAK.KAAAAK.KAAK',
    'KAAK.KAEEAK.KAAK','.KAAK.KKKK.KAAK.','..KKAAAAAAAAKK..','....KAAKKAAK....',
    '...KAAKAAKAAK...','..KAAK.KAAK.KAAK','..KK...KAAK...KK','.......KAAK.....',
    '......KAAAAK....','.....KKK..KKK...'],
  gravemaw: [ // void maw: ring of teeth around a black core, claw arms
    'KKK....KKKKKK....KKK','KAAAK.KAAAAAAAAK.KAAK','.KAAKKAAKKKKAAKKAAK..',
    '..KAAK.KKKKKK.KAAK...','..KAAK.KWWWWK.KAAK...','KKKAAK.KWKKWK.KAAKKK.',
    'KAAAAK.KWWWWK.KAAAAK.','.KAAAK.KKKKKK.KAAAK..','..KAAKAAKKKKAAKAAK...',
    '...KAAAAAAAAAAAAK....','..KKKAAKAAAAKAAKKK...','.KAAAK.KAAAAK.KAAAK..',
    '.KKK...KAAKAAK..KKK..','......KAAAK.KAAAK....','.....KKKKK..KKKKK....'],
  starserpent: [ // celestial serpent: horned head, star fins, coiled body
    'KKK....KKKKKK....KKK','KAAAK.KAAAAAAAAK.KAAK','.KAAKAAEEAAEEAAKAAK..',
    '..KAAKAAAAAAAAKAAK...','...KAAAKKKKAAAK......','..KKKAAAAAAAAKKK.....',
    '.KAAAKAAADDAAAKAAAK..','KAAK.KAAAAAAAAK.KAAK.','.KK.KAAKAAAAKAAK.KK..',
    '....KAAK.KAAK.KAAK...','...KAAAK.KAAK.KAAAK..','..KAAAK..KAAK..KAAAK.',
    '..KKKK...KAAK...KKKK.','........KAAAAK.......','.......KKK..KKK......'],
  boss: [ // great demon, 20 wide
    '.KKK..............KKK','.KAAK..KKKKKKKK..KAAK','..KKKKAAAAAAAAKKKK..',
    '....KAAAAAAAAAAAAK....','...KAAAAAAAAAAAAAAK...','...KAAEEEAAAAEEEAAK...',
    '...KAAAAAAAAAAAAAAK...','....KAAAKKKKKKAAAK....','....KAAKWKWKWKAAK.....',
    '..KKKKAAAAAAAAAAKKKK..','.KAAAAKAAAAAAAAKAAAAK.','.KAAAK.KAADDAAK.KAAAK.',
    '.KAAK..KADDDDAK..KAAK.','.KKK...KAAAAAAK...KKK.','.......KAAAAAAK.......',
    '......KKK....KKK......','.....KAAAK..KAAAK.....','.....KKKKK..KKKKK.....'],
};

const BOSS_MAPS = {
  frost: ['....KKKKKKKK....','..KKAAAAAAAAKK..','.KAAKAAEEAAKAAK.','KAAKAAAAAAAAKAAK','KAAK.KKKKKK.KAAK','.KK.KAADDAAK.KK.','....KAAAAAAK....','..KKKAAAAAAKKK..','.KAAAKAAAAKAAAK.','KAAK.KAAAAK.KAAK','.KK..KAAKKAAK.KK','.....KAAK.KAAK..','....KAAAK.KAAAK.','...KKKKK..KKKKK.'],
  voidmaw: ['KKK..KKKKKK..KKK','KAAKKAAAAAAAAKKAAK','.KAAK.KKKKKK.KAAK.','..KAA.KWWWWK.AAK..','KKKAA.KWKKWK.AAKKK','KAAAA.KWWWWK.AAAAK','.KAAAK.KKKKKK.KAAAK','..KAAAAAAAAAAAAK..','..KKKAAKAAKAAKKK..','.KAAAK.KAAK.KAAAK.','.KKK..KAAKAAK.KKK.','.....KAAAK.KAAAK..','....KKKKK..KKKKK..'],
  stormking: ['..KK.KKKKKK.KK..','.KAAKAAAAAAKAAK.','KAAKAAEEAAEEKAAK','KAAKAAAAAAAAKAAK','.KK.KAAKKKAAK.KK','....KAAAAAAK....','..KKKAAADDAAKKK.','.KAAAKAAAAKAAAK.','KAAK.KAAAAK.KAAK','.KK..KAAKKAAK.KK','.....KAAK.KAAK..','....KAAAK.KAAAK.','...KKKKK..KKKKK.'],
  chrono: ['....KKKKKKKK....','..KKAAAAAAAAKK..','.KAAK.KKKK.KAAK.','KAAK.KAEEAK.KAAK','KAAK.KAAAAK.KAAK','.KAAK.KKKK.KAAK.','..KKAAAAAAAAKK..','....KAAKKAAK....','..KKKAAAAAAKKK..','.KAAAKAAAAKAAAK.','KAAK.KAAAAK.KAAK','.KK..KAAKKAAK.KK','.....KAAK.KAAK..','....KAAAK.KAAAK.','...KKKKK..KKKKK.'],
  beam: [ // Agent Raka: floating obelisk with one giant eye
    '.......KKKK.......','......KAAAAK......','.....KAAAAAAK.....','....KAAAAAAAAK....',
    '....KAAKKKKAAK....','...KAAKWWWWKAAK...','...KAKWWEEWWKAK...','...KAKWWWWWWKAK...',
    '...KAAKWWWWKAAK...','....KAAKKKKAAK....','....KAAAAAAAAK....','...KAAKAAAAKAAK...',
    '..KAAK.KAAK.KAAK..','.KAAK..KAAK..KAAK.','.KKK...KAAK...KKK.','.......KAAK.......',
    '......KAAAAK......','.....KKK..KKK.....'],
  charger: [ // Agent Saka: crowned bull skull, huge horns
    'KKK....KKKKKK....KKK','KAAK..KDDDDDDK..KAAK','.KAAKKDDDDDDDDKKAAK.','..KAAKAAAAAAAAKAAK..',
    '...KAAAAAAAAAAAAK...','...KAEEAAAAAAEEAK...','....KAAAAAAAAAAK....','....KAAAKKKKAAAK....',
    '.....KAKWKWKAK......','..KKKAAAAAAAAAAKKK..','.KAAAAKAAAAAAKAAAAK.','.KAAAK.KADDAK.KAAAK.',
    '.KKK...KAAAAK...KKK.','.......KAAAAK.......','......KAAK.KAAK.....','.....KKKK...KKKK....'],
  spiral: [ // Agent Taka: spiral queen, tentacle crown
    '.K..K..K.KK.K..K..K.','KAK.KAKKAAKKAK.KAK..','.KAKKAAAAAAAAKAK....','..KAAAAAAAAAAAAK....',
    '..KAAEEAAAAEEAAK....','..KAAAAAAAAAAAAK....','...KAAAKKKKAAAK.....','..KKAAAAAAAAAAKK....',
    '.KAAKAAAAAAAAKAAK...','KAAK.KAAAAAAK.KAAK..','KAK..KAAAAAAK..KAK..','.K...KAAKAAK...K....',
    '....KAAK.KAAK.......','...KAAK...KAAK......','..KKK......KKK......'],
  slam: [ // Master Zaka: rock titan, giant fists, maw mouth
    'KKKK....KKKKKK....KKKK','KAAAK..KAAAAAAK..KAAAK','KAAAK.KAAAAAAAAK.KAAAK','KKKKK.KAEEAAEEAK.KKKKK',
    '.....KAAAAAAAAAAK.....','.....KAKKKKKKKKAK.....','.....KAKWKWKWKAK......','....KKAAAAAAAAAAKK.....',
    '...KAAAAAAAAAAAAAAK....','...KAAAKADDDDAKAAAK....','...KAAAKAAAAAAKAAAK....','....KKK.KAAAAK.KKK.....',
    '........KAAAAK.........','.......KAAK.KAAK.......','......KKKK...KKKK......'],
  mirror: [ // SERAPH: six wings, halo, no face
    'KKK.....DDDD.....KKK','KAAAK..KDDDDDDK.KAAAK','.KAAAK.K......K.KAAAK.','..KAAAK.KKKKKK.KAAAK..',
    'KKK.KAAKAAAAAAKAAK.KKK','KAAAKKAAAAAAAAAAKKAAAK','.KAAAKAAAAAAAAAAKAAAK.','..KKK.KAAKAAKAAK.KKK..',
    '......KAAAAAAAAK......','.....KAAKDDDDKAAK.....','.....KAAAAAAAAAAK.....','......KAAKAAKAAK......',
    '.....KAAK....KAAK.....','....KKK......KKK......'],
  summoner: [ // KAIZAROTH: portal tyrant, ring horns, staff
    '.KKK............KKK.','.KAAK..KKKKKK..KAAK.','..KAAKKAAAAAAKKAAK..','...KAAAAAAAAAAAAK...',
    '...KAEEAAAAAAEEAK...','....KAAAAAAAAAAK....','..KKKAAAKKKKAAAKKK..','.KAAAKAAAAAAAAKAAAK.',
    '.KAAK.KAADDAAK.KAAK.','.KKK..KAAAAAAK..KKK.','......KAAAAAAK......','.....KAAKAAKAAK.....',
    '....KAAK....KAAK....','...KKKK......KKKK...'],
  gravity: [ // MOTHER OF THORNS: thorn tree, root arms
    'K..K..K.KKKK.K..K..K','KAKKAKKAAAAAAKKAKKAK','.KAKKAAAAAAAAAAKAK..','..KAAAAAAAAAAAAAAK..',
    '..KAAEEAAAAAAEEAAK..','...KAAAAAAAAAAAAK...','....KAAAKKKKAAAK....','K.KKAAAAAAAAAAAAKK.K',
    'KAK.KAAKDDDDKAAK.KAK','.K..KAAAAAAAAAAK..K.','....KAAKAAAAKAAK....','...KAAK.KAAK.KAAK...',
    '..KAAK...KK...KAAK..','.KAAK....KK....KAAK.','KKK......KK......KKK'],
  eclipse: [ // LAST ECLIPSE: black ring, corona spikes
    'K...K...KKKK...K...K','.K..K.KKAAAAKK.K..K.','..K.KAAAAAAAAAAK.K..','...KAAAKKKKKKAAAK...',
    '..KAAK........KAAK..','.KAAK...KKKK...KAAK.','KAAK...KAAAAK...KAAK','KAAK..KAAEEAAK..KAAK',
    'KAAK...KAAAAK...KAAK','.KAAK...KKKK...KAAK.','..KAAK........KAAK..','...KAAAKKKKKKAAAK...',
    '..K.KAAAAAAAAAAK.K..','.K..K.KKAAAAKK.K..K.','K...K...KKKK...K...K'],
  blink: [ // VORATH: hooded knife wraith, twin blades
    '......KKKKKK......','....KKAAAAAAKK....','...KAAAAAAAAAAK...','...KAAKAAAAKAAK...',
    '...KAAKEEKEEAAK...','....KAAAAAAAAK....','.....KAKKKKAK.....','..KKKAAAAAAAAKKK..',
    '.KWWKAAAAAAAAKWWK.','KWWK.KAAAAAAK.KWWK','K.K..KAAKAAK..K.K.','.....KAAAAAAK.....',
    '....KAAKAAKAAK....','...KAAK.KAAKAAK...','..KKK....KK.KKK...'],
  zigzag: [ // SABLE SERPENT: coiled serpent head
    '......KKKKKKKK......','....KKAAAAAAAAKK....','...KAAAAAAAAAAAAK...','..KAAEEAAAAAAEEAAK..',
    '..KAAAAAAAAAAAAAAK..','...KAAAKKKKKKAAAK...','....KAKWKWKWKAK.....','..KKKAAAAAAAAAAKKK..',
    '.KAAAAKAAAAAAAAKAAK.','KAAK..KAAAAAAAAK.KAAK','KAK....KKKKKKKK...KAK','.K....KAAAAAAAAK....',
    '.....KAAKAAKAAK.....','....KAAK....KAAK....','...KKKK......KKKK...'],
  orbit: [ // ORBITAL WIDOW: spider, 8 legs, orb abdomen
    'KKK..............KKK','KAAK....KKKK....KAAK','.KAAK..KAAAAK..KAAK.','..KAAKKAAAAAAKKAAK..',
    'KKK.KAAEEAAEEAAK.KKK','KAAAKAAAAAAAAAAKAAAK','.KAAAKAAKDDKAAKAAAK.','..KKK.KAAAAAAK.KKK..',
    '.KAAK.KAAAAAAK.KAAK.','KAAK...KAAAAK...KAAK','KAK.....KAAK.....KAK','.K.....KAAAAK.....K.',
    '......KAAKAAKAAK......','.....KKK.KK.KKK.......'],
  phase: [ // PHASELESS SAINT: halo, split robe, mask
    '.....KDDDDDDK.....','....KD......DK....','.....KDDDDDDK.....','......KKKKKK......',
    '.....KWWWWWWK.....','....KWWKWWKWWK....','....KWWWWWWWWK....','.....KWWKKWWK.....',
    '...KKKAAAAAAKKK...','..KAAAKAAAAKAAAK..','.KAAK.KADDAK.KAAK.','.KAK..KAAAAK..KAK.',
    '..K...KAAKAAK...K..','.....KAAK.KAAK.....','....KAAK...KAAK....','...KKK......KKK....'],
};
function enemyPxSprite(e, frame, flash) {
  const type = ENEMY_MAPS[e.type] ? e.type : 'chaser';
  const bossRows = e.type === 'boss' ? (BOSS_MAPS[e.kind] || BOSS_MAPS.beam) : null;
  const expr = (run && run.freezeT > 0) || e.stunT > 0.12 ? 'stun'
    : (e.hp < e.maxHp * 0.35 || e.chargeT > 0 || e.dashT > 0) ? 'rage' : 'idle';
  const key = 'enemy:' + (bossRows ? 'boss:' + e.kind : type) + ':' + e.color + ':' + frame + ':' + expr;
  let rows = bossRows || ENEMY_MAPS[type];
  if (frame % 2) rows = frameB(rows, 2);
  const pal = { K: '#0a0a12', A: shade(e.color, 0.68), B: shade(e.color, 0.36), C: shade(e.color, 0.95), G: '#5f8f45',
    W: '#cfc7b0', S: '#b8ab8d', D: '#b9974f',
    E: expr === 'rage' ? '#ff2d40' : expr === 'stun' ? '#d9b45b' : '#e8c87a' };
  return cachedSprite(key, rows, pal, flash);
}
const GEM_MAP = ['...KK...','..KAAK..','.KAWAAK.','KAAAAAAK','.KAAAAK.','..KAAK..','...KK...'];
const ICON_MAPS = {
  holynova: ['.....KK.....','....KAAK....','....KAAK....','..KKKAAKKK..','.KAAAAAAAAK.','..KKKAAKKK..','....KAAK....','....KAAK....','.....KK.....'],
  timestop: ['...KKKKKK...','..KWWWWWWK..','.KWKWWWWKWK.','.KWWKWWKWWK.','.KWWWKWWWWK.','.KWWWWWWWWK.','..KWWWWWWK..','...KKKKKK...'],
  vacuum:   ['...KKKKKK...','..KAAAAAAK..','.KAAKKKKAAK.','.KAKWWWWKAK.','.KAKWAAWKAK.','.KAKWWWWKAK.','.KAAKKKKAAK.','..KAAAAAAK..','...KKKKKK...'],
  doubledmg:['.KK......KK.','KAAK....KAAK','.KAAK..KAAK.','..KAAKKAAK..','...KAAAAK...','..KAAKKAAK..','.KAAK..KAAK.','KAAK....KAAK','.KK......KK.'],
  invincible:['...KKKKKK...','..KAAAAAAK..','.KAAWWWWAAK.','.KAWWWWWWAK.','.KAAWWWWAAK.','..KAAAAAAK..','...KAAAAK...','....KAAK....','.....KK.....'],
  chest:    ['..KKKKKKKK..','.KAAAAAAAAK.','KAKKAAAAKKAK','KAAAAAAAAAAK','KKKKKDDKKKKK','KAAAAKDKAAAK','KAAAAKKKAAAK','.KAAAAAAAAK.','..KKKKKKKK..'],
  bonk:     ['.KKKKKKKK...','KAAAAAAAAK..','KAAWWAAAAK..','KAAAAAAAAK..','.KKKKKKKK...','....KAAK....','....KAAK....','....KAAK....','...KAAAAK...'],
  bomb:     ['......KK....','.....KDDK...','....KKKK....','..KKAAAAKK..','.KAAAAAAAAK.','KAAWWAAAAAAK','KAAAAAAAAAAK','.KAAAAAAAAK.','..KKAAAAKK..','....KKKK....'],
  heart:    ['.KKK....KKK.','KAAAK..KAAAK','KAAAAKKAAAAK','KAAAAAAAAAAK','.KAAAAAAAAK.','..KAAAAAAK..','...KAAAAK...','....KAAK....','.....KK.....'],
  overclock:['....KKKK....','...KAAAAK...','..KAAKKAAK..','.....KAAK...','....KAAK....','...KAAK.....','..KAAK......','.KAAK.......','KKK.........'],
  clone:    ['..KKK..KKK..','.KAAAKKAAAK.','.KAAAKKAAAK.','..KKK..KKK..','.KAAAAAAAK..','KAAKAAAAKAAK','KAK.KAAK.KAK','KK..KAAK..KK','....KKKK....'],
  meteor:   ['......KKKK..','.....KAAAAK.','....KAAWAAK.','...KAAAAAAK.','..KKAAAAKK..','.K.K.K.K....','K...K...K...'],
  lightning:['.....KKKK...','....KAAAAK..','...KAAAK....','..KAAAAKKK..','.....KAAK...','....KAAK....','...KAAK.....','..KKK.......'],
  blackhole:['...KKKKKK...','..KAAAAAAK..','.KAAKKKKAAK.','.KAK....KAK.','.KAK.KK.KAK.','.KAK....KAK.','.KAAKKKKAAK.','..KAAAAAAK..','...KKKKKK...'],
  ghostdash:['...KKKKKK...','..KWWWWWWK..','.KWWKWWKWWK.','.KWWWWWWWWK.','.KWWWWWWWWK.','.KWWKWWKWWK.','.KW.KWWK.WK.','....K..K....'],
  voidcrown:['K...K..K...K','KAK.KAAK.KAK','KAAKAAAAKAAK','.KAAAAAAAAK.','.KADAAAADAK.','.KAAAAAAAAK.','..KKKKKKKK..'],
  chronobloom:['....KKKK....','..KKAAAAKK..','.KAAKWWKAAK.','KAAKWWWWKAAK','.KAAKWWKAAK.','..KKAAAAKK..','....KAAK....','...KAAAAK...'],
  requiem:['...KKKKKK...','..KAAAAAAK..','.KAKKKKKKAK.','KAK.K..K.KAK','KAK.KKKK.KAK','.KAKKKKKKAK.','..KAAAAAAK..','...KKKKKK...'],
  phoenixledger:['.....KK.....','....KAAK....','...KAAAAK...','K.KAAWWAAK.K','.KAAWWWWAAK.','..KAAAAAAK..','.KAAK..KAAK.','K...K..K...K'],
  mirrorlegion:['.KKK....KKK.','KAAAK..KAAAK','KAAAK..KAAAK','.KKK....KKK.','KAAAK..KAAAK','KAK.K..K.KAK','KK..K..K..KK'],
  solaranthem:['K....KK....K','.K..KAAK..K.','..KAAAAAAK..','KKAAWWWWAAKK','..KAAAAAAK..','.K..KAAK..K.','K....KK....K'],
  thundercathedral:['...KKKKKK...','..KAAAAAAK..','.KAAKKKKAAK.','....KAAK....','...KAAK.....','..KAAKKKK...','..KAAK......','.KAAK.......'],
  gemtempest:['....KKKK....','..KKAAAAKK..','.KAAWWWWAAK.','KAAWWWWWWAAK','.KAAAAAAAAK.','..KAAAAAAK..','...KAAAAK...','....KKKK....'],
  dawnward:['...KKKKKK...','..KAAAAAAK..','.KAAWWWWAAK.','KAAWWDDWWAAK','KAAWWWWWWAAK','.KAAWWWWAAK.','..KAAAAAAK..','...KAAK.....','....KK......'],
  staticheart:['.KKK....KKK.','KAAAK..KAAAK','KAAAAKKAAAAK','KAAAKKKKAAAK','.KAAKAAKAAK.','..KAAAAAAK..','...KAAAK....','....KAK.....','.....K......'],
  // Spell icons (cards, HUD, pickups, shop-style tiles)
  'spell:fireball':['.....KK.....','....KAAK....','...KAAAAK...','..KAAWWAAK..','..KAWWWWAK..','.KAAWWWWAAK.','.KAAAAAAAAK.','..KAAAAAAK..','...KKKKKK...'],
  'spell:frostnova':['....K..K....','.K..KAAK..K.','..K.KAAK.K..','...KAAAAK...','KKKAAAAAAKKK','...KAAAAK...','..K.KAAK.K..','.K..KAAK..K.','....K..K....'],
  'spell:lightning':['.....KKKK...','....KAAAAK..','...KAAAK....','..KAAAAKKK..','.....KAAK...','....KAAK....','...KAAK.....','..KKK.......'],
  'spell:missiles':['..KK..KK..KK','KAAKKAAKKAAK','.KAAKAAKAAK.','..KK.KK.KK..','..K..K..K...','.K...K...K..'],
  'spell:poison':['....KKKK....','...KAAAAK...','..KAAKAAAK..','..KAAAAAAK..','.KAAKKKKAAK.','.KAKAAAAKAK.','..KAAAAAAK..','...KKKKKK...'],
  'spell:holylance':['......KK....','.....KAAK...','....KAAAK...','...KAAAK....','..KAAAK.....','.KAAAK......','KAAAK.......','KKK.........'],
  'spell:meteor':['......KKKK..','.....KAAAAK.','....KAAWAAK.','...KAAAAAAK.','..KKAAAAKK..','.K.K.K.K....','K...K...K...'],
  'spell:shadow':['.KK......KK.','KAAK....KAAK','.KAAK..KAAK.','..KAAKKAAK..','...KAAAAK...','..KAAKKAAK..','.KAAK..KAAK.','KAAK....KAAK','.KK......KK.'],
  'spell:radial':['K....KK....K','.K...AA...K.','..K.KAAK.K..','...KAAAAK...','KKKAAAAAAKKK','...KAAAAK...','..K.KAAK.K..','.K...AA...K.','K....KK....K'],
  'spell:spiralnova':['...KKKKKK...','..KAAAAAAK..','.KAAKKKKAAK.','.KAK....KAK.','.KAK.KK.KAK.','.KAK....KAK.','.KAAKKKKAAK.','..KAAAAAAK..','...KKKKKK...'],
  'spell:crossfire':['.....KK.....','.....AA.....','.....AA.....','..KKKAAKKK..','KAAAAAAAAAAK','..KKKAAKKK..','.....AA.....','.....AA.....','.....KK.....'],
  'spell:bonknova':['.KKKKKKKK...','KAAAAAAAAK..','KAAWWAAAAK..','KAAAAAAAAK..','.KKKKKKKK...','....KAAK....','....KAAK....','....KAAK....','...KAAAAK...'],
  'spell:bullethalo':['...KKKKKK...','..KAAKKAAK..','.KAK....KAK.','KAK..KK..KAK','KAK.KAAK.KAK','KAK..KK..KAK','.KAK....KAK.','..KAAKKAAK..','...KKKKKK...'],
  // Upgrade-card icons
  'up:dmg':['......KK....','.....KAAK...','....KAAAK...','...KAAAK....','..KAAAK.....','.KAAAK......','KAAAK.......','KKK.........'],
  'up:rate':['....KKKK....','...KAAAAK...','..KAAKKAAK..','.....KAAK...','....KAAK....','...KAAK.....','..KAAK......','.KAAK.......','KKK.........'],
  'up:proj':['..KK.KK.KK..','KAAKAAKAAK..','.KK.KK.KK...','..K..K..K...'],
  'up:pierce':['......KK....','.....KAAK...','....KAAAK...','...KAAAK....','..KAAAK.....','.KAAAK......','KAAAK.......','KKK.........'],
  'up:orbit':['...KKKKKK...','..KAAKKAAK..','.KAK....KAK.','KAK..KK..KAK','KAK.KAAK.KAK','KAK..KK..KAK','.KAK....KAK.','..KAAKKAAK..','...KKKKKK...'],
  'up:bolt':['.....KKKK...','....KAAAAK..','...KAAAK....','..KAAAAKKK..','.....KAAK...','....KAAK....','...KAAK.....','..KKK.......'],
  'up:nova':['K....KK....K','.K...AA...K.','..K.KAAK.K..','...KAAAAK...','KKKAAAAAAKKK','...KAAAAK...','..K.KAAK.K..','.K...AA...K.','K....KK....K'],
  'up:knockback':['.KKKKKKKK...','KAAAAAAAAK..','KAAWWAAAAK..','KAAAAAAAAK..','.KKKKKKKK...','....KAAK....','....KAAK....','....KAAK....','...KAAAAK...'],
  'up:speed':['....KKKKKK..','..KKAAAAAAK.','.KAAKKKKKK..','KAAK........','.KAAKKKKKK..','..KKAAAAAAK.','....KKKKKK..'],
  'up:magnet':['..KKK..KKK..','.KAAAKKAAAK.','.KAAAKKAAAK.','.KAAAKKAAAK.','..KAAAAAAK..','...KAAAAK...','....KKKK....'],
  'up:regen':['....KKKK....','....KAAK....','....KAAK....','.KKKAAAAKKK.','.KAAAAAAAAK.','.KKKAAAAKKK.','....KAAK....','....KAAK....','....KKKK....'],
  'up:crit':['...KKKKKK...','..KAAAAAAK..','.KAAKKKKAAK.','.KAKWWWWKAK.','.KAKWAAWKAK.','.KAKWWWWKAK.','.KAAKKKKAAK.','..KAAAAAAK..','...KKKKKK...'],
  'up:armor':['...KKKKKK...','..KAAAAAAK..','.KAAWWWWAAK.','.KAWWWWWWAK.','.KAAWWWWAAK.','..KAAAAAAK..','...KAAAAK...','....KAAK....','.....KK.....'],
  'up:hp':['.KKK....KKK.','KAAAK..KAAAK','KAAAAKKAAAAK','KAAAAAAAAAAK','.KAAAAAAAAK.','..KAAAAAAK..','...KAAAAK...','....KAAK....','.....KK.....'],
  'up:xp':['....KKKK....','...KAAAAK...','..KAAWWAAK..','..KAWWWWAK..','..KAAAAAAK..','...KAAAAK...','....KKKK....'],
};
const PROP_MAPS = {
  torch: { pal: { K:'#14101f', A:'#ff9f2e', W:'#ffe9a8', B:'#7a4a21' }, rows: [
    '....KK....','...KAAK...','..KAWAAK..','..KAAAAK..','...KAAK...','....KBK...',
    '....KBK...','....KBK...','....KBK...','...KBBBK..'] },
  bones: { pal: { K:'#14101f', W:'#e8e2cc' }, rows: [
    '.KK....KK.','KWWK..KWWK','.KWWKKWWK.','..KWWWWK..','.KWWKKWWK.','KWWK..KWWK','.KK....KK.'] },
  crystal: { pal: { K:'#14101f', A:'#7ef0d4', W:'#ffffff', B:'#1d7a6e' }, rows: [
    '....KK....','...KAWK...','...KAAK...','..KAAAAK..','..KABBAK..','.KAAK.KAK.',
    '.KAK..KAK.','KKK...KKK.'] },
  ruin: { pal: { K:'#14101f', A:'#8a8aa8', B:'#55556e' }, rows: [
    '..KKKKKK..','.KAAAAAAK.','.KABAAABK.','.KAAAAAAK.','.KABAAABK.','.KAAAAAAK.',
    '.KABAAABK.','KKAAAAAAKK'] },
  stump: { pal: { K:'#14101f', A:'#7a4a21', B:'#4c2c12', G:'#2c5a2e' }, rows: [
    '..KKKKKK..','.KAAAAAAK.','KAAKAAKAAK','KAAAAAAAAK','.KABBBBAK.','..KAAAAK..','KKK....KKK'] },
};
const GROUND_PAL = {
  grass: { base:'#1b3320', alt:'#1e3822', dark:'#162a19', detail:'#274a2b', accent:'#5f8f45' },
  stone: { base:'#292936', alt:'#2d2d3a', dark:'#22222d', detail:'#3a3a4c', accent:'#77778f' },
  lava:  { base:'#211111', alt:'#251313', dark:'#180b0b', detail:'#472016', accent:'#d96a2b' },
  ice:   { base:'#183644', alt:'#1b3c4a', dark:'#132c38', detail:'#275162', accent:'#a8dcef' },
  void:  { base:'#141126', alt:'#171331', dark:'#100d20', detail:'#241c4c', accent:'#8f7bd8' },
};
function hash2(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >> 13), 1274126177); return ((h ^ (h >> 16)) >>> 0) / 4294967296; }
function tileSprite(ground, variant) {
  const key = 'tile:' + ground + ':' + variant;
  let c = spriteCache.get(key);
  if (c) return c;
  const pal = GROUND_PAL[ground] || GROUND_PAL.void;
  // Crisp pixel tile: 32x32 cells, each a hard 4x4 block.
  c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  let seed = variant * 7919 + ground.length * 131;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const r = rnd();
    g.fillStyle = r < 0.93 ? pal.base : r < 0.97 ? shadeCss(pal.base, 0.92)
      : r < 0.99 ? pal.detail : pal.dark;
    g.globalAlpha = r < 0.93 ? 1 : 0.35;
    g.fillRect(x * 4, y * 4, 4, 4);
  }
  g.globalAlpha = 1;
  // Pixel cracks / glow seams (stepped, no smooth lines)
  if (variant % 3 === 0) {
    g.fillStyle = ground === 'lava' ? pal.accent : pal.dark;
    let x = Math.floor(rnd() * 30);
    for (let y = 0; y < 32; y++) { g.fillRect(x * 4, y * 4, 4, 4); x = clamp(x + Math.floor(rnd() * 3) - 1, 0, 31); }
  }
  if (ground === 'grass') for (let i = 0; i < 5; i++) {
    g.fillStyle = pal.accent;
    const gx = Math.floor(rnd() * 31) * 4, gy = Math.floor(rnd() * 28) * 4;
    g.fillRect(gx, gy, 4, 12); g.fillRect(gx + 4, gy + 4, 4, 8);
  }
  spriteCache.set(key, c);
  return c;
}
function lightSprite() {
  let c = spriteCache.get('light');
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  rg.addColorStop(0, 'rgba(255,205,120,0.34)');
  rg.addColorStop(0.5, 'rgba(255,190,90,0.15)');
  rg.addColorStop(1, 'rgba(255,190,90,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
  spriteCache.set('light', c);
  return c;
}
function mountainStrip(color, seedOff) {
  const key = 'mount:' + color + ':' + seedOff;
  let c = spriteCache.get(key);
  if (c) return c;
  c = document.createElement('canvas'); c.width = 1280; c.height = 150;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 150);
  grad.addColorStop(0, color); grad.addColorStop(1, 'rgba(5,3,18,0.9)');
  g.fillStyle = grad;
  g.beginPath(); g.moveTo(0, 150);
  let x = 0, i = 0;
  while (x < 1280) {
    const w = 90 + hash2(i + seedOff, 7) * 150, h = 42 + hash2(i + seedOff, 13) * 92;
    g.quadraticCurveTo(x + w * 0.28, 150 - h * 0.82, x + w * 0.5, 150 - h);
    g.quadraticCurveTo(x + w * 0.74, 150 - h * 0.78, x + w, 150);
    x += w * 0.78; i++;
  }
  g.lineTo(1280, 150); g.closePath(); g.fill();
  spriteCache.set(key, c);
  return c;
}
const px = v => Math.round(v);
function drawPx(spr, x, y, w, h, flip) {
  if (flip) { ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1);
    ctx.drawImage(spr, -w / 2, -h / 2, w, h); ctx.restore(); }
  else ctx.drawImage(spr, x - w / 2, y - h / 2, w, h);
}
function pxRing(x, y, r, color, size) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.6, size * 0.55);
  ctx.shadowColor = color; ctx.shadowBlur = lowFx ? 0 : (size * 1.6);
  ctx.beginPath(); ctx.arc(x, y, Math.max(1, r), 0, TAU); ctx.stroke();
  ctx.restore();
}
const torchLights = [];


function render() {
  ctx.imageSmoothingEnabled = false; 
  const sx = canvas.width / W, sy = canvas.height / H;
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  const inGame = ['playing', 'levelup', 'paused', 'dying', 'end'].includes(state) && player;
  const def = inGame ? tierDef(run.t) : TIERS[0];
  const cx = inGame ? cam.x : WORLD_W / 2 + Math.sin(globalT * 0.1) * 320;
  const cy = inGame ? cam.y : WORLD_H / 2 + Math.cos(globalT * 0.085) * 220;
  // Smooth sky gradient + stars + parallax mountains
  for (let i = 0; i < 12; i++) { ctx.fillStyle = i % 2 ? def.bg2 : def.bg; ctx.fillRect(0, i * H / 12, W, H / 12 + 1); }
  for (const s of farStars) {
    const pxp = ((s.x - cx * 0.06) % W + W) % W, pyp = ((s.y - cy * 0.06) % (H * 0.62) + H * 0.62) % (H * 0.62);
    const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(globalT * 2 + s.tw));
    ctx.globalAlpha = def.light ? tw * 0.25 : tw; ctx.fillStyle = '#e8f6ff';
    ctx.beginPath(); ctx.arc(pxp, pyp, s.r > 1.4 ? 2.1 : 1.3, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Smooth moon with glow
  if (!def.feature) { const moonGrad = ctx.createRadialGradient(W * 0.86 - 10, 54, 4, W * 0.86, 72, 42);
  moonGrad.addColorStop(0, '#fffbe8'); moonGrad.addColorStop(0.75, '#e8e2cc'); moonGrad.addColorStop(1, '#b8ae8e');
  ctx.save(); ctx.shadowColor = 'rgba(240,230,190,0.8)'; ctx.shadowBlur = lowFx ? 0 : (46);
  ctx.fillStyle = moonGrad;
  ctx.beginPath(); ctx.arc(W * 0.86, 72, 34, 0, TAU); ctx.fill(); ctx.restore();
  ctx.fillStyle = 'rgba(160,148,112,0.5)';
  for (const [mx2, my2, mr] of [[-12, -8, 6], [13, 10, 7], [4, -18, 4], [-4, 16, 5]]) {
    ctx.beginPath(); ctx.arc(W * 0.86 + mx2, 72 + my2, mr, 0, TAU); ctx.fill();
  }
  }
  // Showcase sectors 2/6: gentle unique sky, no moon/sun disc, not shiny.
  if (def.feature === 'aurora') { ctx.save(); ctx.globalCompositeOperation='lighter';
    for (let band=0; band<3; band++) { ctx.beginPath();
      for (let x=0;x<=W;x+=32){ const y=34+band*30+Math.sin(x*0.005+globalT*(0.5+band*0.12)+band*1.8)*16; x===0?ctx.moveTo(x,y):ctx.lineTo(x,y); }
      ctx.strokeStyle=['rgba(94,234,212,0.16)','rgba(125,211,252,0.13)','rgba(196,181,253,0.11)'][band]; ctx.lineWidth=18-band*4; ctx.lineCap='round'; ctx.stroke(); }
    ctx.restore(); }
  if (def.feature === 'ruin') { ctx.save();
    for (let i=0;i<26;i++){ const fx=(hash2(i,61)*W+globalT*10)%W, fy=(hash2(i,71)*H*0.55+Math.sin(globalT+i)*8+H)%H;
      ctx.globalAlpha=0.16+0.14*Math.abs(Math.sin(globalT*1.4+i)); ctx.fillStyle='#e7c873'; ctx.fillRect(fx,fy,2.5,2.5); }
    ctx.restore(); ctx.globalAlpha=1; }
  for (const [col, par, yOff, seed] of [['#1a1440', 0.05, 150, 3], ['#120e2e', 0.11, 196, 9]]) {
    const strip = mountainStrip(col, seed);
    const off = -(((cx * par) % 1280) + 1280) % 1280;
    for (let x = off - 1280; x < W; x += 1280) ctx.drawImage(strip, x, H - yOff - 150, 1280, 300);
  }
  if (run && run.burstT > 0) { ctx.fillStyle = 'rgba(167,139,250,0.10)'; ctx.fillRect(0, 0, W, H); }
  if (run && run.freezeT > 0) { ctx.fillStyle = 'rgba(165,243,252,0.12)'; ctx.fillRect(0, 0, W, H); }

  const shX = shake ? rr(-shake, shake) * 0.6 : 0, shY = shake ? rr(-shake, shake) * 0.6 : 0;
  ctx.save();
  ctx.translate(W / 2 + shX, H / 2 + shY);
  ctx.scale(VIEW_SCALE, VIEW_SCALE);
  ctx.translate(-cx, -cy);
  const halfVW = W / VIEW_SCALE / 2, halfVH = H / VIEW_SCALE / 2;
  const viewL = cx - halfVW - 90, viewR = cx + halfVW + 90, viewT = cy - halfVH - 90, viewB = cy + halfVH + 90;
  // Tiled pixel ground (only inside the world; sky shows beyond the edge)
  const TILE = 128, ground = def.ground || 'void';
  const tx0 = Math.max(0, Math.floor(viewL / TILE)), tx1 = Math.min(WORLD_W / TILE - 1, Math.floor(viewR / TILE));
  const ty0 = Math.max(0, Math.floor(viewT / TILE)), ty1 = Math.min(WORLD_H / TILE - 1, Math.floor(viewB / TILE));
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const variant = Math.floor(hash2(tx, ty) * 6);
    ctx.drawImage(tileSprite(ground, variant), tx * TILE, ty * TILE, TILE, TILE);
  }
  if (def.light) { // brighter sector: lift the ground, enemies keep dark outline + saturated role colour
    ctx.fillStyle = def.tint; ctx.fillRect(viewL, viewT, viewR - viewL, viewB - viewT); }
  // Props: torches, bones, crystals, ruins, stumps (deterministic per tile)
  torchLights.length = 0;
  const propKinds = ground === 'grass' ? ['torch', 'stump', 'bones', 'ruin']
    : ground === 'lava' ? ['crystal', 'bones', 'ruin', 'torch']
    : ground === 'ice' ? ['crystal', 'ruin', 'bones', 'torch']
    : ['torch', 'crystal', 'bones', 'ruin'];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const h = hash2(tx * 3 + 11, ty * 5 + 7);
    if (h > 0.045) continue;
    const kind = propKinds[Math.floor(hash2(tx, ty * 9) * propKinds.length)];
    const defP = PROP_MAPS[kind];
    const wx = tx * TILE + 24 + hash2(tx, ty) * 80, wy = ty * TILE + 24 + hash2(ty, tx) * 80;
    const spr = cachedSprite('prop:' + kind, defP.rows, defP.pal, false);
    const size = kind === 'ruin' ? 64 : 44;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(px(wx - size * 0.32), px(wy + size * 0.34), px(size * 0.64), 7);
    drawPx(spr, wx, wy, size, size * defP.rows.length / 10);
    if (kind === 'torch') {
      const fl = Math.floor(globalT * 9 + tx + ty) % 2;
      ctx.fillStyle = fl ? '#ffe9a8' : '#ff9f2e';
      ctx.fillRect(px(wx - 3), px(wy - size * 0.52 - fl * 3), 6, 8);
      if (torchLights.length < 10) torchLights.push({ x: wx, y: wy - 14 });
    }
  }
  if (def.feature) { // sparse, calm showcase props — normal monsters/count unchanged
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const h = hash2(tx * 13 + (def.feature === 'aurora' ? 7 : 29), ty * 17 + 3);
      if (h > 0.055) continue;
      const wx = tx * TILE + 30 + hash2(tx, ty) * 68, wy = ty * TILE + 30 + hash2(ty, tx) * 68;
      const pulse = 0.8 + 0.2 * Math.sin(globalT * 1.6 + h * 40);
      ctx.save(); ctx.translate(wx, wy);
      ctx.fillStyle = 'rgba(0,0,0,0.30)'; ctx.fillRect(-24, 24, 48, 7);
      if (def.feature === 'aurora') { // small ice-crystal cluster, soft glow
        ctx.shadowColor = 'rgba(125,211,252,0.55)'; ctx.shadowBlur = lowFx ? 0 : (12 * pulse);
        for (const [ox, hh, ww, col] of [[-16,38,15,'#5b8fb8'],[0,58,19,'#7fb6d9'],[17,44,16,'#6aa3c4']]) {
          ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(ox-ww/2,26); ctx.lineTo(ox,26-hh); ctx.lineTo(ox+ww/2,26); ctx.closePath(); ctx.fill(); }
      } else { // broken golden pillar with a calm rune
        ctx.fillStyle = '#6b5636'; ctx.fillRect(-13, -52, 26, 78);
        ctx.fillStyle = '#8a6d3b'; ctx.fillRect(-18, -62, 36, 11); ctx.fillRect(-18, 18, 36, 10);
        ctx.shadowColor = 'rgba(231,200,115,0.5)'; ctx.shadowBlur = lowFx ? 0 : (10 * pulse);
        ctx.fillStyle = '#e7c873'; ctx.font = 'bold 17px monospace'; ctx.textAlign = 'center'; ctx.fillText('✦', 0, -14);
      }
      ctx.restore();
    }
  }
  // World border: pixel stone fence
  ctx.fillStyle = '#45455c';
  for (let x = Math.max(0, viewL); x < Math.min(WORLD_W, viewR); x += 32) {
    if (viewT < 40) ctx.fillRect(px(x), 0, 26, 22);
    if (viewB > WORLD_H - 40) ctx.fillRect(px(x), WORLD_H - 22, 26, 22);
  }
  for (let y = Math.max(0, viewT); y < Math.min(WORLD_H, viewB); y += 32) {
    if (viewL < 40) ctx.fillRect(0, px(y), 22, 26);
    if (viewR > WORLD_W - 40) ctx.fillRect(WORLD_W - 22, px(y), 22, 26);
  }

  if (inGame) {
    // Attack telegraphs: rune circles, meteor shadows, glowing beams
    for (const tg of telegraphs) {
      const frac = clamp(1 - tg.t / tg.max, 0, 1);
      if (tg.kind === 'slam') {
        // Rotating rune circle that fills as the slam lands
        ctx.save(); ctx.translate(tg.x, tg.y);
        const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, tg.r);
        rg.addColorStop(0, 'rgba(255,45,64,' + (0.05 + frac * 0.16) + ')');
        rg.addColorStop(0.8, 'rgba(225,29,72,0.10)'); rg.addColorStop(1, 'rgba(225,29,72,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, tg.r, 0, TAU); ctx.fill();
        ctx.strokeStyle = tg.color; ctx.shadowColor = tg.color; ctx.shadowBlur = lowFx ? 0 : (12);
        ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, tg.r, 0, TAU); ctx.stroke();
        ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, tg.r * 0.78, 0, TAU); ctx.stroke();
        ctx.shadowBlur = lowFx ? 0 : (0); ctx.fillStyle = '#fecdd3'; ctx.font = 'bold 17px monospace'; ctx.textAlign = 'center';
        const runes = 'ᚱᚨᚦᚱᚨᚦᚱᚨᚦᚱᚨᚦ';
        for (let i = 0; i < 12; i++) { const a = globalT * 0.9 + i / 12 * TAU;
          ctx.fillText(runes[i], Math.cos(a) * tg.r * 0.89, Math.sin(a) * tg.r * 0.89 + 6); }
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, tg.r * (1 - frac) + 8, 0, TAU); ctx.stroke();
        ctx.restore();
      } else if (tg.kind === 'meteor') {
        // Growing shadow + falling meteor streak
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,' + (0.25 + frac * 0.45) + ')';
        ctx.beginPath(); ctx.ellipse(tg.x, tg.y, tg.r * (0.35 + frac * 0.65), tg.r * 0.42 * (0.35 + frac * 0.65), 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(251,146,60,0.8)'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(tg.x, tg.y, tg.r, tg.r * 0.42, 0, 0, TAU); ctx.stroke();
        const mx = tg.x - (1 - frac) * 340, my = tg.y - (1 - frac) * 520;
        ctx.strokeStyle = 'rgba(251,146,60,0.75)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
        ctx.shadowColor = '#fb923c'; ctx.shadowBlur = lowFx ? 0 : (18);
        ctx.beginPath(); ctx.moveTo(mx - 46, my - 72); ctx.lineTo(mx, my); ctx.stroke();
        ctx.fillStyle = '#fff7d6'; ctx.beginPath(); ctx.arc(mx, my, 11 + frac * 7, 0, TAU); ctx.fill();
        ctx.restore();
      } else if (tg.kind === 'beamzone') {
        // Charging orb + thin glowing aim beam (no rectangle)
        const lx = Math.cos(tg.angle), ly = Math.sin(tg.angle);
        const x0 = tg.both ? tg.x - lx * tg.len : tg.x, y0 = tg.both ? tg.y - ly * tg.len : tg.y;
        const x1 = tg.x + lx * tg.len, y1 = tg.y + ly * tg.len;
        ctx.save(); ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(251,113,133,' + (0.25 + frac * 0.55) + ')';
        ctx.lineWidth = 3 + frac * (tg.w * 0.32);
        ctx.shadowColor = tg.color; ctx.shadowBlur = lowFx ? 0 : (16);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 + frac * 0.6) + ')'; ctx.lineWidth = 1.6 + frac * 3;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        const orbR = 10 + frac * 26;
        const og = ctx.createRadialGradient(tg.x, tg.y, 0, tg.x, tg.y, orbR);
        og.addColorStop(0, '#ffffff'); og.addColorStop(0.45, tg.color); og.addColorStop(1, 'rgba(225,29,72,0)');
        ctx.fillStyle = og; ctx.beginPath(); ctx.arc(tg.x, tg.y, orbR, 0, TAU); ctx.fill();
        ctx.restore();
      } else if (tg.kind === 'chargepath') {
        // Glowing dotted charge trail with chevrons
        const lx = Math.cos(tg.angle), ly = Math.sin(tg.angle);
        ctx.save(); ctx.lineCap = 'round';
        for (let dd = 36; dd < tg.len; dd += 52) {
          const cxp = tg.x + lx * dd, cyp = tg.y + ly * dd;
          const pulse = 0.35 + 0.65 * Math.abs(Math.sin(globalT * 9 - dd * 0.02));
          ctx.globalAlpha = pulse * (0.4 + frac * 0.6);
          ctx.strokeStyle = tg.color; ctx.lineWidth = 5; ctx.shadowColor = tg.color; ctx.shadowBlur = lowFx ? 0 : (10);
          ctx.beginPath();
          ctx.moveTo(cxp - lx * 13 - ly * 13, cyp - ly * 13 + lx * 13);
          ctx.lineTo(cxp + lx * 15, cyp + ly * 15);
          ctx.lineTo(cxp - lx * 13 + ly * 13, cyp - ly * 13 - lx * 13);
          ctx.stroke();
        }
        ctx.restore(); ctx.globalAlpha = 1;
      } else if (tg.kind === 'summon') {
        pxRing(tg.x, tg.y, tg.r * (0.5 + frac * 0.5), tg.color, 7);
        pxRing(tg.x, tg.y, tg.r * 0.4, '#c4b5fd', 6);
        ctx.save(); ctx.translate(tg.x, tg.y); ctx.rotate(globalT * 2.2);
        ctx.strokeStyle = tg.color; ctx.lineWidth = 3; ctx.shadowColor = tg.color; ctx.shadowBlur = lowFx ? 0 : (12);
        ctx.strokeRect(-tg.r * 0.55, -tg.r * 0.55, tg.r * 1.1, tg.r * 1.1);
        ctx.rotate(Math.PI / 4); ctx.strokeRect(-tg.r * 0.55, -tg.r * 0.55, tg.r * 1.1, tg.r * 1.1);
        ctx.restore();
      }
    }
    // Boss arena ring: gold pixel posts
    if (run.arena) {
      const ar = run.arena;
      pxRing(ar.x, ar.y, ar.r, '#ffd166', 9);
      pxRing(ar.x, ar.y, ar.r - 16, 'rgba(45,212,191,0.8)', 6);
    }
    // XP gems
    for (const g of gems) {
      if (g.x < viewL || g.x > viewR || g.y < viewT || g.y > viewB) continue;
      const col = g.v >= 50 ? '#ffd166' : g.v >= 10 ? '#c084fc' : '#2dd4bf';
      const spr = cachedSprite('gem:' + col, GEM_MAP, { K: '#14101f', A: col, W: '#ffffff' }, false);
      const bob = Math.sin(g.t) * 4, size = g.v >= 50 ? 58 : g.v >= 10 ? 49 : 40; // v15: XP a little bigger again
      drawPx(spr, g.x, g.y + bob, size, size);
    }
    for (const p of powerups) drawPowerup(p);
    for (const c of poisonClouds) {
      const cg = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r);
      cg.addColorStop(0, 'rgba(132,204,22,0.34)'); cg.addColorStop(0.75, 'rgba(101,163,13,0.20)');
      cg.addColorStop(1, 'rgba(101,163,13,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(163,230,53,0.55)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(c.x, c.y, c.r * (0.92 + Math.sin(globalT * 3) * 0.04), 0, TAU); ctx.stroke();
    }
    for (const l of lanceFx) {
      const lx = Math.cos(l.angle), ly = Math.sin(l.angle);
      ctx.save(); ctx.lineCap = 'round'; ctx.globalAlpha = clamp(l.life * 3, 0, 1);
      ctx.shadowColor = l.color; ctx.shadowBlur = lowFx ? 0 : (24);
      ctx.strokeStyle = 'rgba(255,233,168,0.6)'; ctx.lineWidth = 26;
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(l.x + lx * l.len, l.y + ly * l.len); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(l.x + lx * l.len, l.y + ly * l.len); ctx.stroke();
      ctx.restore(); ctx.globalAlpha = 1;
    }
    for (const p of spellPickups) {
      const def = SPELLS[p.spell]; if (!def) continue;
      if (p.life < 4 && Math.floor(globalT * 6) % 2 === 0) continue;
      const bob = Math.sin(p.t) * 6;
      ctx.save(); ctx.translate(p.x, p.y + bob);
      const og = ctx.createRadialGradient(0, 0, 0, 0, 0, 46);
      og.addColorStop(0, def.color); og.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.55 + Math.sin(globalT * 5) * 0.15; ctx.fillStyle = og;
      ctx.beginPath(); ctx.arc(0, 0, 46, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      ctx.rotate(globalT * 1.6);
      ctx.strokeStyle = def.color; ctx.lineWidth = 3; ctx.shadowColor = def.color; ctx.shadowBlur = lowFx ? 0 : (14);
      ctx.strokeRect(-24, -24, 48, 48); ctx.rotate(Math.PI / 4); ctx.strokeRect(-24, -24, 48, 48);
      ctx.rotate(-globalT * 1.6 - Math.PI / 4);
      const ispr = cachedSprite('icon:spell:' + p.spell, ICON_MAPS['spell:' + p.spell] || ICON_MAPS.chest,
        { K: '#14101f', A: def.color, W: '#ffffff', D: '#ffd166' }, false);
      ctx.imageSmoothingEnabled = false; ctx.drawImage(ispr, -27, -27, 54, 54);
      ctx.font = 'bold 11px monospace'; ctx.fillStyle = '#ffffff';
      ctx.fillText('SPELL', 0, 44);
      ctx.restore();
    }
    if (run.shrine) {
      const kind = run.shrine.kind || SHRINE_KINDS[0];
      const blink = run.shrine.life < 6 && Math.floor(globalT * 6) % 2 === 0;
      if (!blink) {
        const spr = cachedSprite('prop:ruin', PROP_MAPS.ruin.rows, PROP_MAPS.ruin.pal, false);
        drawPx(spr, run.shrine.x, run.shrine.y + Math.sin(globalT * 3) * 5, 84, 84);
        pxRing(run.shrine.x, run.shrine.y, 62 + Math.sin(globalT * 5) * 7, kind.color, 6);
        ctx.fillStyle = kind.color; ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center';
        ctx.fillText('⛩ ' + kind.name, run.shrine.x, run.shrine.y + 66);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 12px monospace';
        ctx.fillText(kind.desc, run.shrine.x, run.shrine.y + 84);
      }
    }
    for (const r of rings) {
      ctx.globalAlpha = clamp(r.life * 1.5, 0, 0.45);
      pxRing(r.x, r.y, r.r, r.color, 4);
    }
    ctx.globalAlpha = 1;
    if (run.gravityT > 0) {
      for (let i = 0; i < 3; i++)
        pxRing(run.gravityX, run.gravityY, 50 + i * 52 + Math.sin(globalT * 6 + i) * 8, '#a78bfa', 8);
      ctx.fillStyle = '#12082e';
      ctx.fillRect(px(run.gravityX - 22), px(run.gravityY - 22), 44, 44);
      ctx.fillStyle = '#c4b5fd';
      ctx.fillRect(px(run.gravityX - 6), px(run.gravityY - 6), 12, 12);
    }
    // Enemies sorted by y for depth
    const vis = enemies.filter(e => e.x > viewL - 60 && e.x < viewR + 60 && e.y > viewT - 60 && e.y < viewB + 60);
    vis.sort((a, b) => a.y - b.y);
    for (const e of vis) drawEnemy(e);
    if (run.huntElite && !run.huntElite.dead) { // ELITE HUNT marker
      const h = run.huntElite, bobH = Math.sin(globalT * 6) * 6;
      ctx.fillStyle = '#e84393'; ctx.font = 'bold 30px monospace'; ctx.textAlign = 'center';
      ctx.fillText('🎯', h.x, h.y - h.r - 34 + bobH);
      pxRing(h.x, h.y, h.r + 26 + Math.sin(globalT * 6) * 5, 'rgba(232,67,147,0.85)', 5);
    }
    // Enemy orbs: glowing spheres
    for (const b of ebullets) {
      if (b.kind) { drawThrowable(b); continue; }
      const br = b.r ? b.r + 3 : 13;
      const og = ctx.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, br * 0.7);
      og.addColorStop(0, '#ffffff'); og.addColorStop(0.4, b.color || '#f472b6'); og.addColorStop(1, 'rgba(232,67,147,0.15)');
      ctx.fillStyle = og;
      ctx.beginPath(); ctx.arc(b.x, b.y, br, 0, TAU); ctx.fill();
    }
    // Hero bolts: glowing energy streaks
    ctx.save(); ctx.lineCap = 'round';
    for (const b of bullets) {
      const a = Math.atan2(b.vy, b.vx), len = b.mega ? 52 : 38;
      ctx.strokeStyle = b.clone ? 'rgba(167,139,250,0.75)' : b.mega ? 'rgba(192,132,252,0.55)' : 'rgba(255,179,71,0.5)';
      ctx.lineWidth = b.mega ? 15 : 11; // v12 bullet size
      ctx.beginPath(); ctx.moveTo(b.x - Math.cos(a) * len, b.y - Math.sin(a) * len);
      ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = b.clone ? '#e9d5ff' : '#fff7d6'; ctx.lineWidth = b.mega ? 5 : 3.6;
      ctx.beginPath(); ctx.moveTo(b.x - Math.cos(a) * len * 0.72, b.y - Math.sin(a) * len * 0.72);
      ctx.lineTo(b.x + Math.cos(a) * 5, b.y + Math.sin(a) * 5); ctx.stroke();
    }
    ctx.restore();
    if (run.solarT > 0 && !player.dead) {
      const lx = Math.cos(run.solarA), ly = Math.sin(run.solarA);
      ctx.save(); ctx.lineCap = 'round';
      ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = lowFx ? 0 : (26);
      ctx.strokeStyle = 'rgba(251,191,36,0.55)'; ctx.lineWidth = 40;
      ctx.beginPath(); ctx.moveTo(player.x + lx * 26, player.y + ly * 26);
      ctx.lineTo(player.x + lx * 1080, player.y + ly * 1080); ctx.stroke();
      ctx.strokeStyle = '#fff7d6'; ctx.lineWidth = 15;
      ctx.beginPath(); ctx.moveTo(player.x + lx * 26, player.y + ly * 26);
      ctx.lineTo(player.x + lx * 1080, player.y + ly * 1080); ctx.stroke();
      ctx.restore();
    }
    if (run.flareT > 0 && !player.dead) { // rotating solar cross
      ctx.save(); ctx.lineCap = 'round'; ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = lowFx ? 0 : (24);
      for (let bi = 0; bi < 4; bi++) { const a = run.flareA + bi * Math.PI / 2;
        const lx = Math.cos(a), ly = Math.sin(a);
        ctx.strokeStyle = 'rgba(251,191,36,0.50)'; ctx.lineWidth = 38;
        ctx.beginPath(); ctx.moveTo(player.x + lx * 30, player.y + ly * 30);
        ctx.lineTo(player.x + lx * 930, player.y + ly * 930); ctx.stroke();
        ctx.strokeStyle = '#fff7d6'; ctx.lineWidth = 13;
        ctx.beginPath(); ctx.moveTo(player.x + lx * 30, player.y + ly * 30);
        ctx.lineTo(player.x + lx * 930, player.y + ly * 930); ctx.stroke(); }
      ctx.restore();
    }
    if (run.boss && !run.boss.dead && (run.boss.laserT > 0 || run.boss.laserWarnT > 0)) {
      const b = run.boss, lx = Math.cos(b.laserA), ly = Math.sin(b.laserA);
      const warn = b.laserWarnT > 0;
      const ox = b.x + lx * 52, oy = b.y + ly * 52;
      ctx.save(); ctx.lineCap = 'round';
      if (warn) {
        const frac = clamp(1 - b.laserWarnT / 0.9, 0, 1);
        ctx.strokeStyle = 'rgba(251,113,133,' + (0.3 + frac * 0.6) + ')';
        ctx.lineWidth = 2.5 + frac * 5; ctx.shadowColor = '#fb7185'; ctx.shadowBlur = lowFx ? 0 : (14);
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(b.x + lx * 820, b.y + ly * 820); ctx.stroke();
        const orbR = 12 + frac * 34;
        const og = ctx.createRadialGradient(ox, oy, 0, ox, oy, orbR);
        og.addColorStop(0, '#ffffff'); og.addColorStop(0.4, '#fb7185'); og.addColorStop(1, 'rgba(225,29,72,0)');
        ctx.fillStyle = og; ctx.beginPath(); ctx.arc(ox, oy, orbR, 0, TAU); ctx.fill();
        for (let i = 0; i < 6; i++) { const a = globalT * 7 + i / 6 * TAU;
          ctx.fillStyle = '#fecdd3';
          ctx.beginPath(); ctx.arc(ox + Math.cos(a) * orbR * 1.25, oy + Math.sin(a) * orbR * 1.25, 3.5, 0, TAU); ctx.fill(); }
      } else {
        ctx.shadowColor = '#fb7185'; ctx.shadowBlur = lowFx ? 0 : (26);
        ctx.strokeStyle = 'rgba(225,29,72,0.55)'; ctx.lineWidth = 34;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(b.x + lx * 820, b.y + ly * 820); ctx.stroke();
        ctx.strokeStyle = 'rgba(251,113,133,0.9)'; ctx.lineWidth = 17;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(b.x + lx * 820, b.y + ly * 820); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(b.x + lx * 820, b.y + ly * 820); ctx.stroke();
        const og = ctx.createRadialGradient(ox, oy, 0, ox, oy, 42);
        og.addColorStop(0, '#ffffff'); og.addColorStop(0.5, '#fb7185'); og.addColorStop(1, 'rgba(225,29,72,0)');
        ctx.fillStyle = og; ctx.beginPath(); ctx.arc(ox, oy, 42, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    // Chain lightning: jagged glowing bolts
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const z of zaps) {
      ctx.globalAlpha = clamp(z.life * 6, 0, 1);
      ctx.shadowColor = '#a5f3fc'; ctx.shadowBlur = lowFx ? 0 : (14);
      ctx.strokeStyle = '#a5f3fc'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(z.x1, z.y1);
      const segs = 9;
      for (let i = 1; i < segs; i++) {
        const f = i / segs;
        ctx.lineTo(z.x1 + (z.x2 - z.x1) * f + rr(-13, 13), z.y1 + (z.y2 - z.y1) * f + rr(-13, 13));
      }
      ctx.lineTo(z.x2, z.y2); ctx.stroke();
    }
    ctx.restore(); ctx.globalAlpha = 1;
    if (!player.dead) drawPlayer();
    if (run.dronesT > 0 && !player.dead) {
      const spr = heroSprite(heroOf('hornet'), Math.floor(globalT * 8) % 2, false);
      for (let i = 0; i < 4; i++) {
        const a = globalT * 2.1 + i / 4 * TAU;
        drawPx(spr, player.x + Math.cos(a) * 150, player.y + Math.sin(a) * 150, 76, 76, Math.cos(a) < 0);
      }
    }
    if (run.cloneT > 0 && !player.dead) {
      const nClones = Math.max(1, run.cloneCount || 1);
      ctx.globalAlpha = run.cloneT < 2 ? (Math.floor(globalT * 8) % 2 ? 0.35 : 0.92) : 0.92;
      for (let ci = 0; ci < nClones; ci++) {
        const cp = clonePos(ci, nClones);
        drawPx(heroSprite(heroOf(run.character), Math.floor(globalT * 9 + ci) % 2, false),
          cp.x, cp.y, 104, 104, Math.cos(cp.a) < 0);
      }
      ctx.globalAlpha = 1;
    }
    if (run.haloT > 0 && !player.dead) {
      const lvl = run.haloLvl || 1, n = 6 + lvl * 2 + (lvl >= 5 ? 4 : 0), R = 128 + lvl * 14;
      for (let i = 0; i < n; i++) { const a = (run.haloAngle || 0) + i / n * TAU;
        const hx = player.x + Math.cos(a) * R, hy = player.y + Math.sin(a) * R;
        ctx.fillStyle = '#a78bfa'; ctx.fillRect(px(hx - 13), px(hy - 13), 26, 26);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(px(hx - 6), px(hy - 6), 12, 12); }
    }
    // Pixel burst particles (squares)
    for (const p of particles) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      const sz = Math.max(2.2, p.size * 1.15);
      ctx.beginPath(); ctx.arc(p.x, p.y, sz, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const d of dmgNums) {
      ctx.globalAlpha = clamp(d.life * 1.8, 0, 1);
      const pop = 1 + Math.max(0, d.life - 0.55) * 0.9; ctx.font = 'bold ' + Math.round((d.crit ? 32 : 21) * pop) + 'px monospace';
      ctx.fillStyle = '#14101f';
      ctx.fillText(d.val, px(d.x) + 2, px(d.y) + 2);
      ctx.fillStyle = d.crit ? '#ffd166' : '#f3efff';
      ctx.fillText(d.val, px(d.x), px(d.y));
    }
    ctx.globalAlpha = 1;
    // Speech bubbles: pixel panels
    ctx.textAlign = 'center';
    for (const b of bubbles) {
      const bx = b.e.x, by = b.e.y - (b.e.r || 20) - 56;
      ctx.font = 'bold 15px monospace';
      const tw = ctx.measureText(b.text).width + 26;
      ctx.globalAlpha = clamp(Math.min(b.life, b.max - b.life + 0.4) * 2.2, 0, 1);
      ctx.fillStyle = '#0d0a1e';
      ctx.fillRect(px(bx - tw / 2), px(by - 17), px(tw), 34);
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
      ctx.strokeRect(px(bx - tw / 2), px(by - 17), px(tw), 34);
      ctx.fillStyle = '#f3efff';
      ctx.fillText(b.text, px(bx), px(by + 6));
      ctx.globalAlpha = 1;
    }
  } else {
    drawMenuAmbience(cx, cy, def);
  }
  ctx.restore();

  // Dynamic lighting: posterised glow around hero + torches
  if (inGame && !player.dead) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const ls = lightSprite();
    const flick = 0.9 + Math.sin(globalT * 11) * 0.06 + Math.sin(globalT * 23) * 0.04;
    const hsx = (player.x - cx) * VIEW_SCALE + W / 2, hsy = (player.y - cy) * VIEW_SCALE + H / 2;
    ctx.globalAlpha = 0.85 * flick;
    ctx.drawImage(ls, hsx - 240, hsy - 240, 480, 480);
    for (const t of torchLights) {
      const txp = (t.x - cx) * VIEW_SCALE + W / 2, typ = (t.y - cy) * VIEW_SCALE + H / 2;
      if (txp < -160 || txp > W + 160 || typ < -160 || typ > H + 160) continue;
      ctx.globalAlpha = 0.55 * (0.85 + Math.sin(globalT * 13 + t.x) * 0.15);
      ctx.drawImage(ls, txp - 130, typ - 130, 260, 260);
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if (inGame) { drawEdgeIndicators(cx, cy); drawMinimap(); drawSpellHud(); }
  if (inGame && run.eclipseDark > 0 && !player.dead) {
    const hsx = (player.x - cx) * VIEW_SCALE + W / 2, hsy = (player.y - cy) * VIEW_SCALE + H / 2;
    const dg = ctx.createRadialGradient(hsx, hsy, 130, hsx, hsy, 430);
    dg.addColorStop(0, 'rgba(2,0,10,0)'); dg.addColorStop(1, 'rgba(2,0,10,' + run.eclipseDark + ')');
    ctx.fillStyle = dg; ctx.fillRect(0, 0, W, H);
  }
  // Smooth radial vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.72);
  vg.addColorStop(0, 'rgba(3,2,12,0)'); vg.addColorStop(1, 'rgba(3,2,12,0.52)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  if (inGame && hasMutator('fog') && !player.dead) {
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(11,16,38,' + (0.16 + i * 0.12) + ')';
      const m = i * 34;
      ctx.fillRect(0, m, W, 34); ctx.fillRect(0, H - m - 34, W, 34);
      ctx.fillRect(m, 0, 34, H); ctx.fillRect(W - m - 34, 0, 34, H);
    }
  }
  if (inGame && !player.dead && player.hp / stats.maxHp < 0.32) {
    const pulse = 0.20 + 0.10 * Math.sin(globalT * 6);
    ctx.fillStyle = 'rgba(255,45,64,' + pulse + ')';
    ctx.fillRect(0, 0, W, 26); ctx.fillRect(0, H - 26, W, 26);
    ctx.fillRect(0, 0, 26, H); ctx.fillRect(W - 26, 0, 26, H);
  }
  if (run && run.flashT > 0) {
    ctx.fillStyle = 'rgba(255,247,214,' + clamp(run.flashT * 1.5, 0, 0.8) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  if (hitFlash > 0) {
    ctx.fillStyle = 'rgba(255,107,129,' + (hitFlash * 0.28) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  if (joy.active) {
    pxRing(joy.ox, joy.oy, 52, 'rgba(126,240,212,0.85)', 6);
    ctx.fillStyle = 'rgba(255,209,102,0.9)';
    ctx.fillRect(px(joy.ox + joy.dx * 52 - 13), px(joy.oy + joy.dy * 52 - 13), 26, 26);
  }
}
function drawSpellHud() {
  if (!run.spells) return;
  const ids = Object.keys(run.spells);
  const x0 = 16, y0 = H - 76, sz = 52;
  ctx.save();
  ctx.font = 'bold 11px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(243,239,255,0.85)';
  ctx.fillText(ids.length ? 'SPELLS' : 'SPELLS — find a spell orb', x0, y0 - 8);
  for (let i = 0; i < MAX_SPELLS; i++) {
    const x = x0 + i * (sz + 8), id = ids[i];
    ctx.fillStyle = 'rgba(13,10,30,0.82)';
    ctx.fillRect(x, y0, sz, sz);
    if (!id) { ctx.strokeStyle = 'rgba(167,139,250,0.35)'; ctx.lineWidth = 2;
      ctx.strokeRect(x, y0, sz, sz); continue; }
    const def = SPELLS[id], sp = run.spells[id];
    const cdMax = def.cd * (sp.lvl >= 5 ? 0.72 : 1 - (sp.lvl - 1) * 0.06);
    const frac = clamp(sp.cd / cdMax, 0, 1);
    ctx.strokeStyle = sp.lvl >= 5 ? '#ffd166' : def.color; ctx.lineWidth = sp.lvl >= 5 ? 3.5 : 2.5;
    ctx.shadowColor = def.color; ctx.shadowBlur = lowFx ? 0 : (frac <= 0.02 ? 14 : 0);
    ctx.strokeRect(x, y0, sz, sz); ctx.shadowBlur = lowFx ? 0 : (0);
    const ispr = cachedSprite('icon:spell:' + id, ICON_MAPS['spell:' + id] || ICON_MAPS.chest,
      { K: '#14101f', A: def.color, W: '#ffffff', D: '#ffd166' }, false);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(ispr, x + 7, y0 + 4, sz - 14, sz - 14);
    if (frac > 0.02) { ctx.fillStyle = 'rgba(3,2,12,0.68)';
      ctx.fillRect(x, y0, sz, sz * frac);
      ctx.font = 'bold 14px monospace'; ctx.fillStyle = '#ffffff';
      ctx.fillText(sp.cd.toFixed(1), x + sz / 2, y0 + 30); }
    // level pips
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = k < sp.lvl ? (sp.lvl >= 5 ? '#ffd166' : def.color) : 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 6 + k * 9, y0 + sz - 9, 6, 6);
    }
  }
  ctx.restore();
}
function drawMinimap() {
  const mw = 148, mh = 106, mx = W - mw - 14, my = H - mh - 14;
  ctx.fillStyle = 'rgba(10,8,24,0.85)';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
  ctx.strokeRect(mx, my, mw, mh);
  const sx = x => mx + x / WORLD_W * mw, sy = y => my + y / WORLD_H * mh;
  if (run.arena) pxRing(sx(run.arena.x), sy(run.arena.y), run.arena.r / WORLD_W * mw, '#ffd166', 3);
  ctx.fillStyle = 'rgba(251,113,133,0.9)';
  for (let i = 0; i < enemies.length; i += 3) { const e = enemies[i];
    if (!e.dead) ctx.fillRect(px(sx(e.x) - 2), px(sy(e.y) - 2), 4, 4); }
  for (const p of powerups) { ctx.fillStyle = POWERUPS[p.type].color;
    ctx.fillRect(px(sx(p.x) - 3), px(sy(p.y) - 3), 6, 6); }
  if (run.boss && !run.boss.dead) { ctx.fillStyle = '#ffd166';
    ctx.fillRect(px(sx(run.boss.x) - 4), px(sy(run.boss.y) - 4), 8, 8); }
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
  ctx.strokeRect(sx(cam.x - W / VIEW_SCALE / 2), sy(cam.y - H / VIEW_SCALE / 2),
    W / VIEW_SCALE / WORLD_W * mw, H / VIEW_SCALE / WORLD_H * mh);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px(sx(player.x) - 3), px(sy(player.y) - 3), 7, 7);
}
function pixelIconUrl(key, color) {
  const rows = ICON_MAPS[key] || ICON_MAPS.chest;
  const spr = cachedSprite('icon:' + key, rows, { K: '#14101f', A: color || '#ffd166', W: '#ffffff', D: '#ffd166' }, false);
  return spr.toDataURL();
}
function drawPowerup(p) {
  const def = POWERUPS[p.type];
  if (!def) return;
  if (p.life < 4 && Math.floor(globalT * 6) % 2 === 0) return;
  const bob = Math.sin(p.t * 2.2) * 9;
  const pulse = 1 + Math.sin(globalT * 3.4 + p.t) * 0.07;
  ctx.save(); ctx.translate(px(p.x), px(p.y + bob)); ctx.scale(pulse, pulse);
  // orbiting pixel sparkles + rotating dashed halo: alive in the void
  for (let i = 0; i < 6; i++) { const a = globalT * 2.4 + i / 6 * TAU + p.t;
    ctx.fillStyle = i % 2 ? '#ffffff' : def.color;
    ctx.fillRect(px(Math.cos(a) * 52) - 3, px(Math.sin(a) * 40) - 3, 6, 6); }
  ctx.strokeStyle = def.color; ctx.globalAlpha = 0.55; ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]); ctx.lineDashOffset = -globalT * 40;
  ctx.strokeRect(-48, -48, 96, 96); ctx.setLineDash([]); ctx.globalAlpha = 1;
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = def.color;
  ctx.fillRect(-42, -42, 84, 84);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#17122b';
  ctx.fillRect(-37, -37, 74, 74);
  ctx.strokeStyle = def.color; ctx.lineWidth = 4;
  ctx.strokeRect(-37, -37, 74, 74);
  if (def.rare) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.strokeRect(-44, -44, 88, 88);
    ctx.fillStyle = '#ffd166'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'center';
    ctx.fillText(p.type === 'chest' ? '▣ VOID CHEST — 10 CARDS ▣' : '★ RARE ★', 0, -52); }
  if (p.type === 'chest') { const pu = 50 + Math.sin(globalT * 4) * 7;
    ctx.strokeStyle = 'rgba(255,209,102,0.75)'; ctx.lineWidth = 3;
    ctx.strokeRect(-pu, -pu, pu * 2, pu * 2); }
  const spr = cachedSprite('icon:' + p.type, ICON_MAPS[p.type] || ICON_MAPS.chest,
    { K: '#14101f', A: def.color, W: '#ffffff', D: '#ffd166' }, false);
  ctx.imageSmoothingEnabled = false; const ib = Math.sin(globalT * 4 + p.t) * 4; ctx.drawImage(spr, -28, -28 + ib, 56, 56);
  if (p.type !== 'chest') { ctx.fillStyle = def.color; ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center'; ctx.fillText(def.name.replace(/!$/, ''), 0, 54); }
  ctx.restore();
}
function drawEdgeIndicators(cx, cy) {
  const targets = [];
  for (const p of powerups) targets.push({ x: p.x, y: p.y, type: p.type, color: POWERUPS[p.type].color });
  if (run.boss && !run.boss.dead) targets.push({ x: run.boss.x, y: run.boss.y, type: null, color: '#ffd166' });
  if (run.shrine) targets.push({ x: run.shrine.x, y: run.shrine.y, type: null, color: (run.shrine.kind || SHRINE_KINDS[0]).color });
  if (run.huntElite && !run.huntElite.dead) targets.push({ x: run.huntElite.x, y: run.huntElite.y, type: null, color: '#e84393' });
  for (const t of targets) {
    const sxp = (t.x - cx) * VIEW_SCALE + W / 2, syp = (t.y - cy) * VIEW_SCALE + H / 2;
    if (sxp > 34 && sxp < W - 34 && syp > 34 && syp < H - 34) continue;
    const ex = clamp(sxp, 38, W - 38), ey = clamp(syp, 48, H - 38);
    const a = Math.atan2(syp - H / 2, sxp - W / 2);
    ctx.save(); ctx.translate(px(ex), px(ey));
    ctx.fillStyle = '#17122b'; ctx.fillRect(-20, -20, 40, 40);
    ctx.strokeStyle = t.color; ctx.lineWidth = 3; ctx.strokeRect(-20, -20, 40, 40);
    if (t.type) {
      const spr = cachedSprite('icon:' + t.type, ICON_MAPS[t.type],
        { K: '#14101f', A: t.color, W: '#ffffff', D: '#ffd166' }, false);
      ctx.drawImage(spr, -13, -13, 26, 26);
    } else {
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-10, -4, 20, 12); ctx.fillRect(-10, -12, 5, 8);
      ctx.fillRect(-2, -14, 5, 10); ctx.fillRect(6, -12, 5, 8);
    }
    ctx.rotate(a);
    ctx.fillStyle = t.color;
    ctx.fillRect(24, -5, 12, 10);
    ctx.restore();
  }
}
function drawBossGear(e, size, ph) {
  // v15 completely different boss silhouettes: animated pixel appendages per kind
  const u = size / 24, bob = Math.sin(ph * 1.7) * u * 0.7;
  ctx.save(); ctx.translate(px(e.x), px(e.y + bob));
  const R = (x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(px(x*u),px(y*u),px(w*u),px(h*u));};
  const C=shade(e.color,0.72),D='#b9974f',K='#0a0a12',W='#cfc7b0',Rd='#c81e2b';
  const flap=Math.sin(ph*2.2)*2;
  if(e.kind==='beam'){R(-2,-15,4,5,D);R(-1,-17,2,3,W);R(-13,-6+flap,5,2,C);R(8,-6-flap,5,2,C);R(-3,-4,6,6,W);R(-1,-2,2,2,Rd);}
  else if(e.kind==='charger'){R(-15,-11,6,3,D);R(9,-11,6,3,D);R(-16,-13,3,4,D);R(13,-13,3,4,D);R(-5,-15,3,4,D);R(2,-15,3,4,D);R(-1,-16,2,5,Rd);}
  else if(e.kind==='spiral'){for(let i=0;i<6;i++){const a=ph+i/6*TAU;R(Math.cos(a)*11-1,Math.sin(a)*9-8,2.4,2.4,i%2?D:C);}R(-12,4+flap,4,7,C);R(8,4-flap,4,7,C);}
  else if(e.kind==='slam'){R(-16,-4,6,10,K);R(10,-4,6,10,K);R(-15,-6,4,3,D);R(11,-6,4,3,D);R(-6,2,12,3,Rd);for(let i=0;i<5;i++)R(-5+i*2.4,5,1.4,2.4,W);}
  else if(e.kind==='mirror'){for(let i=0;i<3;i++){R(-16-i*2,-9+i*5+flap,7,2.4,W);R(9+i*2,-9+i*5-flap,7,2.4,W);}R(-5,-16,10,2,D);R(-2,-18,4,3,D);}
  else if(e.kind==='summoner'){R(-13,-13,4,4,C);R(9,-13,4,4,C);R(-12,-12,2,2,K);R(10,-12,2,2,K);R(11,-4,2,14,D);R(9,-8,6,5,Rd);}
  else if(e.kind==='gravity'){for(let i=0;i<7;i++){const x=-13+i*4.3;R(x,-14-Math.abs(Math.sin(ph+i))*3,2,7,'#059669');R(x+0.4,-16-Math.abs(Math.sin(ph+i))*3,1.2,3,Rd);}R(-15,3+flap,5,3,'#059669');R(10,3-flap,5,3,'#059669');}
  else if(e.kind==='eclipse'){for(let i=0;i<10;i++){const a=i/10*TAU+ph*0.25;R(Math.cos(a)*13-1,Math.sin(a)*11-7,2.2,2.2,D);}R(-5,-8,10,10,K);R(-3,-6,6,6,C);}
  else if(e.kind==='blink'){R(-16,-2+flap,8,2,W);R(8,-2-flap,8,2,W);R(-17,-4+flap,3,2,D);R(14,-4-flap,3,2,D);R(-4,-14,8,4,K);R(-2,-12,1.6,1.6,'#22d3ee');R(1,-12,1.6,1.6,'#22d3ee');}
  else if(e.kind==='zigzag'){for(let i=0;i<5;i++)R(-11+i*5,7+Math.sin(ph*2+i)*2,4,3,i%2?D:C);R(-3,-14,2,4,Rd);R(2,-14,2,4,Rd);}
  else if(e.kind==='orbit'){for(let i=0;i<4;i++){R(-16,-8+i*5+flap*(i%2?1:-1),7,2,K);R(9,-8+i*5-flap*(i%2?1:-1),7,2,K);}R(-4,-15,3,4,Rd);R(2,-15,3,4,Rd);}
  else if(e.kind==='phase'){R(-6,-17,12,2,D);R(-3,-19,6,2,W);R(-14,-5+flap,5,11,W);R(9,-5-flap,5,11,W);R(-1,-9,2,7,Rd);}
  ctx.restore();
}

function drawEnemyGear(e, size, ph) {
  // Animated signature appendages per type — silhouette motion, not recolors.
  const u = size / 22;
  ctx.save(); ctx.translate(px(e.x), px(e.y));
  const R = (x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(px(x*u),px(y*u),px(w*u),px(h*u));};
  const C=shade(e.color,0.72),D='#b9974f',K='#0a0a12',W='#cfc7b0',Rd='#c81e2b',G='#5f8f45';
  const flap=Math.sin(ph*2.6)*2.2, wag=Math.sin(ph*3.1)*1.6;
  if(e.type==='chaser'){R(-13,-2+wag,4,2,W);R(9,-2-wag,4,2,W);R(-14,0+wag,3,2,W);R(11,0-wag,3,2,W);} // claw swipes
  else if(e.type==='speeder'){R(-15,-8+flap,8,2.4,C);R(7,-8-flap,8,2.4,C);R(-16,-5+flap,6,2,K);R(10,-5-flap,6,2,K);} // wing flap
  else if(e.type==='dasher'){R(-15,-4+wag,6,2.4,C);R(-17,-6+wag,4,2,W);if(e.dashT>0||e.chargeT>0){R(-18,2,10,1.6,W);R(-20,5,12,1.6,C);}} // tail + speed lines
  else if(e.type==='tank'){R(-14,3+Math.abs(wag),5,5,K);R(9,3+Math.abs(Math.cos(ph*3.1))*2,5,5,K);R(-13,1+Math.abs(wag),3,2,D);R(10,1,3,2,D);} // fist pumps
  else if(e.type==='warden'){const p=2+Math.sin(ph*2)*0.8;R(-p/2,-2,p,p,D);R(-11,-11,3,3,C);R(8,-11,3,3,C);} // rune pulse
  else if(e.type==='splitter'){R(-6,-4+Math.sin(ph*3)*1.4,4,4,W);R(3,-2+Math.cos(ph*3)*1.4,4,4,W);R(-5,-3+Math.sin(ph*3)*1.4,2,2,K);R(4,-1+Math.cos(ph*3)*1.4,2,2,K);} // minis bounce inside
  else if(e.type==='mini'){R(-10,-8+flap,5,2,W);R(5,-8-flap,5,2,W);} // tiny wing flutter
  else if(e.type==='shooter'){R(-2,-14+Math.sin(ph*2)*1.2,4,4,D);R(-1,-13+Math.sin(ph*2)*1.2,2,2,W);} // crossbow orb glow
  else if(e.type==='summoner'){for(let i=0;i<3;i++){const a=ph*1.4+i/3*TAU;R(Math.cos(a)*12-1,-6+Math.sin(a)*6,2.2,2.2,G);}} // orbiting runes
  else if(e.type==='goblin'){R(8,4+Math.abs(wag),5,6,D);R(9,3+Math.abs(wag),3,2,W);if(Math.floor(ph*2)%3===0)R(13,1,2,2,D);} // coin sack bounce
  else if(e.type==='elite'){R(-13,-6+wag*0.5,4,12,'#7f1d1d');R(11,-10,2,12,W);R(10,-12,4,3,D);} // cape + sword glint
  else if(e.type==='worm'){for(let i=0;i<5;i++)R(-12+i*6,5+Math.sin(ph*2.4+i)*2,4,2.4,i%2?D:C);} // segment wave
  else if(e.type==='wraith'){R(-12,4+flap,4,8,C);R(8,4-flap,4,8,C);R(-4,9+wag,8,2,W);} // cloak flutter
  else if(e.type==='beetle'){if(Math.floor(ph*7)%2===0){R(-1,-16,2.4,2.4,D);R(-3,-18,1.6,1.6,Rd);R(2,-18,1.6,1.6,W);}} // fuse sparks
  else if(e.type==='phalanx'){R(12,-14+wag*0.4,2,20,D);R(11,-17+wag*0.4,4,4,W);R(-8,-4,3,10,'rgba(255,255,255,0.55)');} // spear bob + shield shine
  else if(e.type==='sniper'){if(Math.floor(ph*1.6)%3===0)R(13,-8,3,3,Rd);R(4,-6,10,1.4,'rgba(255,45,64,0.6)');} // scope glint + laser
  else if(e.type==='healer'){const p=1+Math.sin(ph*2.4)*0.5;R(11,-12,2.4,7*p,G);R(8.8,-9.8,7*p,2.4,G);} // cross pulse
  else if(e.type==='stinger'){R(-16,-10+flap,9,2.4,C);R(7,-10-flap,9,2.4,C);R(-1,8,2,7,W);R(-2,14,4,3,D);} // wings + sting
  else if(e.type==='weaver'){R(-15,-4+wag,6,3,W);R(9,-4-wag,6,3,W);R(-16,-7+wag,4,3,C);R(12,-7-wag,4,3,C);} // shoe-blades
  else if(e.type==='bulwark'){R(-15,-6,4,14,D);R(11,-6,4,14,D);R(-14,-9,2,3,W);R(12,-9,2,3,W);R(-3,-4,6,6,D);} // shield plates
  else if(e.type==='hexer'){for(let i=0;i<3;i++){const a=ph*1.8+i/3*TAU;R(Math.cos(a)*13-1,-8+Math.sin(a)*7,2.6,3.4,i%2?G:C);}} // orbiting bottles
  else if(e.type==='raider'){R(-16,-2+wag,7,2.2,W);R(9,-2-wag,7,2.2,W);if(e.dashT>0){R(-20,3,12,1.6,C);R(-22,6,14,1.6,W);}} // blades + speed lines
  else if(e.type==='mirage'){R(-15,-6+flap,5,9,C);R(10,-6-flap,5,9,C);R(-3,-14,6,2,W);} // phase ribbons
  else if(e.type==='pikeman'){R(12,-13+wag*0.4,2,17,D);R(11,-16+wag*0.4,4,4,W);R(-6,-14,3,5,Rd);} // lance + plume
  else if(e.type==='reaver'){R(-16,-4+wag,7,2.4,W);R(9,-4-wag,7,2.4,W);R(-4,-15,2.4,5,D);R(2,-15,2.4,5,D);if(e.dashChain>0)R(-3,-19,6,3,Rd);} // horns + dash pips
  else if(e.type==='dreadnought'){R(-16,-11,4.5,4.5,K);R(11.5,-11,4.5,4.5,K);R(-15.5,-13,3,2.4,D);R(12.5,-13,3,2.4,D);const p=2+Math.sin(ph*3)*1;R(-p/2,-2,p,p,Rd);} // cannons + core
  else if(e.type==='burrower'){R(-15,2+wag,6,3,W);R(9,2-wag,6,3,W);R(-16,5+wag,5,2,K);R(11,5-wag,5,2,K);} // digging claws
  ctx.restore();
}

function drawEnemy(e) {
  if (e.under) { // burrower mound + dust trail
    ctx.fillStyle = 'rgba(146,64,14,0.85)';
    ctx.beginPath(); ctx.ellipse(e.x, e.y + 8, 34, 14, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(px(e.x - 4), px(e.y - 8), 8, 8);
    return;
  }
  const frozen = run.freezeT > 0;
  const moving = Math.hypot(e.vx, e.vy) > 24;
  const frame = moving ? Math.floor(globalT * 7 + e.wob) % 4 : 0;
  const spr = enemyPxSprite(e, frame, e.flash > 0);
  // Wide silhouettes get a size boost so height/readability survives aspect.
  const sizeF = { speeder:1.9, dasher:1.7, worm:1.6, beetle:1.35, mini:1.5,
    goblin:1.25, sniper:1.3, splitter:1.2, burrower:1.2,
    stinger:1.75, raider:1.35, reaver:1.35, mirage:1.15, pikeman:1.2, dreadnought:0.82, bulwark:0.9 }[e.type] || 1;
  const size = e.type === 'boss' ? e.r * 7.6 : e.r * 4.05 * sizeF;
  const ph = globalT * (moving ? 9 : 2.6) + e.wob;
  // Per-type animation profile: flyers hover, slimes squash, heavies lumber.
  const flyer = ['speeder','wraith','mini','stinger','mirage'].includes(e.type);
  const heavy = ['tank','warden','phalanx','elite','boss','bulwark','dreadnought'].includes(e.type);
  const bobAmp = flyer ? 0.08 : heavy ? 0.015 : e.type === 'splitter' ? 0.05 : 0.035;
  const bob = moving ? -Math.abs(Math.sin(ph * (flyer ? 1.5 : 1))) * size * bobAmp
                     : Math.sin(ph) * size * (flyer ? 0.06 : 0.025);
  const squashAmp = e.type === 'splitter' ? 0.10 : e.type === 'worm' ? 0.025 : heavy ? 0.02 : 0.04;
  const squash = moving ? Math.sin(ph * 2) * squashAmp : Math.sin(ph) * 0.035;
  const tilt = clamp(e.vx * 0.00030, -0.09, 0.09) + Math.sin(ph) * (e.type === 'beetle' ? 0.05 : 0.018);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.ellipse(e.x, e.y + e.r * 1.55, e.r * (1.25 - squash), e.r * 0.34, 0, 0, TAU); ctx.fill();
  if (tierDef(run.t).light) { ctx.strokeStyle = 'rgba(20,16,31,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(e.x, e.y + bob, size * 0.42, size * 0.46, 0, 0, TAU); ctx.stroke(); }
  if (frozen) ctx.globalAlpha = 0.85;
  const drawLively = (sprite) => {
    ctx.save(); ctx.translate(px(e.x), px(e.y + bob)); ctx.rotate(tilt);
    ctx.scale((e.vx < -8 ? -1 : 1) * (1 + squash), 1 - squash);
    ctx.drawImage(sprite, -size / 2, -size * spr.height / spr.width / 2, size, size * spr.height / spr.width);
    ctx.restore();
  };
  drawLively(enemyPxSprite(e, frame, false));
  if (e.type !== 'boss') drawEnemyGear(e, size, ph);
  if (e.type === 'boss') drawBossGear(e, size, ph);
  if (e.apex) { // gold apex crown — lap variants read instantly
    ctx.fillStyle = '#ffd166';
    const cy = e.y + bob - size * 0.52;
    ctx.fillRect(px(e.x - 16), px(cy), 32, 7);
    ctx.fillRect(px(e.x - 16), px(cy - 9), 7, 10);
    ctx.fillRect(px(e.x - 4), px(cy - 12), 8, 13);
    ctx.fillRect(px(e.x + 9), px(cy - 9), 7, 10);
    ctx.fillStyle = '#ff2d40'; ctx.fillRect(px(e.x - 3), px(cy + 1), 6, 5);
  }
  if (e.decoy) { ctx.globalAlpha = 0.45; drawLively(enemyPxSprite(e, frame, false)); ctx.globalAlpha = 1; }
  if (e.flash > 0) { ctx.globalAlpha = 0.5; drawLively(spr); }
  ctx.globalAlpha = 1;
  if (frozen) { ctx.strokeStyle = 'rgba(165,243,252,0.8)'; ctx.lineWidth = 3;
    ctx.strokeRect(px(e.x - size / 2), px(e.y - size / 2), px(size), px(size)); }
  if (e.abWarn > 0) { // fair telegraph: crouch + "!" + shrinking ring
    const wf = clamp(e.abWarn / 0.55, 0, 1);
    ctx.strokeStyle = '#ff2d40'; ctx.lineWidth = 4;
    ctx.shadowColor = '#ff2d40'; ctx.shadowBlur = lowFx ? 0 : (14);
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 1.5 + wf * 46, 0, TAU); ctx.stroke();
    ctx.shadowBlur = lowFx ? 0 : (0);
    ctx.font = 'bold 30px monospace'; ctx.textAlign = 'center';
    ctx.fillStyle = '#14101f'; ctx.fillText('!', px(e.x) + 2, px(e.y - e.r - 30) + 2);
    ctx.fillStyle = '#ff2d40'; ctx.fillText('!', px(e.x), px(e.y - e.r - 30));
  }
  if (e.name) {
    const isBoss = e.type === 'boss';
    ctx.font = 'bold ' + (isBoss ? 46 : 16) + 'px monospace';
    ctx.textAlign = 'center';
    const ny = e.y - e.r - (isBoss ? 104 : 34);
    if (isBoss) { // dark name plate so it reads over any horde/background
      const tw = ctx.measureText(e.name).width;
      ctx.fillStyle = 'rgba(8,5,18,0.82)';
      ctx.fillRect(px(e.x - tw / 2 - 18), px(ny - 42), px(tw + 36), 56);
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
      ctx.strokeRect(px(e.x - tw / 2 - 18), px(ny - 42), px(tw + 36), 56);
    }
    ctx.lineWidth = isBoss ? 7 : 3; ctx.strokeStyle = '#0a0a12';
    ctx.strokeText(e.name, px(e.x), px(ny));
    ctx.fillStyle = isBoss ? '#ffd166' : '#f3efff';
    ctx.fillText(e.name, px(e.x), px(ny));
  }
  const bar = (y, frac, col, h) => {
    const w = e.r * 2;
    ctx.fillStyle = '#14101f'; ctx.fillRect(px(e.x - w / 2 - 2), px(y - 2), px(w + 4), h + 4);
    ctx.fillStyle = col; ctx.fillRect(px(e.x - w / 2), px(y), px(w * clamp(frac, 0, 1)), h);
  };
  if (e.shield > 0) bar(e.y - e.r - 24, e.shield / e.maxShield, '#2dd4bf', 5);
  if ((e.lethal || e.apex || ['tank','elite','warden','bulwark','dreadnought','reaver'].includes(e.type)) && e.hp < e.maxHp)
    bar(e.y - e.r - 15, e.hp / e.maxHp, '#ff6b81', 6);
}

// Costume overlays in hero BODY coords (sprite drawn 176x154 at -88,-77):
// head y-33..5 (face y-11..5, eyes y-6..0), torso y5..33, legs/feet y33..55.
// Every pattern 0..14 is a distinct SHAPE, not a recolor.
function drawCostumeItem(g, it, t) {
  if (!it) return;
  const C = it.color, W = it.color2, K = '#14101f', p = it.pattern;
  const R = (x, y, w, hh, col) => { g.fillStyle = col || C; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(hh)); };
  const D = shadeCss(C, 0.6);
  const sparkle = (x, y) => { if (Math.floor(t * 3 + x + y) % 3 === 0) { R(x, y, 3, 3, '#ffffff'); R(x - 3, y + 1, 9, 1.6, W); R(x + 1, y - 3, 1.6, 9, W); } };
  if (it.rarity === 'legendary') { // red legendary with a soft pulsing glow
    g.save(); g.globalAlpha = 0.22 + Math.sin(t * 4) * 0.07; g.fillStyle = '#ff2d40';
    g.beginPath(); g.arc(0, 2, 52, 0, TAU); g.fill(); g.restore();
    sparkle(-30, -34); sparkle(30, 24);
  }
  if (p >= 15) { // v22 designs: distinct base silhouette + unique motif overlay
    drawCostumeItem(g, Object.assign({}, it, { pattern: [8, 9, 10, 12, 13, 11][p - 15] }), t);
    const bob2 = Math.sin(t * 5 + p) * 3;
    if (p === 15) { R(-42, -20 + bob2, 8, 8, W); R(34, -20 - bob2, 8, 8, W); R(-39, -30 + bob2, 3, 10, C); R(37, -30 - bob2, 3, 10, C); } // comet orbs
    else if (p === 16) { for (let i = 0; i < 5; i++) R(-34 + i * 16, 44 - (i % 2) * 8, 5, 14, C); } // thorn spikes
    else if (p === 17) { for (let i = 0; i < 6; i++) { const a = t * 2 + i / 6 * TAU; R(Math.cos(a) * 44 - 3, Math.sin(a) * 40 - 3, 7, 7, i % 2 ? W : C); } } // voidglass shards
    else if (p === 18) { for (let i = 0; i < 6; i++) R(-38 + i * 14, 30 + Math.sin(t * 6 + i) * 5, 10, 6, i % 2 ? W : C); } // serpent wave
    else if (p === 19) { sparkle(-36, -28); sparkle(36, -10); sparkle(-30, 34); sparkle(30, 40); R(-4, -58 + bob2, 9, 9, W); } // starforge sparks
    else { g.save(); g.globalAlpha = 0.85; g.strokeStyle = C; g.lineWidth = 5; g.beginPath(); g.arc(0, -34 + bob2, 17, 0, TAU); g.stroke(); g.restore(); R(-3, -40 + bob2, 7, 7, W); } // hollow sun ring
    return;
  }
  if (it.slot === 'hat') {
    if (p === 0) { R(-17, -36, 34, 6); R(-12, -44, 24, 9); R(8, -38, 14, 4, W); } // scout cap + brim
    else if (p === 1) { R(-18, -48, 36, 8); R(-18, -40, 7, 22); R(11, -40, 7, 22); R(-11, -48, 22, 5, W); } // hood
    else if (p === 2) { R(-17, -46, 34, 16); R(-17, -34, 34, 4, W); R(-3, -52, 6, 8, W); } // iron helm + crest nub
    else if (p === 3) { R(-16, -38, 32, 5); R(-24, -50, 7, 16); R(17, -50, 7, 16); R(-26, -54, 6, 7, W); R(20, -54, 6, 7, W); } // horns
    else if (p === 4) { R(-20, -36, 40, 5); R(-13, -46, 26, 11); R(-8, -56, 16, 11); R(-3, -64, 7, 9, W); } // wizard cone
    else if (p === 5) { R(-14, -52, 28, 4, W); R(-14, -46, 4, 6, W); R(10, -46, 4, 6, W); R(-16, -38, 32, 5); } // sun halo
    else if (p === 6) { R(-16, -38, 32, 5); for (const sx of [-1, 1]) { R(sx * 14 - 2, -52, 4, 15); R(sx * 18 - 2, -58, 4, 9, W); R(sx * 10 - 2, -56, 4, 8, W); } } // antlers
    else if (p === 7) { for (let i = 0; i < 5; i++) R(-4, -52 + i * 3, 8, 6 - Math.abs(i - 2), i % 2 ? W : C); R(-16, -38, 32, 5, D); } // mohawk
    else if (p === 8) { R(-17, -46, 34, 15); R(-24, -52, 8, 12); R(16, -52, 8, 12); R(-8, -36, 5, 6, W); R(3, -36, 5, 6, W); } // dragon helm fangs
    else if (p === 9) { R(-15, -54, 30, 5, K); R(-15, -54, 30, 2, W); for (let i = 0; i < 5; i++) R(-15 + i * 7, -62 + (i % 2) * 4, 4, 9, W); R(-16, -38, 32, 5); } // eclipse crown
    else if (p === 10) { R(-16, -40, 32, 6); R(-4, -50, 8, 11, W); R(-13, -46, 5, 7); R(8, -46, 5, 7); sparkle(0, -56); } // galaxy diadem gem
    else if (p === 11) { R(-20, -44, 40, 10); R(-14, -50, 28, 7); R(-12, -47, 6, 5, W); R(4, -48, 7, 5, W); R(-16, -36, 32, 4, '#f2c79b'); } // mushroom cap
    else if (p === 12) { R(-18, -46, 36, 13); R(-26, -44, 8, 16); R(18, -44, 8, 16); R(-2, -58, 5, 13, W); R(-9, -52, 18, 4, W); } // kabuto
    else if (p === 13) { R(-13, -56, 26, 4, W); R(-16, -40, 32, 6); R(-4, -48, 8, 9); sparkle(14, -54); } // halo crown
    else { R(-17, -42, 34, 8); for (let i = 0; i < 5; i++) R(-16 + i * 8, -56 + (i % 2) * 5, 5, 15, W); R(-4, -40, 8, 6, '#ff2d40'); sparkle(0, -62); } // first hero crown
    sparkle(15, -46);
  } else if (it.slot === 'cape') {
    const sway = Math.sin(t * 6) * 3;
    const wing = p === 4 || p === 8 || p === 10 || p === 13;
    if (wing) { // wings spread sideways, layered feathers
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++)
        R(sx * (16 + i * 9) - (sx < 0 ? 10 : 0), -14 + i * 9 + sway * (i / 4), 11, 8, i % 2 ? W : C);
    } else if (p === 6) { // reaper cloak: long, tattered points
      for (let i = 0; i < 7; i++) R(-24 + i * 8, -6, 8, 52 - (i % 3) * 12 + sway, i % 2 ? D : C);
      R(-18, -14, 36, 9, W);
    } else if (p === 11) { // banner cape: straight panel + emblem
      R(-22, -4, 44, 58, C); R(-22, -4, 44, 6, W); R(-6, 18, 12, 12, W); R(-22, 48, 44, 6, D);
    } else if (p === 12) { // leaf mantle: overlapping leaves
      for (let r2 = 0; r2 < 4; r2++) for (let i = 0; i < 4; i++)
        R(-24 + i * 13 + (r2 % 2) * 6, -4 + r2 * 14, 11, 12, (i + r2) % 2 ? W : C);
    } else { // classic cape, jagged hem varies by pattern
      for (let i = 0; i < 6; i++) R(-25 + i * 9, -4, 9, 46 - ((i + p) % 3) * 9 + sway * (i / 6), i % 2 ? D : C);
      R(-19, -12, 38, 8, W);
      if (p === 1 || p === 5) for (let i = 0; i < 4; i++) R(-20 + i * 12, 40 - (i % 2) * 8, 6, 12, W); // flame tips
      if (p === 14) { sparkle(-18, 28); sparkle(14, 40); sparkle(0, 12); }
    }
  } else if (it.slot === 'armor') {
    if (p === 0) { R(-17, 6, 34, 30); R(-17, 14, 34, 5, D); R(-17, 26, 34, 5, D); R(-4, 6, 8, 30, W); } // leather straps
    else if (p === 11) { for (let r2 = 0; r2 < 3; r2++) R(-18, 6 + r2 * 11, 36, 9, r2 % 2 ? D : C); R(-3, 0, 6, 8, W); } // bark plates
    else if (p === 12) { for (let r2 = 0; r2 < 4; r2++) R(-19 + r2 * 2, 4 + r2 * 9, 38 - r2 * 4, 7, r2 % 2 ? W : C); R(-24, 2, 10, 14); R(14, 2, 10, 14); } // samurai do + sode
    else if (p === 13) { R(-19, 4, 38, 34); R(-12, 12, 9, 12, W); R(4, 12, 9, 12, W); R(-19, 30, 38, 5, K); R(-26, 0, 9, 16); R(17, 0, 9, 16); } // mech exoplate
    else {
      R(-18, 4, 36, 34); R(-18, 4, 36, 6, W); R(-6, 10, 12, 20, W); R(-18, 32, 36, 6, K);
      R(-25, 0, 10, 15); R(15, 0, 10, 15); // pauldrons
      if (p % 3 === 0) { R(-14, 16, 7, 7, K); R(7, 16, 7, 7, K); }
      if (p === 3 || p === 6) { R(-4, -6, 8, 12, W); } // crystal / dragon spine
      if (p === 9) { R(-30, -8, 8, 22, W); R(22, -8, 8, 22, W); } // seraph shoulder wings
      if (p === 14) { R(-5, 14, 10, 10, '#ff2d40'); sparkle(0, -14); }
    }
    sparkle(12, 18);
  } else if (it.slot === 'gloves') {
    const gy = 14 + Math.sin(t * 11) * 2; // hands at torso sides, below shoulders
    if (p === 11) { R(-40, gy - 4, 15, 15); R(25, gy - 4, 15, 15); R(-40, gy - 4, 15, 5, W); R(25, gy - 4, 15, 5, W); } // boxer gloves
    else if (p === 13) { R(-38, gy - 8, 13, 22); R(25, gy - 8, 13, 22); R(-35, gy, 7, 7, W); R(28, gy, 7, 7, W); } // mech arms
    else {
      R(-37, gy, 12, 13); R(25, gy, 12, 13); R(-37, gy, 12, 4, W); R(25, gy, 12, 4, W);
      if (p % 3 === 1) { R(-40, gy + 11, 4, 9, W); R(-33, gy + 12, 4, 9, W); R(29, gy + 12, 4, 9, W); R(36, gy + 11, 4, 9, W); } // claws
      if (p === 12) { R(-34, gy - 8, 7, 9, W); R(27, gy - 8, 7, 9, W); } // crystal mitts
      if (p === 14) { sparkle(-32, gy - 6); sparkle(30, gy - 6); }
    }
  } else if (it.slot === 'boots') {
    if (p === 11) { R(-24, 42, 15, 11); R(9, 42, 15, 11); R(-26, 34, 5, 10, W); R(21, 34, 5, 10, W); R(-24, 50, 17, 5, W); R(7, 50, 17, 5, W); } // bunny slippers + ears
    else if (p === 12) { R(-24, 38, 14, 14); R(10, 38, 14, 14); R(-21, 52, 8, 9, W); R(13, 52, 8, 9, W); } // rocket boots flames
    else {
      R(-24, 38, 14, 15); R(10, 38, 14, 15); R(-26, 49, 18, 6, W); R(8, 49, 18, 6, W);
      if (p % 3 === 2) { R(-24, 31, 6, 9, W); R(18, 31, 6, 9, W); } // shin guards
      if (p === 13) { R(-19, 32, 5, 8, W); R(14, 32, 5, 8, W); } // crystal greaves
      if (p === 14) { R(-28, 44, 6, 5, W); R(22, 44, 6, 5, W); sparkle(0, 56); } // death wings
    }
  } else if (it.slot === 'aura') {
    g.save(); g.globalAlpha = 0.9;
    if (p === 11) { for (let i = 0; i < 8; i++) { const a = t * 1.4 + i / 8 * TAU; const x = Math.cos(a) * 46, y = Math.sin(a) * 42 + 4; R(x - 4, y - 4, 8, 8, C); R(x - 2, y + 3, 4, 5, W); } } // hearts
    else if (p === 12) { for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; R(Math.cos(a) * 52 - 3, Math.sin(a) * 20 + 44, 6, 6, i % 2 ? W : C); } for (let i = 0; i < 8; i++) { const a = t + i / 8 * TAU; R(Math.cos(a) * 38 - 2, Math.sin(a) * 14 + 44, 4, 4, W); } } // rune circle at feet
    else if (p === 13) { for (let i = 0; i < 12; i++) { const x = -44 + (i * 37) % 88, y = 44 - ((t * 26 + i * 17) % 96); R(x, y, 7, 7, C); R(x + 1, y + 1, 3, 3, W); } } // bubbles rising
    else if (p % 3 === 0) { for (let i = 0; i < 14; i++) { const a = t * 2 + i / 14 * TAU; R(Math.cos(a) * 50 - 3, Math.sin(a) * 46 - 3, 6, 6, i % 2 ? W : C); } } // orbiting ring
    else if (p % 3 === 1) { for (let i = 0; i < 10; i++) { const x = -42 + i * 9, y = 40 - Math.abs(Math.sin(t * 5 + i)) * 22; R(x, y, 6, 14, C); R(x + 1, y - 6, 4, 7, W); } } // flame/shard wall
    else { for (let i = 0; i < 18; i++) { const a = -t * 2.8 + i / 18 * TAU; R(Math.cos(a) * (40 + (i % 3) * 8) - 2, Math.sin(a) * (38 + (i % 3) * 7) - 2, 5, 5, i % 2 ? W : C); } } // spiral stars
    g.restore(); if (p === 14) { sparkle(-44, -36); sparkle(42, 30); }
  } else if (it.slot === 'trail') {
    for (let i = 0; i < 6; i++) {
      const x = -34 - i * 13, y = 34 - i * 4 + Math.sin(t * 7 + i) * 4;
      g.globalAlpha = 0.85 - i * 0.12;
      if (p === 11) { R(x, y, 8, 8, C); R(x + 2, y + 7, 4, 4, W); } // hearts
      else if (p === 12) { R(x, y, 4, 12, C); R(x, y - 4, 9, 5, W); } // music notes
      else if (p === 13) { R(x, y - i * 3, 9 - i, 9 - i, C); R(x + 1, y - i * 3 + 1, 3, 3, W); } // bubbles
      else if (p % 3 === 0) R(x, y, 10 - i, 10 - i, i % 2 ? W : C);
      else if (p % 3 === 1) { R(x, y + 4, 12 - i, 5, C); R(x + 3, y - 3, 5, 8, W); } // flame licks
      else { R(x, y, 5, 5, W); R(x - 4, y + 2, 13, 2, C); R(x + 2, y - 4, 2, 13, C); } // star sparkles
    }
    g.globalAlpha = 1;
  } else if (it.slot === 'pet') {
    const x = 52, y = -6 + Math.sin(t * 4.2) * 6; // small companion beside hero
    if (p === 11) { R(x - 11, y - 12, 22, 9); R(x - 7, y - 16, 14, 5); R(x - 6, y - 3, 12, 13, '#f2c79b'); R(x - 4, y + 2, 3, 4, K); R(x + 2, y + 2, 3, 4, K); } // mushroom buddy
    else if (p === 12) { R(x - 10, y - 12, 20, 18); R(x - 6, y - 7, 4, 5, W); R(x + 3, y - 7, 4, 5, W); R(x - 2, y - 19, 4, 7, W); R(x - 7, y + 6, 14, 4, D); } // mini robot
    else if (p === 13) { R(x - 12, y - 6, 24, 16); R(x - 10, y - 13, 7, 8); R(x + 3, y - 13, 7, 8); R(x - 8, y - 11, 3, 4, K); R(x + 5, y - 11, 3, 4, K); R(x - 6, y + 4, 12, 3, W); } // void frog
    else {
      R(x - 11, y - 8, 22, 19); R(x - 11, y - 8, 22, 5, W);
      R(x - 6, y - 1, 4, 5, K); R(x + 3, y - 1, 4, 5, K); R(x - 2, y + 6, 5, 3, K);
      if (p % 4 === 0) { R(x - 12, y - 16, 6, 9); R(x + 6, y - 16, 6, 9); } // ears (pup/cat/fox)
      if (p % 4 === 1) { R(x - 20, y - 4, 9, 5, W); R(x + 11, y - 4, 9, 5, W); } // wings (owl/phoenix/dove)
      if (p % 4 === 2) { R(x - 3, y - 17, 7, 9, W); R(x + 10, y + 2, 9, 5, D); } // horn+tail (dragon)
      if (p % 4 === 3) { for (let i = 0; i < 4; i++) R(x - 9 + i * 6, y + 11, 3, 8 + (i % 2) * 4, W); } // tentacles (jelly/whale)
      if (p === 14) { R(x - 8, y - 20, 16, 4, W); sparkle(x + 14, y - 18); } // baby void god halo
    }
  }
}
function drawCostumeSet(g, scaleF, t, onlySlot, onlyItem) {
  g.save(); g.scale(scaleF, scaleF);
  const order = ['aura', 'trail', 'cape', 'armor', 'boots', 'gloves', 'hat', 'pet'];
  for (const slot of order) {
    if (onlySlot && slot !== onlySlot) continue;
    drawCostumeItem(g, onlyItem ? (onlyItem.slot === slot ? onlyItem : null) : equippedCostume(slot), t || 0);
  }
  g.restore();
}
function drawHeroPreview(g, hero, scale, onlyItem) {
  g.imageSmoothingEnabled = false;
  const spr = heroSprite(hero, 0, false);
  const size = 78 * (scale || 1);
  drawCostumeSet(g, size / 176, globalT, 'aura', onlyItem);
  drawCostumeSet(g, size / 176, globalT, 'cape', onlyItem);
  drawCostumeSet(g, size / 176, globalT, 'trail', onlyItem);
  g.drawImage(spr, -size / 2, -size * spr.height / spr.width / 2, size, size * spr.height / spr.width);
  for (const s of ['armor', 'boots', 'gloves', 'hat', 'pet']) drawCostumeSet(g, size / 176, globalT, s, onlyItem);
}
function drawPlayer() {
  const hero = heroOf(run.character);
  for (let i = 0; i < player.trail.length; i++) {
    const tr = player.trail[i], f = i / player.trail.length;
    ctx.globalAlpha = f * 0.35;
    const trailIt = equippedCostume('trail'); ctx.fillStyle = run.burstT > 0 ? '#c084fc' : (trailIt ? trailIt.color : hero.trail);
    const sz = 4 + f * 12;
    ctx.fillRect(px(tr.x - sz / 2), px(tr.y - sz / 2), px(sz), px(sz));
  }
  ctx.globalAlpha = 1;
  ctx.save(); ctx.translate(px(player.x), px(player.y));
  const magnetR = Math.min(260, stats.magnet);
  ctx.fillStyle = 'rgba(126,240,212,0.35)';
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * TAU + globalT * 0.6;
    ctx.fillRect(px(Math.cos(a) * magnetR - 2), px(Math.sin(a) * magnetR - 2), 4, 4);
  }
  if (run.character === 'helios' && !player.dead) { // Radiant Aura boundary
    ctx.fillStyle = 'rgba(251,191,36,0.75)';
    for (let i = 0; i < 44; i++) { const a = i / 44 * TAU + globalT * 0.9;
      const rr2 = 300 + Math.sin(globalT * 5 + i) * 5;
      ctx.fillRect(px(Math.cos(a) * rr2 - 3), px(Math.sin(a) * rr2 - 3), 6, 6); }
    ctx.fillStyle = 'rgba(255,247,214,0.5)';
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU - globalT * 1.4;
      ctx.fillRect(px(Math.cos(a) * 205 - 2), px(Math.sin(a) * 205 - 2), 5, 5); }
  }
  if (run.shieldT > 0) pxRing(0, 0, player.r + 19 + Math.sin(globalT * 7) * 2, 'rgba(125,211,252,0.95)', 6);
  if (stats.orbit > 0) {
    const orbitR = 78;
    ctx.fillStyle = 'rgba(255,209,102,0.4)';
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * TAU;
      ctx.fillRect(px(Math.cos(a) * orbitR - 2), px(Math.sin(a) * orbitR - 2), 4, 4);
    }
    for (let i = 0; i < stats.orbit; i++) {
      const a = player.orbitAngle + i / stats.orbit * TAU;
      const bx = Math.cos(a) * orbitR, by = Math.sin(a) * orbitR;
      ctx.save(); ctx.translate(px(bx), px(by)); ctx.rotate(globalT * 12);
      ctx.fillStyle = '#f59e0b'; ctx.fillRect(-11, -11, 22, 22);
      ctx.fillStyle = '#fff7d6'; ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath(); ctx.ellipse(0, 30, 27, 9, 0, 0, TAU); ctx.fill();
  const hurtBlink = player.hurtCd > 0 && run.shieldT <= 0 && run.cloakT <= 0 && Math.floor(globalT * 18) % 2 === 0;
  const speedNow = Math.hypot(player.vx, player.vy);
  const moving = speedNow > 30;
  const frame = moving ? Math.floor(globalT * 11) % 4 : 0;
  const ph = globalT * (moving ? 11 : 2.6);
  const bob = moving ? -Math.abs(Math.sin(ph)) * 13 : Math.sin(ph) * 4; // walk bounce / idle breathing
  const squash = moving ? Math.sin(ph * 2) * 0.07 : Math.sin(ph) * 0.03;
  const lean = clamp(player.vx * 0.00055, -0.20, 0.20); // lean into movement
  const face = Math.cos(player.angle) < 0 ? -1 : 1;
  ctx.globalAlpha = run.cloakT > 0 ? 0.38 : hurtBlink ? 0.45 : 1;
  const spr = heroSprite(hero, frame, false);
  if (player.dashT > 0) { // dash ghost trail: fading hero sprites
    for (let i = 1; i <= 4; i++) {
      ctx.globalAlpha = 0.34 - i * 0.07;
      drawPx(spr, -player.dashX * i * 34, bob - player.dashY * i * 34, 176, 154, face < 0);
    }
    ctx.globalAlpha = run.cloakT > 0 ? 0.38 : 1;
  }
  if (run.burstT > 0 || pendingLevels > 0) { // level-up / resonance aura
    const ar = 86 + Math.sin(globalT * 8) * 10;
    pxRing(0, bob, ar, run.burstT > 0 ? 'rgba(192,132,252,0.9)' : 'rgba(255,209,102,0.9)', 7);
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 10; i++) { const a = globalT * 3 + i / 10 * TAU;
      ctx.fillRect(px(Math.cos(a) * ar - 4), px(bob + Math.sin(a) * ar - 4), 8, 8); }
  }
  { // SPELL EVOLUTION LOOK: each LV5 spell adds aura, runes, crown, wings
    const evos = Object.keys(run.spells || {}).filter(id => run.spells[id].lvl >= 5);
    if (evos.length) {
      const col = SPELLS[evos[0]].color, n = evos.length;
      pxRing(0, bob, 104 + n * 9 + Math.sin(globalT * 6) * 6, col, 6);
      for (let i = 0; i < n * 3; i++) { const a = globalT * 2.2 + i / (n * 3) * TAU;
        ctx.save(); ctx.translate(px(Math.cos(a) * (104 + n * 9)), px(bob + Math.sin(a) * (104 + n * 9)));
        ctx.rotate(a + globalT * 3); ctx.fillStyle = SPELLS[evos[i % n]].color;
        ctx.fillRect(-7, -7, 14, 14); ctx.fillStyle = '#ffffff'; ctx.fillRect(-3, -3, 6, 6);
        ctx.restore(); }
      // pixel wings, wider with more evolutions
      ctx.fillStyle = col;
      for (let wI = 0; wI < 3 + n; wI++) {
        const wy = bob - 46 + wI * 17, wl = 34 + n * 10 - wI * 6, flap = Math.sin(globalT * 9 + wI) * 7;
        ctx.fillRect(px(-58 - wl), px(wy + flap), px(wl), 11);
        ctx.fillRect(px(58), px(wy - flap), px(wl), 11);
      }
      // evolution crown
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-26, bob - 104, 52, 13);
      for (let ci = 0; ci < 4; ci++) ctx.fillRect(-26 + ci * 14, bob - 122, 9, 20);
      ctx.fillStyle = col; ctx.fillRect(-5, bob - 100, 10, 10);
    }
  }
  ctx.save(); ctx.translate(0, bob); ctx.rotate(lean); ctx.scale(face * (1 + squash), 1 - squash);
  // cape + scarf flutter behind, opposite movement, pixel blocks
  const flut = Math.sin(globalT * 13) * 9, wind = clamp(-player.vx * 0.09, -26, 26);
  ctx.fillStyle = shade(hero.hull, 0.42);
  for (let i = 0; i < 5; i++)
    ctx.fillRect(-58 - i * 11 + wind * (i / 5), -34 + i * 15 + flut * (i / 4), 15, 17);
  ctx.fillStyle = hero.accent;
  for (let i = 0; i < 4; i++)
    ctx.fillRect(-40 - i * 13 + wind * (i / 4), -52 + i * 6 + Math.sin(globalT * 15 + i) * 7, 14, 9);
  drawCostumeSet(ctx, 1, globalT, 'aura');
  drawCostumeSet(ctx, 1, globalT, 'cape');
  ctx.drawImage(spr, -88, -77, 176, 154);
  for (const s of ['armor','boots','gloves','hat']) drawCostumeSet(ctx, 1, globalT, s);
  // blinking eyes + expression (pixel overlays on the face)
  const eyeBlink = (globalT % 3.4) < 0.13;
  if (eyeBlink) { ctx.fillStyle = '#f2c79b'; ctx.fillRect(-12, -6, 7, 6); ctx.fillRect(5, -6, 7, 6);
    ctx.fillStyle = '#14101f'; ctx.fillRect(-12, -3, 7, 3); ctx.fillRect(5, -3, 7, 3); }
  if (player.hurtCd > 0.25) { ctx.fillStyle = '#14101f'; ctx.fillRect(-6, 1, 12, 5); } // hurt grimace
  else if (run.burstT > 0) { ctx.fillStyle = '#fff7d6'; ctx.fillRect(-8, 1, 16, 4); } // grin
  ctx.restore();
  // aiming arm + weapon, swings with recoil on fire
  const recoil = clamp(player.fireCd * 26, 0, 13);
  ctx.save(); ctx.translate(0, bob + 6); ctx.rotate(player.angle);
  ctx.fillStyle = shade(hero.hull, 0.7); ctx.fillRect(26, -8, 34, 15); // arm
  ctx.fillStyle = '#f2c79b'; ctx.fillRect(56, -7, 13, 13); // hand
  ctx.fillStyle = '#2b2440'; ctx.fillRect(62 - recoil, -6, 46, 12); // weapon
  ctx.fillStyle = hero.accent; ctx.fillRect(100 - recoil, -4, 12, 8);
  if (player.fireCd > 0.10) { ctx.fillStyle = '#fff7d6'; ctx.fillRect(112 - recoil, -8, 15, 15); } // muzzle flash
  ctx.restore();
  { const pet = equippedCostume('pet');
    if (pet) { ctx.save(); ctx.translate(0, bob); drawCostumeItem(ctx, pet, globalT); ctx.restore(); } }
  ctx.globalAlpha = 1;
  ctx.restore();
}
function drawMenuAmbience(cx, cy, def) {
  const types = ['chaser', 'splitter', 'shooter', 'mini', 'tank', 'summoner', 'speeder', 'dasher'];
  for (let i = 0; i < 9; i++) {
    const seed = i * 137.5;
    const x = cx + Math.sin(globalT * 0.14 + seed) * 980;
    const y = cy + Math.cos(globalT * 0.11 + seed * 1.7) * 540;
    const type = types[i % types.length];
    const fake = { type, color: ENEMY_TYPES[type].color, hp: 1, maxHp: 1, stunT: 0, chargeT: 0, dashT: 0, flash: 0 };
    const spr = enemyPxSprite(fake, Math.floor(globalT * 6 + i) % 2, false);
    const size = 62 + (i % 4) * 20;
    ctx.globalAlpha = 0.9;
    drawPx(spr, x, y + Math.sin(globalT * 2 + seed) * 6, size, size * spr.height / spr.width, Math.cos(globalT * 0.14 + seed) < 0);
  }
  ctx.globalAlpha = 1;
}


// ---------------- HUD & UI flow ----------------
let hudNextAt = 0; const hudCache = {};
function hudSet(id, prop, val) {
  const k = id + prop;
  if (hudCache[k] !== val) { hudCache[k] = val; $(id)[prop] = val; }
}
function updateHud(force) {
  if (!run) return;
  if (!force && run.t < hudNextAt) return; // DOM writes at ~8Hz, not per step
  hudNextAt = run.t + 0.12;
  const hpFrac = clamp(player.hp / stats.maxHp, 0, 1);
  const hpW = Math.round(hpFrac * 200) / 2; if (hudCache.hpW !== hpW) { hudCache.hpW = hpW; $('hp-fill').style.width = hpW + '%'; }
  hudSet('hp-text','textContent', Math.ceil(player.hp) + ' / ' + stats.maxHp + '   •   LV ' + player.level);
  { const w = Math.round(clamp(player.xp / player.xpNeed * 100, 0, 100)); if (hudCache.xpW !== w) { hudCache.xpW = w; $('xp-fill').style.width = w + '%'; } }
  { const w = Math.round(clamp(run.resonance, 0, 100)); if (hudCache.resW !== w) { hudCache.resW = w; $('res-fill').style.width = w + '%'; } }
  $('res-bar').classList.toggle('bursting', run.burstT > 0);
  $('res-text').textContent = run.burstT > 0
    ? 'RESONANCE WAVE ' + run.burstT.toFixed(1) + 's'
    : run.resCooldown > 0 ? 'RESONANCE ' + Math.ceil(run.resCooldown + 6) + 's / 30s'
    : 'RESONANCE ' + Math.floor(run.resonance) + '%';
  if (run.resCooldown > 0) $('res-fill').style.width = ((24 - run.resCooldown) / 30 * 100) + '%';
  const timers = [];
  if (run.haloT > 0) timers.push('HALO ' + run.haloT.toFixed(0));
  if (run.shieldT > 0) timers.push('INVINCIBLE ' + Math.ceil(run.shieldT));
  if (run.freezeT > 0) timers.push('TIME STOP ' + run.freezeT.toFixed(1));
  if (run.vacuumT > 0) timers.push('🧲 MAGNET ' + run.vacuumT.toFixed(1));
  if (run.cloneT > 0) timers.push('CLONE ' + Math.ceil(run.cloneT));
  if (run.doubleT > 0) timers.push('TRIPLE DMG ' + Math.ceil(run.doubleT));
  if (run.overclockT > 0) timers.push('OVERCLOCK ' + Math.ceil(run.overclockT));
  if (run.gravityT > 0) timers.push('SINGULARITY ' + run.gravityT.toFixed(1));
  if (run.cloakT > 0) timers.push('CLOAK ' + run.cloakT.toFixed(1));
  if (run.dilationT > 0) timers.push('DILATION ' + run.dilationT.toFixed(1));
  if (run.dronesT > 0) timers.push('DRONES ' + Math.ceil(run.dronesT));
  if (run.flareT > 0) timers.push('SOLAR FLARE ' + run.flareT.toFixed(1));
  if (run.character === 'helios') timers.push('☀ RADIANT AURA');
  if (run.meteorT > 0) timers.push('METEORS ' + run.meteorT.toFixed(1));
  if (run.stormT > 0) timers.push('STORM ' + run.stormT.toFixed(1));
  if (run.ghostT > 0) timers.push('GHOST ' + run.ghostT.toFixed(1));
  if (run.crownT > 0) timers.push('♛ CROWN ' + run.crownT.toFixed(0));
  if (run.requiemT > 0) timers.push('REQUIEM ' + run.requiemT.toFixed(0));
  if (run.phoenix) timers.push('♨ PHOENIX READY');
  if (run.anthemT > 0) timers.push('☀ ANTHEM ' + run.anthemT.toFixed(0));
  if (run.cathedralT > 0) timers.push('ϟ CATHEDRAL ' + run.cathedralT.toFixed(0));
  if (run.gemT > 0) timers.push('◆ GEM ×3 ' + run.gemT.toFixed(0));
  if (run.dawnT > 0) timers.push('DAWNWARD ' + run.dawnT.toFixed(0));
  if (run.goldRushT > 0) timers.push('🪙 GOLD RUSH ' + Math.ceil(run.goldRushT));
  if (run.coinMulT > 0) timers.push('2x COINS ' + Math.ceil(run.coinMulT));
  if (run.curseT > 0) timers.push('HORDE FASTER ' + Math.ceil(run.curseT));
  { const cl = $('combo-line');
    if (cl) {
      const show = run.combo >= 5;
      cl.classList.toggle('hidden', !show);
      if (show) cl.textContent = '🔥 COMBO x' + run.combo + '  ' + '▮'.repeat(Math.max(1, Math.round(run.comboT))) ;
    } }
  hudSet('power-timers','textContent', timers.join('   '));
  { const hero = heroOf(run.character);
    const ab = $('ability-line');
    if (ab) ab.textContent = player.abilityCd > 0
      ? 'E — ' + hero.power + ' ' + Math.ceil(player.abilityCd) + 's'
      : 'E — ' + hero.power + ' READY';
    if (ab) ab.classList.toggle('ready', player.abilityCd <= 0);
    const db = $('dash-line');
    if (db) db.textContent = player.dashT > 0 ? 'DASH!' : player.dashCd > 0 ? 'Dash ' + player.dashCd.toFixed(1) + 's' : 'Space — Dash READY';
  }
  hudSet('timer','textContent', fmtTime(run.t));
  const def = tierDef(run.t);
  hudSet('tier-line','textContent', 'Sector ' + run.tier + ' — ' + def.name + ' • Lap ' + (Math.floor((run.tier-1)/10)+1) + ' • Endless');
  $('tier-line').style.color = def.accent;
  if (!run.boss) hudSet('objective','textContent', (run.race && !run.race.finish ? '🏁 RACE ' + fmtTime(run.t) + ' • ' : run.race && run.race.finish ? '🏁 FINISHED ' + fmtTime(run.race.finish) + ' • ' : '') +
    (run.mutator ? run.mutator.name + (run.mutator2 ? ' + ' + run.mutator2.name : '') + ' • ' : '') + BOSSES[run.bossCount % BOSSES.length].name + ' ' + fmtTime(Math.max(0, run.bossAt - run.t)));
  hudSet('stats-line','innerHTML', '☠ ' + run.kills + ' &nbsp; 🪙 ' + run.coins +
    (run.bossesBonked ? ' &nbsp; 👑×' + run.bossesBonked : ''));
  if (run.boss) $('boss-fill').style.width = clamp(run.boss.hp / run.boss.maxHp * 100, 0, 100) + '%';
}
function renderProfile() {
  const nameEl = $('menu-name');
  if (nameEl) { const idn = identity();
    nameEl.textContent = idn.name;
    const src = $('menu-name-source');
    if (src) src.textContent = idn.source === 'poki' ? 'POKI ACCOUNT'
      : idn.source === 'crazygames' ? 'CRAZYGAMES ACCOUNT' : 'GUEST'; }
  const st = $('profile-stats');
  if (st) {
    const ach = Object.keys(meta.achievements || {}).filter(k => meta.achievements[k]).length;
    st.innerHTML = 'Best score <b>' + (meta.bestScore || 0).toLocaleString() + '</b>' +
      ' • Runs <b>' + (meta.totalRuns || 0) + '</b>' +
      ' • Kills <b>' + (meta.totalKills || 0).toLocaleString() + '</b>' +
      ' • Bosses <b>' + (meta.totalBosses || 0) + '</b>' +
      ' • Achievements <b>' + ach + '/' + ACHIEVEMENTS.length + '</b>';
  }
}
function renderQuests() {
  const el = $('quest-line'); if (!el) return;
  const q = ensureQuests();
  el.innerHTML = 'QUESTS 🔥' + (meta.streakDays || 1) + 'd — ' +
    q.items.map(it => { const d = questDef(it.id);
      return '<span class="' + (it.claimed ? 'done' : '') + '">' + (it.claimed ? '✓ ' : '') + d.name +
        ' ' + Math.min(it.progress, d.goal) + '/' + d.goal + ' (+' + d.reward + '🪙)</span>'; }).join(' &nbsp;•&nbsp; ');
}
function refreshMenuMeta() { renderCharacters(); renderProfile(); renderQuests();
  { const db = $('btn-daily');
    if (db) {
      const today = todaySeed();
      const best = meta.dailyRace && meta.dailyRace.date === today ? meta.dailyRace.best : null;
      db.innerHTML = '🏁 DAILY SPEED RACE<br><small>' + today + ' • same seed for everyone • kill Agent Raka fastest' +
        (best ? ' • your best ' + fmtTime(best) : '') + '</small>';
    } }
  $('menu-meta').innerHTML =
    'Coins: ' + meta.coins.toLocaleString() +
    (meta.bestTime ? ' &nbsp;•&nbsp; Best score: ' + (meta.bestScore || 0).toLocaleString() + ' &nbsp;•&nbsp; Best: ' + fmtTime(meta.bestTime) + ' &nbsp;•&nbsp; Best kills: ' + meta.bestKills : '');
  renderMenuLeaderboard();
}
// Left-side always-visible menu leaderboard: GLOBAL top when Firebase is
// global only; offline shows a connection-required message.
let menuLbSeq = 0;
function isMyRow(e, idn) {
  if (e.playerId && e.playerId === idn.playerId) return true;
  // Legacy named doc from before guest IDs: mine if it carries the old
  // custom name saved on this device (display only; new scores use g_ key).
  const legacy = cleanName(meta.playerName || '');
  return idn.source === 'guest' && legacy && legacy !== 'YOU' &&
    cleanName(e.name) === legacy &&
    !/^(cg_|p_|g_)/.test(String(e.playerId || ''));
}
function menuLbRowsHtml(rows, emptyMsg) {
  if (!rows.length) return '<div class="menu-lb-empty">' + emptyMsg + '</div>';
  const medals = ['01', '02', '03'];
  const idn = identity();
  return rows.slice(0, 8).map((e, i) =>
    '<div class="menu-lb-row' + (i === 0 ? ' top1' : '') +
    (isMyRow(e, idn) ? ' me' : '') + '">' +
    '<span class="rk">' + (medals[i] || String(i + 1).padStart(2, '0')) + '</span>' +
    '<span class="nm">' + escapeHtml(e.name) + (e.daily || e.dailySeed ? ' 📅' : '') + '</span>' +
    '<span class="tm">' + fmtTime(e.time) + (e.heroName ? ' • ' + escapeHtml(e.heroName) : '') + '</span>' +
    '<span class="sc">' + e.score.toLocaleString() + '</span></div>'
  ).join('');
}
function renderMenuLeaderboard() {
  if (GlobalBoard.queue().length) GlobalBoard.processQueue().catch(() => {});
  const seq = ++menuLbSeq;
  const title = $('menu-lb-title'), note = $('menu-lb-note'), box = $('menu-lb-rows');
  title.textContent = 'BONK THE VOID LEADERBOARD';
  note.textContent = 'Top players worldwide — loading…';
  box.innerHTML = '<div class="menu-lb-empty">Loading global scores…</div>';
  GlobalBoard.fetchTop(false).then(data => {
    if (seq !== menuLbSeq) return;
    if (data && data.all.length) {
      note.textContent = data.stale ? 'Showing last loaded scores (offline).' : 'Top players worldwide (all-time).';
      box.innerHTML = menuLbRowsHtml(data.all, '');
    } else if (data) {
      note.textContent = 'No global scores yet — finish a run to claim #1 worldwide.';
      box.innerHTML = '<div class="menu-lb-empty">The global board is empty.<br>Your score could be first.</div>';
    } else { lbError(); }
  }).catch(lbError);
  function lbError() {
    if (seq !== menuLbSeq) return;
    note.textContent = 'Could not load global ranking.';
    box.innerHTML = '<div class="menu-lb-empty">Connection required for global ranking.' +
      '<br><span style="color:#ff6b81">' + escapeHtml(GlobalBoard.lastError || 'Network error') + '</span>' +
      '<br><button id="btn-lb-retry" class="small-btn" style="margin-top:8px">RETRY</button></div>';
    const rb = $('btn-lb-retry');
    if (rb) rb.addEventListener('click', () => { GlobalBoard.cacheTs = 0; renderMenuLeaderboard(); });
  }
  $('menu-lb-best').innerHTML = meta.bestTime
    ? 'Best score ' + (meta.bestScore || 0).toLocaleString() +
      '<br>Best time ' + fmtTime(meta.bestTime) + ' &nbsp;•&nbsp; Best kills ' + meta.bestKills +
      '<br>Coins ' + meta.coins + '<br><span id="menu-lb-pct">Top-% loading…</span>'
    : 'No runs yet';
  if (meta.bestTime) ownPercentiles().then(pct => {
    const el = $('menu-lb-pct');
    if (el) el.innerHTML = percentileLine(pct) || '';
  }).catch(() => {});
}
function cardDelta(u) {
  const f = (v, d=0) => Number(v).toFixed(d);
  if (u.power) return 'INSTANT POWER-UP';
  if (u.spell) { const cur = (run.spells[u.spell] || {}).lvl || 0;
    return cur >= 4 ? 'LV 4 → 5 ★ EVOLVE' : 'SPELL LV ' + cur + ' → ' + (cur + 1); }
  switch (u.id) {
    case 'dmg': return 'DMG ' + f(stats.dmg) + ' → ' + f(Math.min(430, stats.dmg * 1.3));
    case 'rate': return 'FIRE ' + f(stats.fireRate,1) + '/s → ' + f(Math.min(11, stats.fireRate * 1.25),1) + '/s';
    case 'multi': return 'SHOTS ' + stats.projectiles + ' → ' + (stats.projectiles + 1);
    case 'pierce': return 'PIERCE ' + stats.pierce + ' → ' + (stats.pierce + 1);
    case 'orbit': return 'BLADES ' + stats.orbit + ' → ' + (stats.orbit + 1);
    case 'bolt': return 'CHAINS ' + stats.lightning + ' → ' + (stats.lightning + 1);
    case 'nova': return 'NOVA LV ' + stats.nova + ' → ' + (stats.nova + 1);
    case 'knockback': return 'KNOCKBACK ×' + f(stats.knockback,2) + ' → ×' + f(Math.min(4.2, stats.knockback * 1.35),2);
    case 'speed': return 'SPEED ' + f(stats.speed) + ' → ' + f(Math.min(820, Math.max(stats.speed * 1.12, stats.speed + 22)));
    case 'magnet': return 'MAGNET ' + f(stats.magnet) + ' → ' + f(Math.min(260, stats.magnet * 1.18));
    case 'regen': return 'REGEN ' + f(stats.regen,1) + ' → ' + f(Math.min(6, stats.regen + 0.8),1) + ' HP/s';
    case 'crit': return 'CRIT ' + f(stats.crit * 100) + '% → ' + f(Math.min(75, stats.crit * 100 + 12)) + '%';
    case 'armor': return 'ARMOR ' + stats.armor + ' → ' + (stats.armor + 2);
    case 'hp': return 'MAX HP ' + stats.maxHp + ' → ' + (stats.maxHp + 25);
    case 'xp': return 'XP ×' + f(stats.xpMul,2) + ' → ×' + f(Math.min(4, stats.xpMul * 1.25),2);
    case 'fb:heal': return 'HP ' + Math.ceil(player.hp) + ' → ' + Math.min(stats.maxHp, Math.ceil(player.hp + stats.maxHp * 0.1));
    case 'fb:coins': return 'COINS +' + '600';
    case 'fb:hull': return 'MAX HP ' + stats.maxHp + ' → ' + (stats.maxHp + 40);
    default: return 'UPGRADE';
  }
}
function openLevelUp() {
  if ((state !== 'playing' && state !== 'levelup') || !player || player.dead || pendingLevels <= 0) return;
  state = 'levelup';
  const _lt=document.querySelector('.levelup-title'); if(_lt)_lt.textContent=chestCardsLeft>0?'▣ VOID CHEST — PICK '+(11-Math.min(10,chestCardsLeft))+' / 10':'LEVEL UP!'+(pendingLevels>1?'  ('+pendingLevels+' queued)':'');
  CG.gameplayStop();
  AudioSys.levelup();
  // Only upgrades that will actually change something: not max-stacked,
  // not already at their hard stat cap.
  const pool = UPGRADES.filter(u =>
    (run.upgradesTaken[u.id] || 0) < (u.max || 99) && !(u.capped && u.capped(stats)));
  for (const id of Object.keys(SPELLS)) {
    const owned = run.spells[id];
    if (owned && owned.lvl >= 5) continue;
    if (!owned && Object.keys(run.spells).length >= MAX_SPELLS) continue;
    const def = SPELLS[id];
    pool.push({ id: 'spell:' + id, icon: def.icon, spell: id, rare: !owned,
      name: owned ? def.name + ' LV ' + (owned.lvl + 1) : 'LEARN ' + def.name,
      desc: owned && owned.lvl + 1 >= 5 ? 'EVOLVE into ' + def.evo + ' — ' + def.desc
        : def.desc + ' (auto-casts, ' + def.cd + 's cooldown)',
      apply: () => grantSpell(id, true) });
  }
  // Instant power-up cards are RARE: most level-ups are normal upgrades/spells.
  // Power-ups mainly float in the void as world pickups. Only ~1 in 3 level-ups
  // even offers one instant card, and never more than one of the three.
  if (rand() < 0.35) {
    const ids = Object.keys(POWERUPS).filter(id => id !== 'chest' && powerUnlocked(id));
    if (ids.length) {
      const id = ids[Math.floor(rand() * ids.length)], def = POWERUPS[id];
      pool.push({ id: 'power:' + id, power: id, icon: def.icon, rare: true,
        name: def.name.replace(/!$/, ''), desc: def.desc + ' — activates instantly',
        apply: () => applyPowerup({ type: id, x: player.x, y: player.y }) });
    }
  }
  for (const fb of FALLBACK_CARDS) if (pool.length < 3) pool.push(fb);
  currentCards = [];
  while (currentCards.length < 3 && pool.length) {
    let total = 0;
    for (const u of pool) total += u.power ? 0.8 : u.rare ? 0.55 : 1;
    let roll = rand() * total, idx = 0;
    for (let i = 0; i < pool.length; i++) { roll -= pool[i].power ? 0.8 : pool[i].rare ? 0.55 : 1; if (roll <= 0) { idx = i; break; } }
    currentCards.push(pool.splice(idx, 1)[0]);
  }
  const box = $('cards');
  box.innerHTML = '';
  currentCards.forEach((u, i) => {
    const taken = run.upgradesTaken[u.id] || 0;
    const card = document.createElement('button');
    const rarity = u.spell ? 'epic' : u.rare ? 'rare' : 'common';
    card.className = 'card rarity-' + rarity + (u.rare ? ' rare' : '') + (u.spell ? ' spell-level-card' : '');
    card.style.setProperty('--card-i', i);
    const iconKey = u.spell ? 'spell:' + u.spell : u.power ? u.power : 'up:' + u.id;
    const iconColor = u.spell ? SPELLS[u.spell].color : u.power ? POWERUPS[u.power].color : (u.rare ? '#ffd166' : '#2dd4bf');
    card.innerHTML = '<span class="c-key">' + (i + 1) + '</span><span class="c-shine"></span>' +
      '<div class="c-rarity">' + (u.power ? '★ POWER-UP ★' : rarity === 'epic' ? '◆ EPIC SPELL ◆' : rarity === 'rare' ? '★ RARE ★' : 'UPGRADE') + '</div>' +
      '<div class="c-icon"><img class="px-icon" alt="" src="' + pixelIconUrl(iconKey, iconColor) + '"></div>' +
      '<div class="c-name">' + u.name + '</div>' +
      '<div class="c-delta">' + cardDelta(u) + '</div>' +
      '<div class="c-stack">' + (u.max ? taken + ' / ' + u.max + ' taken' : u.spell ? 'auto-casts in battle' : u.power ? 'instant effect' : u.id.startsWith('fb:') ? 'instant effect' : 'upgrade') + '</div>' +
      '<div class="c-desc">' + u.desc + '</div>';
    card.addEventListener('click', () => chooseCard(i));
    box.appendChild(card);
  });
  showOnly('levelup');
}
function chooseCard(i) {
  if (state !== 'levelup' || !currentCards[i]) return;
  const u = currentCards[i];
  currentCards = []; // consume instantly: a double-click can never re-apply a card
  u.apply(stats, player);
  if (u.spell) { const sp = run.spells[u.spell];
    toast(SPELLS[u.spell].icon + ' ' + (sp && sp.lvl >= 5 ? SPELLS[u.spell].evo : u.name), SPELLS[u.spell].color); }
  run.upgradesTaken[u.id] = (run.upgradesTaken[u.id] || 0) + 1;
  if (chestCardsLeft > 0) chestCardsLeft--;
  pendingLevels = Math.max(0, pendingLevels - 1);
  addParticles(player.x, player.y, '#ff6b81', 36, 250, 0.7, 4);
  rings.push({ x: player.x, y: player.y, r: 8, maxR: 130, life: 0.45, color: '#ff6b81' });
  if (pendingLevels > 0) { openLevelUp(); return; }
  showOnly(null);
  state = 'playing';
  CG.gameplayStart();
  checkEvolutions();
  updateHud();
}
function checkEvolutions() {
  for (const ev of EVOLUTIONS) {
    if (run.evolved[ev.id]) continue;
    if (!ev.need.every(id => (run.upgradesTaken[id]||0) >= 2)) continue;
    run.evolved[ev.id] = true; meta.evolutionsTotal=(meta.evolutionsTotal||0)+1; saveMeta();
    if (ev.id==='storm'){stats.projectiles=Math.min(14,stats.projectiles+2);stats.pierce+=2;}
    if (ev.id==='saw'){stats.orbit+=2;}
    if (ev.id==='tempest'){stats.lightning+=3;}
    if (ev.id==='core'){stats.nova+=3;}
    if (ev.id==='horizon'){stats.xpMul=Math.min(6,stats.xpMul*2);}
    toast('EVOLUTION — ' + ev.name, '#2dd4bf'); subtoast(ev.desc); AudioSys.levelup();
  }
}
function evaluateAchievements() {
  const fresh=[];
  meta.achRewarded = meta.achRewarded || {};
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    for (const a of ACHIEVEMENTS) {
      if (!meta.achievements[a.id] && a.test(meta)) { meta.achievements[a.id]=true; fresh.push(a); changed = true; }
      if (meta.achievements[a.id] && !meta.achRewarded[a.id]) {
        meta.achRewarded[a.id] = true; changed = true;
        if (run && !run.finalized) addCoins(a.reward || 0, 'achievement');
        else meta.coins += a.reward || 0;
      }
    }
    if (!changed) break;
  }
  if (meta.bestTime>=300 && !meta.unlocked.lancer) meta.unlocked.lancer=true;
  if ((meta.bossesTotal||0)>=1 && !meta.unlocked.aegis) meta.unlocked.aegis=true;
  if ((meta.bossesTotal||0)>=3 && !meta.unlocked.helios) meta.unlocked.helios=true;
  if (meta.bestTime>=480 && !meta.unlocked.wraith) meta.unlocked.wraith=true;
  if (meta.bestKills>=1000 && !meta.unlocked.hornet) meta.unlocked.hornet=true;
  if ((meta.bossesTotal||0)>=8 && !meta.unlocked.pyre) meta.unlocked.pyre=true;
  if (meta.bestTime>=720 && !meta.unlocked.glacia) meta.unlocked.glacia=true;
  if (meta.bestKills>=2000 && !meta.unlocked.tempest) meta.unlocked.tempest=true;
  if ((meta.bestTier||0)>=8 && !meta.unlocked.umbra) meta.unlocked.umbra=true;
  if (meta.bestTime>=900 && !meta.unlocked.oracle) meta.unlocked.oracle=true;
  if ((meta.bossesTotal||0)>=15 && !meta.unlocked.eclipse) meta.unlocked.eclipse=true;
  for (const c of CHARACTERS) if (c.unlockLevel && (meta.bestLevel||0) >= c.unlockLevel) meta.unlocked[c.id] = true;
  saveMeta();
  if (fresh.length && typeof toast === 'function') {
    toast('🏆 ' + fresh[0].name + '  +' + (fresh[0].reward || 0) + ' 🪙', '#ffd166');
    if (fresh.length > 1) subtoast('+' + (fresh.length - 1) + ' more achievements unlocked');
    if (typeof AudioSys !== 'undefined') AudioSys.levelup();
  }
  return fresh;
}
function renderCharacters() {
  const box = $('char-select'); if (!box) return; box.innerHTML = '';
  evaluateAchievements();
  for (const c of CHARACTERS) {
    const unlocked = !!meta.unlocked[c.id];
    const b = document.createElement('button');
    b.className = 'char-btn' + (meta.character === c.id ? ' selected' : '') + (unlocked ? '' : ' locked') + (c.legendary ? ' legendary-hero' : '');
    const bars = Object.entries(c.bars).map(([k, v]) =>
      '<span class="stat-row"><em>' + k + '</em><span class="stat-track"><span class="stat-fill" style="width:' +
      (v * 20) + '%"></span></span></span>').join('');
    b.innerHTML = '<canvas class="hero-preview" width="112" height="64"></canvas>' +
      '<b>' + c.name + '</b>' +
      '<span class="hero-desc">' + HERO_LORE[c.id].tag + '</span>' +
      '<span class="hero-power">E — ' + c.power + ' (' + c.cd + 's)</span>' +
      '<span class="hero-power-desc">' + c.powerDesc + '</span>' +
      (c.legendary ? '<span class="hero-passive">Passive: ' + HERO_LORE[c.id].passive + '</span>' : '') +
      '<span class="stat-bars">' + bars + '</span>' +
      (unlocked ? '' : '<span class="hero-lock">🔒 ' + c.unlock + '</span>');
    const cv = b.querySelector('.hero-preview');
    if (cv) { const g = cv.getContext('2d');
      g.imageSmoothingEnabled = false; 
      g.translate(56, 42);
      if (!unlocked && !c.legendary) g.globalAlpha = 0.45; // legendary heroes stay fully visible as a preview
      drawHeroPreview(g, c, 1.1);
      g.globalAlpha = 1;
    }
    b.addEventListener('click', () => { AudioSys.init();
      if (unlocked) { meta.character = c.id; saveMeta(); renderCharacters(); }
      else if (meta.coins >= c.cost) {
        meta.coins -= c.cost; meta.unlocked[c.id] = true; meta.character = c.id;
        saveMeta(); refreshMenuMeta(); toast(c.name + ' UNLOCKED', '#e7c873');
      } else toast('LOCKED — ' + c.unlock, '#ff6b81');
    });
    box.appendChild(b);
  }
  const hd = $('hero-detail');
  if (hd) { const c = heroOf(meta.character);
    hd.innerHTML = '<b>' + c.name + '</b> — <i>' + HERO_LORE[c.id].tag + '</i><br>' +
      'E ' + c.power + ': ' + c.powerDesc + ' · Passive: ' + HERO_LORE[c.id].passive; }
  const od = $('btn-overdrive'); if (od) od.textContent = 'Overdrive: ' + (meta.overdrive ? 'On (+50% score)' : 'Off');
}
function achProgress(a) {
  const done = !!(meta.achievements && meta.achievements[a.id]);
  const raw = Math.max(0, Math.floor(a.value ? a.value(meta) || 0 : 0));
  const val = done ? a.target : Math.min(raw, a.target);
  const fmt = v => a.fmt === 'time' ? fmtTime(v) : v.toLocaleString();
  return { done, val, target: a.target, pct: a.target ? Math.round(val / a.target * 100) : 100,
           text: fmt(val) + ' / ' + fmt(a.target) };
}
function renderSpells() {
  const grid = $('spell-grid'); if (!grid) return;
  grid.innerHTML = Object.entries(SPELLS).map(([id, s]) =>
    '<div class="spell-card" style="--sc:' + s.color + '">' +
    '<div class="spell-icon">' + s.icon + '</div>' +
    '<div class="spell-body"><b>' + s.name + '</b><span>' + s.desc + '</span>' +
    '<em>Cooldown ' + s.cd + 's · LV5 evolves → ' + s.evo + '</em></div></div>').join('');
}
function renderAchievements() {
  evaluateAchievements();
  const q = (($('ach-search') && $('ach-search').value) || '').trim().toLowerCase();
  const cat = ($('ach-cat') && $('ach-cat').value) || 'all';
  const status = ($('ach-status') && $('ach-status').value) || 'all';
  const doneCount = ACHIEVEMENTS.filter(a => meta.achievements[a.id]).length;
  const sum = $('ach-summary');
  if (sum) sum.textContent = doneCount + ' / ' + ACHIEVEMENTS.length + ' unlocked  •  ' +
    ACH_CATEGORIES.map(c => c + ' ' + ACHIEVEMENTS.filter(a => a.cat === c && meta.achievements[a.id]).length +
      '/' + ACHIEVEMENTS.filter(a => a.cat === c).length).join('  •  ');
  const rows = ACHIEVEMENTS.filter(a => {
    const p = achProgress(a);
    if (cat !== 'all' && a.cat !== cat) return false;
    if (status === 'done' && !p.done) return false;
    if (status === 'open' && p.done) return false;
    return !q || (a.name + ' ' + a.desc + ' ' + a.cat).toLowerCase().includes(q);
  });
  $('ach-list').innerHTML = rows.length ? rows.map(a => {
    const p = achProgress(a);
    return '<div class="ach-row' + (p.done ? ' done' : '') + '"><b>' + a.name +
      ' <small class="ach-cat">' + a.cat + '</small></b><span>' + a.desc + '</span>' +
      '<span class="ach-bar"><i style="width:' + p.pct + '%"></i></span>' +
      '<em>' + (p.done ? 'DONE ✓' : p.text) + '<br><small>+' + a.reward.toLocaleString() + ' 🪙</small></em></div>';
  }).join('') : '<div class="ach-row"><b>No achievements match</b><span>Try another search or filter.</span><em>—</em></div>';
}
function pauseGame() {
  if (state !== 'playing') return;
  state = 'paused';
  CG.gameplayStop();
  showOnly('pause');
}
function resumeGame() {
  if (state !== 'paused') return;
  showOnly(null);
  state = 'playing';
  CG.gameplayStart();
}
function togglePause() {
  if (state === 'playing') pauseGame();
  else if (state === 'paused') resumeGame();
}
function quitToMenu() {
  finalizeRun();
  state = 'menu';
  CG.gameplayStop();
  $('hud').classList.add('hidden');
  refreshMenuMeta();
  showOnly('menu');
}
let lastSubmitResult = null, lastEntryId = null;
function finalizeRun() {
  if (!run || run.finalized) return;
  run.finalized = true;
  // Survival reward + daily quest progress/claims, banked with run coins.
  addCoins(Math.floor(run.t / 10) * 4 + run.tier * 25, 'survival');
  run.questSnapshot = JSON.stringify(meta.quests || null);
  const quests = ensureQuests();
  for (const it of quests.items) {
    const d = questDef(it.id); if (!d || it.claimed) continue;
    it.progress = Math.max(it.progress || 0, Math.floor(d.metric(run, player)));
    if (it.progress >= d.goal) { it.claimed = true; addCoins(d.reward, 'quest'); }
  }
  meta.bestTier = Math.max(meta.bestTier || 0, run.tier);
  meta.bestBossesRun = Math.max(meta.bestBossesRun || 0, run.bossesBonked);
  meta.bestLevel = Math.max(meta.bestLevel || 0, player.level);
  meta.coins += run.coins;
  meta.bestTime = Math.max(meta.bestTime, Math.floor(run.t));
  meta.bestKills = Math.max(meta.bestKills, run.kills);
  meta.totalRuns = (meta.totalRuns || 0) + 1;
  meta.totalKills = (meta.totalKills || 0) + run.kills;
  meta.totalBosses = (meta.totalBosses || 0) + run.bossesBonked;
  meta.bestScore = Math.max(meta.bestScore || 0, run.score || computeScore());
  if (run.overdrive) meta.bestOverdrive = Math.max(meta.bestOverdrive || 0, Math.floor(run.t));
  const coinsBeforeAch = meta.coins; evaluateAchievements(); evaluateLegendary(); run.bonusCoins = meta.coins - coinsBeforeAch; saveMeta();
  // EVERY finished run submits: death, quit to menu, restart, shop.
  if (run.t >= 5 && !run.submitted) {
    run.submitted = true;
    if (!run.lbEntryId) recordLeaderboardEntry();
    const entry = meta.leaderboard.find(e => e.id === run.lbEntryId);
    if (entry) {
      lastEntryId = entry.id;
      submitScoreEverywhere(entry.score || 0);
      lastSubmitResult = GlobalBoard.submit(entry); // queued first; never lost
    }
  }
}
function updateSubmitStatus(entry) {
  // Submission is automatic at death (finalizeRun) — no submit button.
  // A write happens only when the run beats this name's stored best.
  const el = $('end-rank');
  el.textContent = 'Submitting score…';
  const done = async res => {
    if (!res || !res.ok) {
      el.textContent = 'Score saved — will submit automatically when back online.';
      return;
    }
    try {
      const key = entryKey(entry);
      let best = Math.max(entry.score, (res && res.best) || 0);
      // Legacy same-name doc may hold a higher best than the name-keyed doc.
      const data = await GlobalBoard.fetchTop(false);
      if (data) {
        const mine = data.all.find(e => entryKey(e) === key ||
          (!String(e.playerId || '').startsWith('cg_') && nameKey(e.name) === key));
        if (mine) best = Math.max(best, mine.score);
      }
      const above = await GlobalBoard.countAbove(best, 'scores');
      let pctLine = '';
      try {
        const pct = await ownPercentiles();
        // End screen shows this run's standing even if a legacy doc differs.
        if (!pct.global || pct.global.rank !== above + 1)
          pct.global = await GlobalBoard.percentileFor(best, 'scores').catch(() => pct.global);
        pctLine = percentileLine(pct);
        if (pctLine) pctLine = '<br><span style="color:#ffd166">' + pctLine + '</span>';
      } catch (e) {}
      let taunt = '';
      if (data && data.all.length && above > 0) {
        const top = data.all[0];
        if (top && top.score > best) taunt = '<br><span style="color:#ffd166">🔥 Only ' +
          (top.score - best).toLocaleString() + ' points from #1 (' + escapeHtml(top.name) + ') — one more run?</span>';
      } else if (above === 0) taunt = '<br><span style="color:#ffd166">👑 You ARE #1. Defend the bonk throne.</span>';
      el.innerHTML = (res && res.kept
        ? 'Best score kept (' + best.toLocaleString() + ') — Global Rank <b>#'
        : 'New best submitted — Global Rank <b>#') + (above + 1) + '</b>' + pctLine + taunt;
      renderMenuLeaderboard();
    } catch (e) { el.textContent = 'Score submitted. Global rank unavailable (offline).'; }
  };
  if (lastSubmitResult && lastEntryId === entry.id) lastSubmitResult.then(done);
  else GlobalBoard.submit(entry).then(done);
}
function finishRunInner() {
  state = 'end';
  const entry = recordLeaderboardEntry();
  meta.bestScore = Math.max(meta.bestScore || 0, run.score); saveMeta();
  CG.gameplayStop();
  const hero = heroOf(run.character);
  $('end-title').textContent = 'Run ended';
  $('end-sub').textContent = DEATH_LINES[Math.floor(Math.random() * DEATH_LINES.length)] + ' ' +
    (run.deathCause ? 'Fell to ' + run.deathCause + ' • ' : '') + hero.name + ' — Sector ' + run.tier + ' ' + tierDef(run.t).name +
    (run.daily ? ' • Daily Seed' : ' • Endless') + (run.overdrive ? ' • Overdrive' : '');
  // Submit globally right away (queued first), then show exact status + rank.
  finalizeRun();
  updateSubmitStatus(entry);
  // Big score count-up
  const scoreEl = $('end-score'), target = run.score, t0 = performance.now();
  const tickCount = now => {
    const f = Math.min(1, (now - t0) / 950);
    const eased = 1 - Math.pow(1 - f, 3);
    scoreEl.textContent = Math.round(target * eased).toLocaleString();
    if (f < 1 && state === 'end') requestAnimationFrame(tickCount);
  };
  requestAnimationFrame(tickCount);
  { const ei = $('end-identity'); if (ei) ei.textContent = 'Leaderboard: ' + identity().name; }
  const isBest = run.score >= (meta.bestScore || 0) && run.t > 20;
  $('end-stats').innerHTML =
    '<span>Time survived</span><span class="v">' + fmtTime(run.t) + ' <em>(' + (Math.floor(run.t) * 10).toLocaleString() + ')</em></span>' +
    '<span>Kills</span><span class="v">' + run.kills.toLocaleString() + ' <em>(' + (run.kills * 25).toLocaleString() + ')</em></span>' +
    '<span>Level reached</span><span class="v">' + player.level + ' <em>(' + (player.level * 150).toLocaleString() + ')</em></span>' +
    '<span>Bosses defeated</span><span class="v">👑 ' + run.bossesBonked + ' <em>(' + (run.bossesBonked * 1500).toLocaleString() + ')</em></span>' +
    '<span>Sector reached</span><span class="v">' + run.tier + ' — ' + tierDef(run.t).name + '</span>' +
    '<span>Hero</span><span class="v">' + hero.name + '</span>' +
    '<span>Coins earned</span><span class="v">🪙 ' + (run.coins + (run.bonusCoins||0)).toLocaleString() + '</span>' +
    Object.entries(run.rewards || {}).filter(([,v]) => v > 0).map(([k,v]) =>
      '<span class="reward-src">↳ ' + ({kills:'Kills',boss:'Bosses/elites',sector:'Sector bonuses',chest:'Chests & storms',survival:'Survival',quest:'Daily quests',achievement:'Achievements'}[k] || k) +
      '</span><span class="v">🪙 ' + v.toLocaleString() + '</span>').join('') +
    ((run.bonusCoins||0) ? '<span class="reward-src">↳ Achievements</span><span class="v">🪙 ' + run.bonusCoins.toLocaleString() + '</span>' : '') +
    '<span>Best score</span><span class="v">' + (meta.bestScore || 0).toLocaleString() + (isBest ? ' ★ NEW' : '') + '</span>';
  const canRevive = !run.revived && CG.hasRewardedAd();
  $('btn-revive').classList.toggle('hidden', !canRevive);
  $('hud').classList.add('hidden');
  showOnly('end');
}
function finishRun() {
  // v15: end screen ALWAYS appears, even if scoring/submit/UI throws at LV169.
  try { finishRunInner(); }
  catch (err) {
    window.__VOIDBORN_LAST_ERROR__ = String(err && err.stack || err);
    try { finalizeRun(); } catch (e) {}
    state = 'end';
    try {
      $('end-title').textContent = 'Run ended';
      $('end-sub').textContent = (run && run.deathCause ? 'Fell to ' + run.deathCause + ' • ' : '') + 'Sector ' + (run ? run.tier : 1);
      $('end-score').textContent = (run ? computeScore() : 0).toLocaleString();
      $('end-rank').textContent = 'Score saved.';
      $('hud').classList.add('hidden');
    } catch (e) {}
    showOnly('end');
  }
}
function revive() {
  CG.rewardedAd(() => {
    run.revived = true;
    run.endTimer = -1;
    if (run.lbEntryId) {
      GlobalBoard.dequeue(run.lbEntryId); // drop tentative entry if not yet sent
      meta.leaderboard = meta.leaderboard.filter(e => e.id !== run.lbEntryId);
      run.lbEntryId = null; saveMeta();
    }
    run.submitted = false; run.finalized = false;
    meta.totalRuns = Math.max(0, (meta.totalRuns || 1) - 1);
    meta.totalKills = Math.max(0, (meta.totalKills || 0) - run.kills);
    meta.totalBosses = Math.max(0, (meta.totalBosses || 0) - run.bossesBonked);
    meta.coins = Math.max(0, meta.coins - run.coins - (run.bonusCoins || 0));
    if (run.questSnapshot) { try { meta.quests = JSON.parse(run.questSnapshot); } catch (e) {} }
    run.rewards = {}; run.bonusCoins = 0;
    saveMeta();
    player.dead = false; run.deathCause = null; run.dmgWindow = 0;
    player.hp = Math.round(stats.maxHp * 0.5);
    player.hurtCd = 2;
    run.shieldT = 2.5;
    ebullets = [];
    for (const e of enemies) {
      const a = Math.atan2(e.y - player.y, e.x - player.x);
      e.vx += Math.cos(a) * 560; e.vy += Math.sin(a) * 560;
    }
    rings.push({ x: player.x, y: player.y, r: 10, maxR: 280, life: 0.55, color: '#2dd4bf' });
    showOnly(null);
    $('hud').classList.remove('hidden');
    state = 'playing';
    CG.gameplayStart();
    toast('REVIVED', '#2dd4bf');
    updateHud();
  }, () => {
    $('btn-revive').classList.add('hidden');
    toast('AD UNAVAILABLE', '#ff6b81');
  });
}

// ---------------- Shop UI ----------------
function renderShop() {
  $('shop-coins').textContent = 'Coins: ' + meta.coins.toLocaleString() + ' — heroes and power-ups are long-term unlocks.';
  const grid = $('shop-grid');
  grid.innerHTML = '';
  for (const def of SHOP) {
    const lvl = shopLvl(def.id), maxed = lvl >= def.max, cost = shopCost(def);
    const item = document.createElement('div');
    item.className = 'shop-item';
    const pips = '●'.repeat(lvl) + '○'.repeat(def.max - lvl);
    item.innerHTML = '<div class="si-icon">' + def.icon + '</div>' +
      '<div class="si-name">' + def.name + '</div>' +
      '<div class="si-desc">' + def.desc + '</div>' +
      '<div class="si-pips">' + pips + '</div>';
    const btn = document.createElement('button');
    btn.textContent = maxed ? 'Maxed' : 'Buy — 🪙 ' + cost;
    btn.disabled = maxed || meta.coins < cost;
    btn.addEventListener('click', () => {
      if (meta.coins < shopCost(def) || shopLvl(def.id) >= def.max) return;
      meta.coins -= shopCost(def);
      meta.shop[def.id] = shopLvl(def.id) + 1;
      saveMeta();
      AudioSys.init(); AudioSys.coin();
      renderShop(); refreshMenuMeta();
    });
    item.appendChild(btn);
    grid.appendChild(item);
  }
  const pgrid = $('power-shop-grid');
  if (pgrid) {
    pgrid.innerHTML = '';
    for (const id of Object.keys(POWERUPS)) {
      const def = POWERUPS[id], owned = powerUnlocked(id);
      const item = document.createElement('div');
      item.className = 'shop-item' + (owned ? ' unlocked' : '') + (id === 'bonk' ? ' power-highlight' : '');
      item.dataset.powerId = id;
      item.innerHTML = '<div class="si-icon"><img class="px-icon shop-px" alt="" src="' + pixelIconUrl(id, def.color) + '"></div>' +
        '<div class="si-name">' + def.name.replace('!','') + (id === 'bonk' ? ' <span class="si-new">NEW</span>' : '') + '</div>' +
        '<div class="si-desc">' + def.desc + '</div>' +
        '<div class="si-cost">' + (id === 'chest' ? '✓ VERY RARE IN THE VOID' : id === 'bonk' ? '✓ FREE • IN DROP POOL' : owned ? '✓ IN DROP POOL' : '🔒 ' + def.cost.toLocaleString() + ' coins') + '</div>';
      const btn = document.createElement('button');
      btn.textContent = owned ? 'Unlocked' : 'Unlock — 🪙 ' + def.cost.toLocaleString();
      btn.disabled = owned || meta.coins < def.cost;
      btn.addEventListener('click', () => {
        if (powerUnlocked(id) || meta.coins < def.cost) return;
        meta.coins -= def.cost;
        meta.powerUnlocks = meta.powerUnlocks || {};
        meta.powerUnlocks[id] = true;
        saveMeta(); AudioSys.init(); AudioSys.coin(); AudioSys.powerup();
        toast(def.name.replace('!','') + ' UNLOCKED', def.color);
        renderShop(); refreshMenuMeta();
      });
      item.appendChild(btn);
      pgrid.appendChild(item);
    }
  }
}
function openShop() {
  finalizeRun();
  CG.gameplayStop();
  state = 'menu';
  $('hud').classList.add('hidden');
  renderShop();
  showOnly('shop');
}


// ---------------- Costume shop UI ----------------
let costumeSlot = 'hat', costumeRarity = 'all';
function renderCostumes() {
  evaluateLegendary();
  const coinsEl = $('costume-coins'); if (!coinsEl) return;
  const ownedN = Object.keys(meta.costumesOwned || {}).filter(k => meta.costumesOwned[k]).length;
  coinsEl.innerHTML = 'Coins: <b>' + meta.coins.toLocaleString() + '</b> · Owned <b>' + ownedN + '/' + COSTUMES.length +
    '</b> · Cosmetic only — flex, no stats. Mythics are the long grind.';
  const pv = $('costume-preview');
  if (pv) { const g = pv.getContext('2d'); g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, pv.width, pv.height);
    g.fillStyle = '#120e26'; g.fillRect(0, 0, pv.width, pv.height);
    g.save(); g.translate(pv.width / 2, pv.height / 2 + 18);
    drawHeroPreview(g, heroOf(meta.character), 2.05);
    g.restore();
    const eq = COSTUME_SLOTS.map(s => equippedCostume(s.id)).filter(Boolean);
    $('costume-equipped').textContent = eq.length ? 'Equipped: ' + eq.map(x => x.name).join(' · ') : 'Nothing equipped — pick a slot below.';
  }
  const tabs = $('costume-tabs'); tabs.innerHTML = '';
  for (const s of COSTUME_SLOTS) {
    const b = document.createElement('button');
    b.className = 'lb-tab' + (costumeSlot === s.id ? ' active' : '');
    b.textContent = s.name + (equippedCostume(s.id) ? ' ✓' : '');
    b.addEventListener('click', () => { costumeSlot = s.id; renderCostumes(); });
    tabs.appendChild(b);
  }
  const rtabs = $('costume-rarity-tabs');
  if (rtabs) { rtabs.innerHTML = '';
    for (const r of [{ id:'all', name:'ALL', color:'#f3efff' }].concat(RARITIES)) {
      const b = document.createElement('button');
      b.className = 'lb-tab' + (costumeRarity === r.id ? ' active' : '');
      b.style.color = r.color; b.style.borderColor = r.color;
      b.textContent = r.name;
      b.addEventListener('click', () => { costumeRarity = r.id; renderCostumes(); });
      rtabs.appendChild(b);
    } }
  const grid = $('costume-grid'); grid.innerHTML = '';
  for (const it of COSTUMES.filter(x => x.slot === costumeSlot && (costumeRarity === 'all' || x.rarity === costumeRarity))) {
    const owned = !!(meta.costumesOwned || {})[it.id];
    const equipped = (meta.costumeEquipped || {})[it.slot] === it.id;
    const card = document.createElement('div');
    card.className = 'costume-card rarity-' + it.rarity + (equipped ? ' equipped' : '');
    card.style.borderColor = it.rarityColor;
    card.innerHTML = '<canvas class="costume-icon" width="112" height="96"></canvas>' +
      '<div class="si-name">' + it.name + '</div>' +
      '<div class="costume-rarity" style="color:' + it.rarityColor + '">' + it.rarityName + '</div>' +
      '<div class="si-cost">' + (owned ? (equipped ? '✓ EQUIPPED' : 'OWNED')
        : it.rarity === 'legendary' ? '🔒 FEAT ONLY — NOT FOR SALE' : '🪙 ' + it.price.toLocaleString()) + '</div>' +
      (it.rarity === 'legendary' && !owned ? (() => { const pr = legendaryProgress(it);
        return '<div class="feat-label">' + pr.label + '</div>' +
          '<div class="feat-track"><div class="feat-fill" style="width:' + Math.round(pr.cur / pr.goal * 100) + '%"></div></div>' +
          '<div class="feat-progress">' + pr.text + '</div>'; })() : '');
    const cv = card.querySelector('.costume-icon');
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    g.fillStyle = '#0d0a1e'; g.fillRect(0, 0, 112, 96);
    g.save(); g.translate(56, 50);
    drawHeroPreview(g, heroOf(meta.character), 1.05, it);
    g.restore();
    const btn = document.createElement('button');
    btn.textContent = equipped ? 'UNEQUIP' : owned ? 'EQUIP'
      : it.rarity === 'legendary' ? '🔒 LOCKED — COMPLETE THE FEAT' : 'BUY — 🪙 ' + it.price.toLocaleString();
    btn.disabled = !owned && (it.rarity === 'legendary' || meta.coins < it.price);
    btn.addEventListener('click', () => {
      AudioSys.init();
      const ok = owned ? equipCostume(it.id) : buyCostume(it.id);
      if (ok) { AudioSys.coin(); AudioSys.powerup(); toast(it.name.toUpperCase(), it.rarityColor); }
      renderCostumes(); refreshMenuMeta(); renderCharacters();
    });
    card.appendChild(btn);
    grid.appendChild(card);
  }
}
function openCostumes() {
  finalizeRun(); CG.gameplayStop(); state = 'menu';
  $('hud').classList.add('hidden');
  renderCostumes(); showOnly('costumes');
}

// ---------------- Leaderboard (async, local-first) ----------------
// Score = time×10 + kills×25 + level×150 + bosses×1500.
// Entries kept only for best-score stat + global submission.
function computeScore() {
  return Math.round((Math.floor(run.t) * 10 + run.kills * 25 + player.level * 150 + run.bossesBonked * 1500) * (run.overdrive ? 1.5 : 1));
}
function recordLeaderboardEntry() {
  run.score = computeScore();
  const idn = identity();
  const entry = {
    id: Date.now() + '-' + Math.floor(Math.random() * 1e6),
    name: idn.name,
    playerId: idn.playerId,
    playerCode: idn.playerCode,
    hero: run.character,
    heroName: heroOf(run.character).name,
    dailySeed: todaySeed(),
    score: run.score,
    time: Math.floor(run.t),
    kills: run.kills,
    level: player.level,
    bosses: run.bossesBonked,
    tier: run.tier,
    daily: !!run.daily,
    date: new Date().toISOString(),
  };
  meta.leaderboard.push(entry);
  meta.leaderboard.sort((a, b) => b.score - a.score);
  meta.leaderboard = meta.leaderboard.slice(0, 100);
  run.lbEntryId = entry.id;
  run.lbRank = meta.leaderboard.findIndex(e => e.id === entry.id) + 1;
  saveMeta();
  return entry;
}
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
let lbTab = 'all', lbReturnTo = 'menu';
function renderLeaderboard() {
  document.querySelectorAll('.lb-tab').forEach(t =>
    t.classList.toggle('active', t.dataset.tab === lbTab));
  const filter = $('lb-hero-filter');
  if (filter) filter.classList.toggle('hidden', lbTab !== 'hero');
  const wrap = $('lb-table-wrap');
  wrap.innerHTML = '<div class="lb-empty">Loading global scores…</div>';
  const pctEl = $('lb-percentile');
  if (pctEl) { pctEl.textContent = 'Loading your top-%…';
    ownPercentiles().then(pct => {
      const line = percentileLine(pct);
      pctEl.innerHTML = line || 'Finish a run to earn your global + daily top-%';
    }).catch(() => { pctEl.textContent = ''; }); }
  const offline = () => {
    wrap.innerHTML = '<div class="lb-empty">Connection required for global ranking.<br>' + escapeHtml(GlobalBoard.lastError || 'Network error') + '<br><button id="btn-lb-retry2" class="small-btn" style="margin-top:8px">RETRY</button></div>'; const rb2 = $('btn-lb-retry2'); if (rb2) rb2.addEventListener('click', renderLeaderboard);
  };
  GlobalBoard.fetchTop(false).then(async data => {
    if (!data) { offline(); return; }
    if (lbTab === 'daily') {
      renderLbTable(data.daily, 'No global daily scores yet today.<br>Finish a run and claim today\'s #1.');
    } else if (lbTab === 'hero') {
      const hero = filter ? filter.value : 'vessel';
      const rows = data.all.filter(e => e.hero === hero);
      renderLbTable(rows, 'No global ' + heroOf(hero).name + ' scores yet.<br>Finish a run with this hero and claim #1.');
    } else {
      let ownRow = null;
      const idn = identity();
      if (!data.all.some(e => isMyRow(e, idn))) {
        try { // outside top 100: one doc read + one count query, no scan
          const own = await GlobalBoard.fetchOwn('scores', idn.key);
          if (own && own.score > 0)
            ownRow = Object.assign({}, own, { rank: (await GlobalBoard.countAbove(own.score, 'scores')) + 1 });
        } catch (e) {}
      }
      renderLbTable(data.all, 'No global scores yet — finish a run and claim #1 worldwide.', ownRow);
    }
  }).catch(offline);
}
function renderLbTable(rows, emptyMsg, ownRow) {
  const wrap = $('lb-table-wrap');
  if (!rows.length) {
    wrap.innerHTML = '<div class="lb-empty">' + emptyMsg + '</div>';
    return;
  }
  const idn = identity();
  const isMine = e => isMyRow(e, idn) || (run && e.id === run.lbEntryId);
  const medals = ['01', '02', '03'];
  const shown = rows.slice(0, 50);
  const myIdx = rows.findIndex(isMine);
  const rowHtml = (e, i, pinned) => {
    const d = new Date(e.date);
    const dateStr = isNaN(d) ? '' : d.toLocaleDateString(undefined,
      { day: 'numeric', month: 'short', year: 'numeric' });
    return '<tr class="' + (isMine(e) ? 'me ' : '') + (i === 0 ? 'top1 ' : '') + (pinned ? 'pinned' : '') + '">' +
      '<td>' + (medals[i] || (i + 1)) + '</td>' +
      '<td>' + escapeHtml(e.name) + (e.daily ? ' 📅' : '') + '</td>' +
      '<td>' + e.score.toLocaleString() + '</td>' +
      '<td>' + fmtTime(e.time) + '</td>' +
      '<td>' + e.kills + '</td>' +
      '<td>' + e.level + '</td>' +
      '<td>' + escapeHtml(e.heroName || (e.hero ? heroOf(e.hero).name : '—')) + '</td>' +
      '<td>' + dateStr + '</td></tr>';
  };
  let html = '<table><thead><tr><th>#</th><th>PLAYER</th><th>SCORE</th><th>TIME</th>' +
             '<th>KILLS</th><th>LV</th><th>HERO</th><th>DATE</th></tr></thead><tbody>';
  shown.forEach((e, i) => { html += rowHtml(e, i, false); });
  if (myIdx >= shown.length) html += rowHtml(rows[myIdx], myIdx, true); // pinned own row
  else if (myIdx < 0 && ownRow) html += rowHtml(ownRow, ownRow.rank - 1, true);
  wrap.innerHTML = html + '</tbody></table>';
}
function openLeaderboard(from) {
  lbReturnTo = from || 'menu';
  renderLeaderboard();
  showOnly('leaderboard');
}
// ---------------- Viral hooks: share card + challenge link ----------------
function challengeLink() {
  const seed = run && run.seed !== undefined ? run.seed : Math.floor(Math.random() * 4294967295);
  return location.origin + location.pathname + '?seed=' + seed;
}
async function copyChallenge() {
  const link = challengeLink();
  const text = '⚔ BONK THE VOID challenge — same seed, beat my score ' +
    (run ? computeScore().toLocaleString() : '') + ': ' + link;
  try { await navigator.clipboard.writeText(text); toast('CHALLENGE LINK COPIED', '#2dd4bf'); }
  catch (e) { prompt('Copy your challenge link:', text); }
}
function downloadScoreCard() {
  if (!run) return;
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  x.fillStyle = '#0d0a1e'; x.fillRect(0, 0, 1080, 1350);
  for (let i = 0; i < 260; i++) { x.fillStyle = ['#2dd4bf','#ffd166','#ff6b81','#a78bfa'][i % 4];
    x.globalAlpha = 0.25 + (i % 5) * 0.12; x.fillRect((i * 173) % 1080, (i * 311) % 1350, 8, 8); }
  x.globalAlpha = 1; x.strokeStyle = '#ffd166'; x.lineWidth = 14; x.strokeRect(28, 28, 1024, 1294);
  x.textAlign = 'center'; x.fillStyle = '#f3efff';
  x.font = 'bold 92px "Courier New", monospace'; x.fillText('BONK', 540, 190);
  x.fillStyle = '#ff4757'; x.fillText('THE VOID', 540, 292);
  x.fillStyle = '#8b85b3'; x.font = 'bold 34px "Courier New", monospace';
  x.fillText(identity().name + '  •  ' + heroOf(run.character).name, 540, 372);
  x.fillStyle = '#ffd166'; x.font = 'bold 150px "Courier New", monospace';
  x.fillText(computeScore().toLocaleString(), 540, 560);
  x.fillStyle = '#7ef0d4'; x.font = 'bold 40px "Courier New", monospace'; x.fillText('SCORE', 540, 622);
  const rows = [['🪙 COINS', (run.coins || 0).toLocaleString()], ['☠ KILLS', run.kills.toLocaleString()],
    ['⏱ SURVIVED', fmtTime(run.t)], ['⭐ LEVEL', player.level], ['👑 BOSSES', run.bossesBonked],
    ['🌀 SECTOR', run.tier]];
  x.font = 'bold 46px "Courier New", monospace';
  rows.forEach((r, i) => { const y = 730 + i * 78;
    x.textAlign = 'left'; x.fillStyle = '#b9b3d9'; x.fillText(r[0], 190, y);
    x.textAlign = 'right'; x.fillStyle = '#f3efff'; x.fillText(String(r[1]), 890, y); });
  x.textAlign = 'center'; x.fillStyle = '#ff8fa3'; x.font = 'italic bold 36px "Courier New", monospace';
  x.fillText(run.deathCause ? 'Fell to ' + run.deathCause : 'The void bonked back.', 540, 1242);
  x.fillStyle = '#8b85b3'; x.font = 'bold 28px "Courier New", monospace';
  x.fillText('Beat this run — challenge seed ' + (run.seed ?? ''), 540, 1296);
  const a = document.createElement('a');
  a.download = 'bonk-the-void-' + computeScore() + '.png';
  a.href = c.toDataURL('image/png'); a.click();
  toast('SCORE CARD SAVED', '#ffd166');
}
// ---------------- Wire buttons ----------------
function on(id, fn) { $(id).addEventListener('click', () => { AudioSys.init(); fn(); }); }
on('btn-play', () => startRun(false));
on('btn-daily', () => startRun(true));
on('btn-shop', () => openShop());
on('btn-costumes', () => openCostumes());
on('btn-costumes-back', () => { refreshMenuMeta(); renderCharacters(); showOnly('menu'); });
on('btn-how', () => showOnly('howto'));
{ const sel = $('ach-cat');
  if (sel && sel.options.length <= 1) for (const c of ACH_CATEGORIES) {
    const o = document.createElement('option'); o.value = c; o.textContent = c; sel.appendChild(o); }
  for (const id of ['ach-search','ach-cat','ach-status']) {
    const el = $(id); if (el) el.addEventListener('input', renderAchievements); } }
on('btn-achievements', () => { renderAchievements(); showOnly('achievements'); });
on('btn-spells', () => { renderSpells(); showOnly('spells'); });
on('btn-spells-back', () => { refreshMenuMeta(); showOnly('menu'); });
on('btn-ach-back', () => { refreshMenuMeta(); showOnly('menu'); });
on('btn-overdrive', () => { meta.overdrive=!meta.overdrive; saveMeta(); renderCharacters(); });
on('btn-how-back', () => { refreshMenuMeta(); showOnly('menu'); });
on('btn-shop-back', () => { refreshMenuMeta(); showOnly('menu'); });
on('btn-pause', togglePause);
on('btn-ability', () => useAbility());
on('btn-mute', () => AudioSys.setMuted(!AudioSys.muted));
on('btn-resume', resumeGame);
on('btn-restart-pause', () => { const d = run && run.daily; finalizeRun(); startRun(d); });
on('btn-quit-pause', quitToMenu);
on('btn-share-card', downloadScoreCard);
on('btn-challenge', copyChallenge);
on('btn-again', () => { const d = run && run.daily; finalizeRun(); startRun(d); });
on('btn-end-shop', () => openShop());
on('btn-end-menu', quitToMenu);
on('btn-revive', revive);
on('btn-leaderboard', () => openLeaderboard('menu'));
on('btn-end-leaderboard', () => openLeaderboard('end'));
on('btn-lb-back', () => {
  if (lbReturnTo === 'end' && state === 'end') showOnly('end');
  else { refreshMenuMeta(); showOnly('menu'); }
});
const heroFilterEl = $('lb-hero-filter');
if (heroFilterEl) heroFilterEl.addEventListener('change', () => { if (lbTab === 'hero') renderLeaderboard(); });
document.querySelectorAll('.lb-tab').forEach(t =>
  t.addEventListener('click', () => { AudioSys.init(); lbTab = t.dataset.tab; renderLeaderboard(); }));
$('volume').value = Math.round(meta.volume * 100);
$('volume').addEventListener('input', e => { AudioSys.init(); AudioSys.setVolume(e.target.value / 100); });
window.addEventListener('beforeunload', () => { if (run && !run.finalized && run.t >= 5) finalizeRun(); });

// ---------------- Main loop (delta-time, 60fps) ----------------
// Crash hardening: update, audio and render each get their own error
// boundary. One bad system can never freeze the tab: a render error resets
// the canvas state and drops transient fx; an update error sanitises the
// combat state and play continues. Errors are recorded (throttled) so a
// crash report carries the actual stack instead of a guess.
let lastTs = 0, frameAcc = 0, frameMsEma = 16, slowFrames = 0, renderErrStreak = 0, lastErrRecordAt = 0;
function recordGameError(where, err) {
  window.__VOIDBORN_LAST_ERROR__ = where + ': ' + String(err && err.stack || err);
  const now = performance.now();
  if (now - lastErrRecordAt < 5000) return;
  lastErrRecordAt = now;
  try { localStorage.setItem('voidborn_last_error',
    JSON.stringify({ where, at: new Date().toISOString(), runT: run ? Math.round(run.t) : null,
      state, msg: String(err && err.stack || err).slice(0, 1200) })); } catch (e) {}
}
window.addEventListener('error', e => recordGameError('window', e.error || e.message));
window.addEventListener('unhandledrejection', e => recordGameError('promise', e.reason));
function sanitizeCombat() {
  ebullets = []; telegraphs = [];
  if (enemies) compact(enemies, e => e && isFinite(e.x + e.y + e.hp));
  if (particles && particles.length > 170) particles.length = 170;
  if (player && !isFinite(player.x + player.y)) { player.x = WORLD_W / 2; player.y = WORLD_H / 2; player.vx = player.vy = 0; }
  if (state === 'levelup' && !currentCards.length) { state = player && player.dead ? 'dying' : 'playing'; showOnly(null); }
  if (state === 'dying') { try { showOnly('end'); state = 'end'; } catch (e) {} }
}
function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastTs) lastTs = ts;
  let dt = (ts - lastTs) / 1000;   // real elapsed time (performance.now clock)
  lastTs = ts;
  // Adaptive quality: sustained long frames -> drop shadow blur + particle
  // budget instead of spiralling into an unresponsive tab.
  if (dt > 0 && dt < 1) {
    frameMsEma = frameMsEma * 0.95 + dt * 1000 * 0.05;
    if (frameMsEma > 27) { if (++slowFrames > 90 && !lowFx) { lowFx = true; slowFrames = 0; } }
    else if (frameMsEma < 19) { slowFrames = 0; if (lowFx) lowFx = false; }
  }
  dt = Math.min(dt, 0.25);         // tab-switch guard only; physics substeps below
  globalT += dt;
  try {
    if (state === 'playing') {
      // Fixed-step accumulator, max 3 steps/frame: under heavy load the game
      // slows briefly instead of spiralling into ever more catch-up work.
      frameAcc = Math.min(frameAcc + dt, 3 / 60);
      while (frameAcc >= 1 / 60 && state === 'playing') {
        update(1 / 60);
        frameAcc -= 1 / 60;
      }
    } else if (state === 'dying') {
      updateFx(dt);
      shake = Math.max(0, shake - dt * 26); pulseT = Math.max(0, pulseT - dt);
      hitFlash = Math.max(0, hitFlash - dt * 1.8);
      if (!run || run.endTimer === undefined || !isFinite(run.endTimer)) finishRun();
      else { run.endTimer -= dt; if (run.endTimer <= 0) finishRun(); }
    }
    if (player && player.dead && state === 'playing') { state = 'dying'; if (run && !(run.endTimer > 0)) run.endTimer = 0.4; }
    if (state === 'levelup' && player && player.dead) { pendingLevels = 0; chestCardsLeft = 0; state = 'dying'; if (run) run.endTimer = 0.4; }
    else if (state === 'end' && particles.length) updateFx(dt);
  } catch (err) {
    recordGameError('update', err);
    frameAcc = 0;
    try { sanitizeCombat(); } catch (e) {}
  }
  try { AudioSys.updateMusic(dt, state === 'playing' ? 'playing' : state === 'menu' ? 'menu' : null); }
  catch (err) { recordGameError('audio', err); }
  try { render(); renderErrStreak = 0; }
  catch (err) {
    recordGameError('render', err);
    renderErrStreak++;
    try { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.shadowBlur = 0; } catch (e) {}
    if (renderErrStreak > 20) { // persistent render fault: shed fx, go lowFx
      lowFx = true; renderErrStreak = 0;
      particles = []; rings = []; zaps = []; bubbles = []; lanceFx = []; poisonClouds = [];
    }
  }
}

// ---------------- Boot ----------------
ensureIdentity();
ensureQuests();
{ const bonus = claimLoginStreak();
  if (bonus) setTimeout(() => toast('LOGIN STREAK +' + bonus + ' COINS', '#ffd166'), 700); }
{ const sel = $('lb-hero-filter');
  if (sel) sel.innerHTML = CHARACTERS.map(c => '<option value="' + c.id + '">' + c.name + '</option>').join(''); }
resize();
setTimeout(resize, 60);
AudioSys.setMuted(AudioSys.muted);
refreshMenuMeta();
showOnly('menu');
CG.init();
Poki.init();
// Retry any scores queued offline last session, then refresh the left panel.
GlobalBoard.processQueue().then(() => renderMenuLeaderboard()).catch(() => {});
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) &&
    !/crazygames|itch\.io|poki|gamedistribution/i.test(location.hostname)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
requestAnimationFrame(frame);

window.__VOIDBORN_TEST__ = { startRun, update, get run(){return run;}, get player(){return player;},
  get stats(){return stats;}, get enemies(){return enemies;}, get gems(){return gems;}, get state(){return state;},
  setKeys(k){Object.assign(keys,k);}, chooseCard, get cards(){return currentCards;}, AudioSys,
  EVOLUTIONS, ACHIEVEMENTS, CHARACTERS, MUTATORS, POWERUPS, UPGRADES, FALLBACK_CARDS, drawCostumeItem, drawHeroPreview, GlobalBoard, render, spawnEnemy,
  get bullets(){return bullets;}, updateEnemyAbilities, fireEnemyAbility, drawEnemyGear, get particles(){return particles;}, tryDash, useAbility,
  applyPowerup, dropPowerup, spawnVoidChest, get powerups(){return powerups;}, get chestCardsLeft(){return chestCardsLeft;}, openLevelUp, gainXp, get telegraphs(){return telegraphs;}, setState(v){state=v;},
  identity, ensureIdentity, Poki, CG, setPlatformUsers(p,c){pokiUser=p;cgUser=c;}, finalizeRun, computeScore, heroSprite, enemyPxSprite,   BOSSES, hurtPlayer, SPELLS, grantSpell, castSpell, dropSpell, get ebullets(){return ebullets;}, get spellPickups(){return spellPickups;},
  ENEMY_TYPES, ENEMY_MAPS, ENEMY_WINDOW, TIERS, tierDef, pickType, fmtTopPct, percentileLine, ownPercentiles, renderLeaderboard, HERO_MAP, ICON_MAPS, tileSprite, VIEW_SCALE, pixelIconUrl, COSTUMES, COSTUME_SLOTS, RARITIES, LEGENDARY_FEATS, legendaryProgress, evaluateLegendary, buyCostume, equipCostume, equippedCostume, renderCostumes, openCostumes, get meta(){return meta;}, get pendingLevels(){return pendingLevels;}, finishRun, powerUnlocked, evaluateAchievements, renderAchievements, achProgress, ACH_CATEGORIES, clonePos, downloadScoreCard, challengeLink, copyChallenge, ensureQuests, questDef, claimLoginStreak, addCoins, PIXEL_W, PIXEL_H, SHRINE_KINDS, killEnemy, get lowFx(){return lowFx;}, CHARACTERS, BOSSES, BUILD_STAMP };
