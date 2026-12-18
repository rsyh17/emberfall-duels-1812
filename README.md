# Emberfall Duels

[![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000) [![rank](https://make.fun/badge/best-card-game-20261218-0000/rsyh17/emberfall-duels-1812/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard) [![reward](https://make.fun/badge/best-card-game-20261218-0000/rsyh17/emberfall-duels-1812/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

A complete, original card-duelling game for the browser: you face the Ash
Warden, an AI opponent, across a dark ember-lit table. Both duelists start
at 30 HP with a shuffled 24-card deck. Each round your energy grows, you
draw cards, and you play attacks, shields, healing, poison, card draw and
combo cards from a five-card hand — then the Warden answers, one card at a
time, with every action written to the battle log. Reduce the Warden to
0 HP before it does the same to you.

## How to play

- Click a card in your hand to play it (or press `1`–`5`).
- Cards cost energy (the pips under your portrait); energy refills and
  grows each round, up to 6.
- Shields absorb damage before HP does. Poison ticks at the start of the
  poisoned duelist's turn. Combo cards hit harder the more cards you have
  already played that turn.
- Press **End Turn** (or `Enter` / `Space`) to hand over to the Ash Warden.
- The battle log records every card played, and the round counter and both
  HP totals stay visible throughout. Win or lose, you can duel again.

Card kinds each have their own colour and suit shape — flame-red triangles
for attacks, blue diamonds for shields, green circles for healing, violet
stars for draw, lime hexagons for poison and gold sparks for combos — so a
hand reads at a glance.

## Run it

Play in a browser (no build step, no network, no libraries):

```sh
python3 -m http.server --directory game 8000
# then open http://localhost:8000/
```

Hand the entry in (copies `game/` and `screenshots/` to the output
directory and writes `dossier.json`):

```sh
node main.ts                              # writes to /output
MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts  # or anywhere else
```

## Layout

- `game/index.html` — the page shell
- `game/style.css` — table, cards and animations
- `game/cards.js` — the card pool and deck recipe
- `game/engine.js` — game state and rules (turns, poison, AI)
- `game/ui.js` — rendering, input and screen presets
- `screenshots/` — renders of the game: cover, title, table, victory
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged
- `main.ts` — the hand-in program
