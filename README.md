# BONK THE VOID

**Play online:** https://luckynyt95.github.io/bonk-the-void/
**Repository:** https://github.com/luckynyt95/bonk-the-void

Endless arena-survivor roguelike for web game portals. Weapons
auto-fire; you position, collect XP gems, evolve your build, and survive
escalating sectors of the void.

Pure HTML/CSS/JS canvas. No external assets — every sprite is a
hand-defined sprite map drawn in code, all sound is synthesized with
WebAudio (original chiptune-metal). Total game size well under 1 MB.

## Art direction — pixel art

- True pixel art: the canvas backing store is **960×540**, upscaled
  nearest-neighbour with smoothing off (logical space 1280×720).
- Hand-defined sprite maps (string grids) for the **15 heroes**,
  **27 enemy types** (skeleton, bat, ghost wolf, ogre, stone golem, slime,
  cultist, necromancer, goblin, demon knight, stinger, weaver, bulwark,
  hexer, raider, mirage, pikeman, reaver, dreadnought, great-demon bosses…),
  gems, power-up icons and props (torches, bones, crystals, ruins, stumps).
- 4-frame walk/flap animation, facing flip, white hit-flash, soft particle
  death bursts, expressions that shift (idle / enraged / stunned).
- **Painted ground per sector** — grass, stone, lava, ice and void
  tiles with cracks, tufts and glow seams — plus parallax stars,
  mountains and moon, and flickering posterised light around the hero
  and torches.
- RPG UI: monospace type, chunky borders, hard shadows, segmented
  HP/XP/Resonance bars.

## Resonance Wave

- Kills charge the **Resonance meter**. Wave: 6s active + 24s recharge
  (30s cycle).
- At full charge: **RESONANCE WAVE** — brief slow-mo, a screen-wide violet
  shockwave, mega bolts, double XP and coins ×2.
- Upgrade families add layers to the soundtrack; boss fights switch to a
  darker double-kick variant.
- **10 named sectors** (new every 2:00, mutators, combos from sector 6,
  endless laps beyond 10): Obsidian Reach → Dawn Halo → Violet Deep →
  Crimson Eclipse → Teal Shallows → Gilded Ruin → Abyssal Choir →
  Ember Crown → Event Horizon → Eternal Void. Sectors 2 (Dawn Halo, soft aurora + ice crystals) and 6 (Gilded Ruin,
golden pillars + dust) are calm showcase sectors with normal monsters
  and counts. Each sector has a signature enemy roster and the crowd grows
  with sector/lap (cap ~135 early to ~205 deep); enemies keep personal space so
  the horde stays readable instead of stacking into one mass. Enemy types
  phase in and out by sector — basics disappear as quality types arrive
  (stinger S2, weaver S3, bulwark S4, hexer S5, raider S6, mirage S7,
  pikeman S8, reaver S9, dreadnought S10) — and lap 2+ survivors return as
  crowned **apex** variants: faster, tougher, predictive, bullet-dodging.

## Spells

13 auto-cast spells: Fireball Barrage, Frost Nova, Lightning Storm,
Arcane Missiles, Poison Cloud, Holy Lance, Meteor Call, Shadow Blades,
Radial Barrage, Spiral Nova, Crossfire, Bullet Halo and BONK NOVA
(ultimate radial knockback, cooldown 10s → 8s by level).
Spell orbs drop in the world (also from elites/bosses); level-up cards
can learn/upgrade spells to level 5, where each evolves (Inferno
Barrage, Godstorm, Extinction Event…). Max 5 spells per run; HUD shows
icons, cooldowns and level pips. Enemy attacks use glowing beams with
charging orbs, rune-circle slams, shockwave rings and meteor shadows —
no red rectangles.

## Play locally

Open `index.html` in any modern browser (works from `file://`), or open
the single-file `BONK-THE-VOID-play.html` playtest build, or serve the folder:
`npx serve .` / `python3 -m http.server`.

## Controls

| Action | Input |
| --- | --- |
| Move | WASD / Arrow keys / touch virtual joystick |
| Dash | Space / Shift / double-tap (i-frames) |
| Hero power | E or the E button (unique per hero) |
| Aim | Automatic (nearest enemy); move the mouse to aim manually |
| Choose upgrade | Click / tap a card, or keys 1 / 2 / 3 |
| Pause | P or Esc (or the ❚❚ button) |
| Mute / volume | M, speaker button, or the menu volume slider |

## Features

