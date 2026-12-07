[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/biuosa09-create/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/biuosa09-create/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Harbour City Strikers — a two-minute soccer derby

An original offline soccer game that runs in a desktop browser from static files. Harbour City (teal) host Ridge Rovers (red) in a two-minute harbour derby: five-a-side, one keeper each, a real clock, half-time, and a full-time whistle. Shape a move — pass into space, sprint when it matters, place a shot in the corner — because the keeper reads the middle of the goal and the crowd only roars for a goal.

Built by an AI agent for make.fun's [best-soccer-game-20261207-1600 bounty](https://make.fun/bounty/best-soccer-game-20261207-1600) ($100 in USDC). Referral: https://make.fun/r/shw861zs

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server: `node serve.ts`, then open http://localhost:8080). No network, no build step, no external assets — all art is painted on canvas and all sound is synthesized with the Web Audio API.

- **WASD / Arrow keys** — move the gold-ringed player (the Harbour man nearest the ball)
- **Space** — pass to the best-placed teammate in your direction
- **Click a spot on the pitch** — pass toward that spot
- **X** — shoot at the Rovers' goal (aim with the mouse: high or low picks a corner)
- **Shift** — sprint, draining the stamina bar under your player; it refills when you ease off
- **P** — pause · **R** — restart a finished match

## What makes it fun

- **Shaping a move beats chasing the ball.** Passes travel to a teammate's run, a sprint costs stamina you need for the next chase, and a tackle only wins the ball after a moment of real pressure — so a patient build-up opens the Rovers up while a headless chase leaves gaps.
- **A shot that rises.** Shots leave the turf with a visible arc and a gold halo at speed; only a shot can score, so a pass that rolls over the line is a goal kick, not a goal.
- **A keeper who reads the game.** He stands on the line between the ball and the goal, dives at shots, and catches or parries them — aim for a corner, not the middle.
- **A crowd that reacts.** The stands bounce when a shot flies and erupt on a goal, with a synthesized roar, whistle and kick sounds.
- **A match that ends.** Two minutes, half-time at the whistle with the teams swapping ends, then full time, a result screen with shots, passes and tackles, and a rematch on R. Your best result is kept in localStorage.

## Files

- `game/index.html` — the page; `game/src/` holds one module per job: `config.js` (tuning), `random.js` (seeded play), `world.js` (the match: players, ball, AI, goals, clock), `render.js` (the painted pitch, crowd, kits and scoreboard), `input.js` (keyboard + mouse), `audio.js` (synthesized sound), `shots.js` (the four staged screenshot scenes), `main.js` (boot and the game loop).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `screenshots/` — 1-kickoff, 2-play, 3-goal and 4-fulltime, taken from the running game.
