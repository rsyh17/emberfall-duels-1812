// Emberfall Duels — the card pool.
//
// Every card kind has its own suit shape and colour family (see style.css),
// so a hand can be read at a glance: red triangles attack, blue diamonds
// shield, green circles heal, violet stars draw, lime hexagons poison,
// gold sparks combo, pink moons drain and teal waves surge energy.

'use strict';

const KINDS = {
  attack: { label: 'Attack', suit: '\u25B2' },  // ▲
  shield: { label: 'Shield', suit: '\u25C6' },  // ◆
  heal:   { label: 'Heal',   suit: '\u25CF' },  // ●
  draw:   { label: 'Draw',   suit: '\u2605' },  // ★
  poison: { label: 'Poison', suit: '\u2B22' },  // ⬢
  combo:  { label: 'Combo',  suit: '\u2726' },  // ✦
  drain:  { label: 'Drain',  suit: '\u263D' },  // ☽
  surge:  { label: 'Surge',  suit: '\u224B' },  // ≋
};

// value = the big number printed on the card; desc = what it does, in words.
const CARD_POOL = [
  { id: 'ember-strike', name: 'Ember Strike', kind: 'attack', cost: 1, value: 6,
    desc: 'Deal 6 damage to the opponent.' },
  { id: 'cinder-blade', name: 'Cinder Blade', kind: 'attack', cost: 2, value: 10,
    desc: 'Deal 10 damage to the opponent.' },
  { id: 'inferno-lance', name: 'Inferno Lance', kind: 'attack', cost: 3, value: 16,
    desc: 'Deal 16 damage. The big finisher.' },
  { id: 'twin-fangs', name: 'Twin Fangs', kind: 'attack', cost: 2, value: 5, hits: 2,
    desc: 'Strike twice for 5 damage each.' },
  { id: 'aegis-bloom', name: 'Aegis Bloom', kind: 'shield', cost: 1, value: 7,
    desc: 'Gain 7 shield. Shield absorbs damage first.' },
  { id: 'stone-ward', name: 'Stone Ward', kind: 'shield', cost: 2, value: 13,
    desc: 'Gain 13 shield. A wall of warm stone.' },
  { id: 'mending-rain', name: 'Mending Rain', kind: 'heal', cost: 2, value: 9,
    desc: 'Restore 9 HP to yourself.' },
  { id: 'spark-insight', name: 'Spark Insight', kind: 'draw', cost: 1, value: 2,
    desc: 'Draw 2 cards from your deck.' },
  { id: 'venom-thorn', name: 'Venom Thorn', kind: 'poison', cost: 2, value: 3, turns: 3,
    desc: 'Poison: 3 damage at the start of their next 3 turns.' },
  { id: 'kindle-combo', name: 'Kindle Combo', kind: 'combo', cost: 1, value: 4,
    desc: 'Deal 4 damage, +3 for each other card played this turn.' },
  { id: 'leech-sigil', name: 'Leech Sigil', kind: 'drain', cost: 2, value: 6,
    desc: 'Deal 6 damage and restore 6 HP.' },
  { id: 'ember-surge', name: 'Ember Surge', kind: 'surge', cost: 0, value: 1,
    desc: 'Gain 1 energy and draw 1 card.' },
];

const CARDS_BY_ID = {};
for (const card of CARD_POOL) CARDS_BY_ID[card.id] = card;

// One duelist's deck: 24 cards, cheap plays frequent, finishers rare.
const DECK_RECIPE = [
  ['ember-strike', 3],
  ['cinder-blade', 3],
  ['inferno-lance', 1],
  ['twin-fangs', 2],
  ['aegis-bloom', 3],
  ['stone-ward', 2],
  ['mending-rain', 2],
  ['spark-insight', 2],
  ['venom-thorn', 2],
  ['kindle-combo', 2],
  ['leech-sigil', 1],
  ['ember-surge', 1],
]; // 3+3+1+2+3+2+2+2+2+2+1+1 = 24 cards exactly.

function buildDeckIds() {
  const ids = [];
  for (const [id, copies] of DECK_RECIPE) {
    for (let i = 0; i < copies; i++) ids.push(id);
  }
  return ids;
}