- **Ultra-wide camera:** ~4000x2250 world units visible, so the horde
  is seen approaching from far across the arena.
- **13 spells** (incl. BONK NOVA ultimate knockback, 10s→8s cooldown) from pickups + level-up cards, incl. radial bullet
  spells, each level 1-5 with an evolution at level 5.
- **Knockback:** BONK FORCE upgrade card, BONK KNOCKBACK power-up pickup,
  and Helios with a permanent Radiant Aura + very strong knockback;
  Solar Flare fires radial sun spears with a rotating solar cross.
- **Enemy design + attacks:** every enemy type has a distinct pixel
  silhouette and animated signature appendages. Only some enemies attack
  at range, with fun throwables — bottles, shoes, bullets and rackets;
  the rest are melee/charge/support. No ability zones or big circles.
  Quality enemies (stinger, weaver, bulwark, hexer, raider, mirage,
  pikeman, reaver, dreadnought) move smart: predictive intercept,
  flanking, strafing bands and bullet dodges, with telegraphed lunges.
- **Fair damage:** per-hit and rolling-window caps plus i-frames after
  every landed hit; the end screen names what felled you.

- **Endless:** elites every 75s, sudden warned waves, and a **boss arena**
  first at 1:30, then every 2:00 — the ring seals, the horde is cleared, and you duel the boss
  alone. Each boss is a distinct fight: Agent Raka (sweeping beam + cross
  zones), Agent Saka (royal charges), Agent Taka (spiral queen),
  Master Zaka (slam titan), SERAPH OF RUIN (mirror clones), KAIZAROTH
  (portal summons), MOTHER OF THORNS (gravity pull + thorn lines) and
  THE LAST ECLIPSE (darkness arena), VORATH THE UNSEEN (teleport blink + fake-out charges), SABLE SERPENT (zigzag venom), ORBITAL WIDOW (orbit strafe) and PHASELESS SAINT (phase-shift immunity). Telegraphs (beam + charging orb, rune circles, shockwaves, meteor
  shadows) deal real dodgeable damage. Phase 3 enrages every boss.
- **15 heroes** (not ships), each with a distinct sprite, stat
  profile (SPD/ARM/DMG/MAG) and a unique **E-key power**: BONKER, LANCER,
  AEGIS, HELIOS, WRAITH, BUZZKILL, PYRE, GLACIA, TEMPEST, UMBRA, ORACLE,
  ECLIPSE. Most are long-term unlocks: 5,000-100,000 coins or hard
  achievements (survival, boss kills, kill/sector milestones).
- **Strong power-ups** float in the void as world pickups (a new one every
  ~12-18s, labelled, 45s to grab); instant power-up level cards are rare.
  Magnet, Void Bomb, Full Heart and Overclock drop free; a **Void Chest** spawns very rarely in the void and
  grants **10 card picks in a row** when opened; 9 more are permanent coin unlocks (5,000-9,000), plus **10 extremely
  powerful RARES** (Voidfall Crown, Chrono Bloom, Gravity Requiem, Phoenix Ledger,
  Mirror Legion, Solar Anthem, Thunder Cathedral, Gem Tempest, Dawnward Aegis,
  Heart of Static) with tiny drop weight and 20,000-35,000 coin shop unlocks.
- **Sector rosters:** each of the 10 sectors has a theme and signature enemy roster
  (e.g. Dawn Halo = stingers/phalanx/snipers, Gilded Ruin = raiders/tanks/burrowers,
  bright Teal Shallows = hexers/worms/healers); sectors 2/6 are calm showcase
  sectors. Quality enemies move smart: predictive intercept, flanking orbits,
  ranged strafing bands and cooldown-gated bullet dodges; very fast types
  (stinger/raider/reaver) telegraph every lunge.
- **111 achievements** across Survival, Kills, Bosses, Sectors, Mastery, Collection,
  Wealth and Legends, each with progress, coin reward and unlock toast; the menu list
  scrolls and filters by search/category/status. Past lifetime progress counts.
- Dash is a snappy 0.35s fixed-direction burst (2s cooldown, Lancer 1.2s),
  damaging with i-frames; clones orbit where they are drawn and visibly
  auto-fire violet bolts. Level cards are square pixel cards with a royal
  golden frame; every hit visibly knocks enemies back a little.
- **Risk shrines** (Blood / Greed / Haste altars), **elite hunts**
  (marked elite = spell orb + 100 coins), a **combo timer** with coin
  milestones, and **arena events** (Meteor Shower, Gold Rush).
