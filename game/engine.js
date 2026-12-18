// Emberfall Duels — game state and rules.
//
// Pure logic, no DOM: the UI (ui.js) renders `state` and calls these
// functions. Randomness comes from a seeded generator so a duel can be
// reproduced exactly (the screenshot presets use a fixed seed).

'use strict';

const MAX_HP = 30;
const HAND_LIMIT = 7;
const OPENING_HAND = 5;

// Small deterministic RNG (mulberry32): same seed, same shuffle.
function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(ids, rng) {
  const deck = ids.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function makeDuelist(name, rng) {
  return {
    name,
    hp: MAX_HP,
    shield: 0,
    poison: 0,       // damage per tick
    poisonTurns: 0,  // ticks remaining
    energy: 0,
    maxEnergy: 0,
    hand: [],        // card ids
    deck: shuffled(buildDeckIds(), rng),
    discard: [],
    playedThisTurn: 0,
  };
}

function createGame(seed) {
  const rng = makeRng(seed);
  const state = {
    seed,
    rng,
    round: 1,
    turn: 'hero',        // 'hero' | 'foe'
    phase: 'title',      // 'title' | 'playing' | 'won' | 'lost'
    hero: makeDuelist('You', rng),
    foe: makeDuelist('The Ash Warden', rng),
    log: [],             // { side: 'hero'|'foe'|'sys', text }
    lastPlayed: null,    // { side, cardId }
    damageDealt: 0,
    damageTaken: 0,
    cardsPlayed: 0,
  };
  drawCards(state, state.hero, OPENING_HAND);
  drawCards(state, state.foe, OPENING_HAND);
  return state;
}

function logLine(state, side, text) {
  state.log.push({ side, text });
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

// Energy grows as the duel heats up: 3, 3, 4, 4, 5, 5, 6, 6, ...
function energyForRound(round) {
  return Math.min(3 + Math.floor((round - 1) / 2), 6);
}

function drawCards(state, who, count) {
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (who.hand.length >= HAND_LIMIT) break;
    if (who.deck.length === 0) {
      if (who.discard.length === 0) break;
      who.deck = shuffled(who.discard, state.rng);
      who.discard = [];
      logLine(state, 'sys', who.name + ' reshuffles the discard pile into the deck.');
    }
    who.hand.push(who.deck.pop());
    drawn++;
  }
  return drawn;
}

// Damage goes through shield first; returns { shieldHit, hpHit }.
function dealDamage(state, attackerSide, target, amount) {
  const shieldHit = Math.min(target.shield, amount);
  target.shield -= shieldHit;
  const hpHit = amount - shieldHit;
  target.hp = Math.max(0, target.hp - hpHit);
  if (attackerSide === 'hero') state.damageDealt += hpHit;
  if (attackerSide === 'foe') state.damageTaken += hpHit;
  return { shieldHit, hpHit };
}

function checkEnd(state) {
  if (state.phase !== 'playing') return state.phase;
  if (state.foe.hp <= 0) {
    state.phase = 'won';
    logLine(state, 'sys', 'The Ash Warden crumbles into embers. You win the duel!');
  } else if (state.hero.hp <= 0) {
    state.phase = 'lost';
    logLine(state, 'sys', 'Your ember gutters out. The Ash Warden wins this time.');
  }
  return state.phase;
}

// Play hand[index] for `side`. Returns an events list for the UI to animate:
// [{ type: 'damage'|'heal'|'shield'|'poison', target: 'hero'|'foe', amount }]
// or null when the play is not legal.
function playCard(state, side, index) {
  if (state.phase !== 'playing' || state.turn !== side) return null;
  const me = state[side];
  const foeSide = side === 'hero' ? 'foe' : 'hero';
  const them = state[foeSide];
  const cardId = me.hand[index];
  if (!cardId) return null;
  const card = CARDS_BY_ID[cardId];
  if (card.cost > me.energy) return null;

  me.energy -= card.cost;
  me.hand.splice(index, 1);
  me.discard.push(cardId);
  const comboBonus = card.kind === 'combo' ? me.playedThisTurn * 3 : 0;
  me.playedThisTurn += 1;
  if (side === 'hero') state.cardsPlayed += 1;
  state.lastPlayed = { side, cardId };

  const events = [];
  const who = side === 'hero' ? 'You play' : 'Warden plays';
  let detail = '';

  switch (card.kind) {
    case 'attack': {
      const hits = card.hits || 1;
      let total = 0;
      for (let h = 0; h < hits; h++) {
        const r = dealDamage(state, side, them, card.value);
        total += r.hpHit;
        events.push({ type: 'damage', target: foeSide, amount: r.hpHit + r.shieldHit });
      }
      detail = 'for ' + (card.value * hits) + ' damage' + (hits > 1 ? ' (' + hits + ' hits)' : '') +
        (total < card.value * hits ? ', shield soaked the rest' : '') + '.';
      break;
    }
    case 'combo': {
      const amount = card.value + comboBonus;
      const r = dealDamage(state, side, them, amount);
      events.push({ type: 'damage', target: foeSide, amount: r.hpHit + r.shieldHit });
      detail = 'for ' + amount + ' damage' + (comboBonus ? ' (combo +' + comboBonus + ')' : '') + '.';
      break;
    }
    case 'shield': {
      me.shield += card.value;
      events.push({ type: 'shield', target: side, amount: card.value });
      detail = 'and gain' + (side === 'hero' ? '' : 's') + ' ' + card.value + ' shield.';
      break;
    }
    case 'heal': {
      const healed = Math.min(card.value, MAX_HP - me.hp);
      me.hp += healed;
      events.push({ type: 'heal', target: side, amount: healed });
      detail = 'and restore' + (side === 'hero' ? '' : 's') + ' ' + healed + ' HP.';
      break;
    }
    case 'draw': {
      const drawn = drawCards(state, me, card.value);
      detail = 'and draw' + (side === 'hero' ? '' : 's') + ' ' + drawn + ' card' + (drawn === 1 ? '' : 's') + '.';
      break;
    }
    case 'poison': {
      them.poison = Math.max(them.poison, card.value);
      them.poisonTurns = Math.max(them.poisonTurns, card.turns);
      events.push({ type: 'poison', target: foeSide, amount: card.value });
      detail = '— poison ' + card.value + ' for ' + card.turns + ' turns.';
      break;
    }
    case 'drain': {
      const r = dealDamage(state, side, them, card.value);
      const healed = Math.min(card.value, MAX_HP - me.hp);
      me.hp += healed;
      events.push({ type: 'damage', target: foeSide, amount: r.hpHit + r.shieldHit });
      events.push({ type: 'heal', target: side, amount: healed });
      detail = 'for ' + card.value + ' damage, restoring ' + healed + ' HP.';
      break;
    }
    case 'surge': {
      me.energy += card.value;
      const drawn = drawCards(state, me, 1);
      detail = 'for +1 energy and ' + drawn + ' card.';
      break;
    }
    default:
      detail = '.';
  }

  logLine(state, side, who + ' ' + card.name + ' ' + detail);
  checkEnd(state);
  return events;
}

// Begin `side`'s turn: poison ticks (through shield), energy refills,
// then draw — 2 cards, or 1 if the hand is already fat.
function startTurn(state, side) {
  const me = state[side];
  state.turn = side;
  me.playedThisTurn = 0;
  const events = [];

  if (me.poisonTurns > 0 && me.poison > 0) {
    const tick = me.poison;
    const r = dealDamage(state, side === 'hero' ? 'foe' : 'hero', me, tick);
    me.poisonTurns -= 1;
    if (me.poisonTurns === 0) me.poison = 0;
    events.push({ type: 'damage', target: side, amount: r.hpHit + r.shieldHit });
    logLine(state, 'sys', 'Poison bites ' + (side === 'hero' ? 'you' : 'the Warden') +
      ' for ' + tick + ' damage.');
    if (checkEnd(state) !== 'playing') return events;
  }

  me.maxEnergy = energyForRound(state.round);
  me.energy = me.maxEnergy;
  const drawn = drawCards(state, me, me.hand.length >= 5 ? 1 : 2);
  if (drawn > 0) {
    logLine(state, 'sys', (side === 'hero' ? 'Your turn' : "Warden's turn") +
      ' — round ' + state.round + ', ' + me.energy + ' energy, drew ' + drawn + '.');
  }
  return events;
}

function beginDuel(state) {
  state.phase = 'playing';
  state.round = 1;
  state.turn = 'hero';
  state.hero.maxEnergy = energyForRound(1);
  state.hero.energy = state.hero.maxEnergy;
  logLine(state, 'sys', 'The duel begins. Bring the Ash Warden from 30 HP to zero!');
  logLine(state, 'sys', 'Your turn — round 1, ' + state.hero.energy +
    ' energy, opening hand of ' + state.hero.hand.length + '.');
  return [];
}

// The Ash Warden's brain: score every affordable card and play the best.
// Finishing blows first, then poison early, shields when hurt, healing
// when low, and plain damage otherwise. Returns a hand index or -1.
function aiChooseCard(state) {
  const foe = state.foe;
  const hero = state.hero;
  let best = -1;
  let bestScore = -Infinity;
  for (let i = 0; i < foe.hand.length; i++) {
    const card = CARDS_BY_ID[foe.hand[i]];
    if (card.cost > foe.energy) continue;
    let score = card.cost * 0.1; // slight preference for spending energy
    switch (card.kind) {
      case 'attack': {
        const total = card.value * (card.hits || 1);
        score += total;
        if (total >= hero.hp + hero.shield) score += 100; // lethal
        break;
      }
      case 'combo':
        score += card.value + foe.playedThisTurn * 3;
        break;
      case 'drain':
        score += card.value + Math.min(card.value, MAX_HP - foe.hp) * 0.8;
        break;
      case 'poison':
        score += hero.poisonTurns > 0 ? 2 : 11; // don't waste a second thorn
        break;
      case 'shield':
        score += foe.hp <= 14 ? 12 : 6;
        if (foe.shield >= 10) score -= 8;
        break;
      case 'heal':
        score += foe.hp <= 16 ? 13 : -4; // hold the rain until it matters
        break;
      case 'draw':
        score += foe.hand.length <= 3 ? 8 : 4;
        break;
      case 'surge':
        score += 7;
        break;
      default:
        score += 1;
    }
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best;
}
