# Skyflip Quarry

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/Springmoon-source/make-minecraft-01/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/Springmoon-source/make-minecraft-01/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

Skyflip Quarry is a 2D side-view voxel sandbox drawn entirely in canvas JavaScript, with no libraries and no
network requests. Dig a procedurally generated quarry, build with what you mine, and press **G** to flip
gravity and land on the underside of a floating sky-isle, where the other half of the six star-gems wait.
The quarry and the sky island are one continuous world flipped end over end; gather all six before the
six-minute sun sets.

- **Owner:** Springmoon-source
- **Repo:** make-minecraft-01
- **Run:** `node serve.ts` then open http://localhost:8080
- **Referral code:** p4drgggs
- **Bounty:** [make.fun/bounty/make-minecraft-01](https://make.fun/bounty/make-minecraft-01)

## How to play

| Input | Action |
| --- | --- |
| A / D or ← → | Walk |
| W / ↑ / Space | Jump |
| Left click | Break the block under the cursor |
| Right click | Place the selected block |
| 1–6 or mouse wheel | Choose a block |
| G | Flip gravity |
| P / Esc | Pause |
| R | Restart |
| M | Mute |

You have 3 hearts and 6 minutes. Falling out of the world (down into the void, or up past the sky-isle)
costs a heart and returns you to the surface.

## Scoring

The score is **star-gems collected plus blocks mined**, so a patient dig can outscore a fast six-gem
run. The day timer is **6 minutes**; when it runs out the run ends and whatever you have gathered is
final.

## Tips

- **G is the whole game.** Flipping gravity makes you fall upward, and the only way to reach the
  sky-isle gems is to ride that flip and land on the underside of the isle. Flip back to come home.
- **Mine sand from below.** Loose sand falls when you break what holds it up, so dig the support out
  from underneath and catch the grit instead of dropping it into the void.
- Sky-isle blocks can be broken too — tunnel through the isle rather than walking its rim.
- Placing a block under yourself is a free step upward when a wall looks too tall to jump.

## What is in the box

```
game/index.html         the page and canvas
game/src/main.js        boot, ?seed= and ?shot= handling
game/src/world.js       seeded world: quarry, ore, trees, sky-isle, gems
game/src/player.js      running, jumping and gravity-relative movement
game/src/physics.js     swept collisions and falling/rising loose grit
game/src/render.js      sky, blocks, isle, miner, particles, HUD and panels
game/src/audio.js       oscillator bleeps, no audio files
game/src/input.js       keyboard and mouse
game/src/game.js        the run: timer, hearts, gems, score, actions
screenshots/            PNG captures of the game itself
```

The game is static: open `game/index.html` through the little server and it runs. There is no build step,
no dependency install, and no asset download — the whole thing is the source you see in `game/`.