- **Evolution look:** each level-5 spell evolution adds aura, orbiting
  runes, wings and a crown to the hero.
- **Daily Speed Race:** same seed for everyone, kill Agent Raka fastest;
  splits, live race clock and today's best on the home screen, alongside
  the daily + global leaderboards with TOP X% standing.
- **Share hooks:** downloadable score-card image, challenge-a-friend seeded link
  (`?seed=N` — same run), prominent daily seed, near-rank taunt on the end screen.
- **Rewards:** coins from kills, sector bonuses, bosses/elites, chests,
  survival time, daily quests (3/day), achievement coin rewards and a
  daily login streak. End screen breaks down every coin source.
- **Level-up evolutions:** paired upgrades evolve at rank 2
  (Storm Array, Aegis Saw, Tempest Engine, Supernova Core, Event Horizon).
- Shop (permanent upgrades + power-up unlocks), achievements with coin rewards, daily quests, login streak, daily seed run, Overdrive
  (+50% score), revive via rewarded ad where the portal supports it.

## Leaderboard & player identity

- **Global only** — no local board. The menu's left panel always shows
  the worldwide top scores.
- Every finished run **auto-submits at death** (quit to menu / restart
  too — runs under 5s are ignored); there is no submit button, and a
  write happens only when the run beats that name's stored best. Scores
  are **queued in localStorage first**, so an offline run is never lost:
  the queue retries automatically on launch/menu and the end screen
  shows the exact submit status and rank.
- **Platform identity, no name entry:** signed-in Poki players appear
  under their Poki username and signed-in CrazyGames players under their
  CrazyGames username automatically (SDK `getUser()`). Guests everywhere
  get a persistent anonymous device ID and appear as `Guest#XXXX` — there
  is no name-typing anywhere. One leaderboard entry per identity.
- **Profile card:** name, best score, total runs / kills / bosses,
  achievements.
- **Top-% standing:** menu, leaderboard and end screen show your
  **global and daily TOP X%** with rank and total players (Firestore count
  aggregations, no collection scans).
- **Tabs:** Global All-time / Daily / By Hero, with
  rank / player / score / time / kills / level / hero / date columns,
  your row highlighted and pinned if it falls outside the shown top rows.
- Backend: Firebase Firestore (`voidborn-game-4d3ee`, Spark free tier),
  public read + score documents. **No own server is needed** for this
  leaderboard: the browser talks straight to Firestore. A server would
  only be needed to verify platform auth tokens (Poki `getToken()` /
  CrazyGames `getUserToken()`) for cheat-proof identity — Poki's
  persistent `user_id` is only available that way (team API key from the
  account manager), so the no-server build keys Poki entries by username
  and CrazyGames entries by the in-browser `userId`. CrazyGames' own
  leaderboard is invite-only per game; its submit hook activates when a
  portal encryption key is configured (`CG_LEADERBOARD_KEY` in `game.js`).

## Packaging

- `bonk-the-void-crazygames.zip` — portal upload build (game files at zip root).
- `bonk-the-void-itch.zip` — itch.io HTML5 upload build (no portal SDK).
- `bonk-the-void-poki.zip` — Poki build (Poki SDK only).
- `BONK-THE-VOID-play.html` — single-file playtest (CrazyGames SDK stripped).
  Do not submit this file to portals.
- PWA: `manifest.webmanifest` + `sw.js` + icons (offline app shell;
  service worker does not register inside portal iframes).
- Android: `android/` Capacitor wrapper + `android/ANDROID.md`
  (Play Store path; the signing keystore is generated by the account
  holder — none is included).
- Covers: `cover-1920x1080.png`, `cover-800x1200.png`,
  `cover-800x800.png`, `poki-thumbnail-1024.png` (no text).
- Per-platform submission checklists: `SUBMISSION.md`.

The game is not submitted to or approved by any portal yet.


## Leaderboard mechanism + Firestore rules

One entry per identity: the document ID in `scores` is `p_<username>_<hash>`
(Poki), `cg_<userId>` (CrazyGames) or `g_<guestUUID>` (guest), stored in
the `playerId`
field, and the client only PATCHes when a run beats that entry's stored
best (it fetches its own doc first; a locally confirmed best skips the
network entirely). The board query is `orderBy score desc, limit 100`
(cached 60s), and own rank comes from a Firestore count aggregation
(`count where score > best`) — no collection scans at any player count.
Legacy UUID-keyed docs are left
untouched and merge into the same row by name when displayed. The daily
board is a separate collection `daily_YYYY-MM-DD`, also one doc per name. The hero board filters the
best entries client-side. Legacy `n_<NAME>` docs from the old name-entry
build stay on the board untouched. Publish these rules in Firebase Console →
Firestore → Rules (project `voidborn-game-4d3ee`):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function validScore(d) {
      return d.score is number && d.score >= 0 && d.score <= 10000000
        && d.name is string && d.name.size() <= 16
        && d.playerId is string && d.playerId.size() <= 64;
    }
    match /scores/{playerId} {
      allow read: if true;
      allow create, update: if validScore(request.resource.data)
        && request.resource.data.playerId == playerId;
      allow delete: if false;
    }
    match /{daily}/{playerId} {
      allow read: if daily.matches('daily_[0-9-]+');
      allow create, update: if daily.matches('daily_[0-9-]+')
        && validScore(request.resource.data)
        && request.resource.data.playerId == playerId;
      allow delete: if false;
    }
  }
}
```

Note: identity is client-asserted (no token verification without a
server), so rules can enforce doc/field consistency and score bounds, not
true ownership. Display names up to 16 chars fit the rules as published. After
publishing, delete legacy duplicate docs in `scores` once so the board
starts clean.

## v16 — brutal bosses + costume shop
- Bosses hit much harder: more HP/shield/damage, faster movement and
  attack cadence, denser/faster bullet patterns, phase-change bullet
  bursts + add summons, and a FINAL FURY phase below 18% HP. Late laps
  scale brutally.
- Costume Shop: 120 shiny cosmetics across 8 slots (hat, cape,
  armor, gloves, boots, aura, trail, pet), visible on the
  hero in menu preview and in game. Rarities: Common, Uncommon, Rare,
  Epic, Mythical (5,000–476,000 coins) and Legendary. Legendary items
  are NOT buyable with coins — each unlocks only via a near-impossible
  feat (survive 30:00, 100,000 total kills, Level 200,
  no-damage boss, Sector 30, 100 bosses total, 2,000,000 score,
  15:00 Overdrive, Level 200, 50,000 kills in one run), with progress
  shown in the shop. Cosmetics never affect stats or score.


## v21 overhaul (27 Dec 2026)
- 5 new crafted monsters with unique telegraphed abilities: Void Mantis
  (scythe combo), Prism Golem (splitting refraction shards), Chrono Wisp
  (time sap), Gravemaw (vacuum bite), Star Serpent (constellation + charge).
- 4 new bosses (16 total): Velmira Frost Empress, Gorath the Void Maw,
  Tempest King, Chronarch — each with unique bullet patterns and attacks.
- 3 LEGENDARY heroes — AURELION, NYXAR, CHRONARCH — unlock ONLY by reaching
  Level 500 in one run. Never coin-buyable.
- Legendary costume feats made near-impossible (60:00 survive, 1M total
  kills, 150k kills/run, Sector 50, 10M score, Level 500, 10 flawless
  bosses, 30:00 Overdrive). Mythical prices raised sharply.
- Power-ups float in the void with bob/pulse/orbiting sparkles/rotating
  halo; card power-up/spell icons float with pixel animation.
- Platform identity: Poki/CrazyGames username auto on leaderboard, guests
  Guest#XXXX. Packages: poki / crazygames / itch / gamedistribution zips.
  No own server needed (Firebase leaderboard; Poki CSP approval required).
- Build stamp v21 shown in menu; assets versioned ?v=12.

## v22 legendary update (27 Dec 2026)
- **111 achievements**, targets made much harder across every category,
  plus 11 extreme achievements (60:00 survive, 75k kills/run, 2M total
  kills, 750 bosses, Sector 100, Level 400, 10M score, 150 costumes...).
- Costume Shop expanded to **168 items**: every section now has at least
  **5 Rare, 4 Epic, 3 Mythical and 1 Legendary**, all unique designs.
  Legendary costumes are red with a pulsing glow.
- Legendary costume feats made much harder again (90:00 survive, 2.5M
  total kills, 250k kills/run, Sector 75, 25M score, Level 400, 25
  flawless bosses, 45:00 Overdrive). Previously saved legendary costume
  unlocks are revoked once by migration and must be re-earned.
- Legendary heroes are fully visible in the roster (art, power and
  passive shown, never greyed out) and unlock at Level **200**
  (AURELION), **300** (NYXAR) and **400** (CHRONARCH) in one run.
  Never coin-buyable.
- Build stamp v22 shown in menu; assets versioned ?v=13.
