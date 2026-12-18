// Emberfall Duels — rendering and input.
//
// Renders engine state into the table in index.html, wires mouse and
// keyboard play, and runs the Ash Warden's turn one card at a time so
// every AI action is visible in the log. Query parameters pick a preset
// scene with a fixed seed (used for the entry screenshots):
//   ?screen=title | table | cover | win | loss   &seed=1812

'use strict';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 1812;
const screen = params.get('screen') || 'title';

let state = createGame(seed);
let busy = false; // true while the Warden is acting

/* ---------------- card element ---------------- */

function cardElement(cardId, keyHint) {
  const card = CARDS_BY_ID[cardId];
  const kind = KINDS[card.kind];
  const el = document.createElement('div');
  el.className = 'card kind-' + card.kind;
  el.innerHTML =
    '<div class="card-cost" title="Energy cost">' + card.cost + '</div>' +
    (keyHint ? '<div class="card-key">' + keyHint + '</div>' : '') +
    '<div class="card-suit">' + kind.suit + '</div>' +
    '<div class="card-name">' + card.name + '</div>' +
    '<div class="card-kind">' + kind.label + '</div>' +
    '<div class="card-value">' + card.value + (card.hits ? '&times;' + card.hits : '') + '</div>' +
    '<div class="card-desc">' + card.desc + '</div>';
  return el;
}

/* ---------------- rendering ---------------- */

function statusChips(who) {
  const chips = [];
  if (who.shield > 0) chips.push('<span class="chip chip-shield">&#9670; Shield ' + who.shield + '</span>');
  if (who.poisonTurns > 0) {
    chips.push('<span class="chip chip-poison">&#11042; Poison ' + who.poison +
      ' &times; ' + who.poisonTurns + ' turns</span>');
  }
  if (chips.length === 0) chips.push('<span class="chip chip-none">no shield, no poison</span>');
  return chips.join('');
}

function render() {
  const { hero, foe } = state;

  $('foe-hp-fill').style.width = (foe.hp / MAX_HP * 100) + '%';
  $('hero-hp-fill').style.width = (hero.hp / MAX_HP * 100) + '%';
  $('foe-hp-text').textContent = foe.hp + ' / ' + MAX_HP + ' HP';
  $('hero-hp-text').textContent = hero.hp + ' / ' + MAX_HP + ' HP';
  $('foe-status').innerHTML = statusChips(foe);
  $('hero-status').innerHTML = statusChips(hero);
  $('foe-deck').textContent = foe.deck.length;
  $('foe-discard').textContent = foe.discard.length;
  $('hero-deck').textContent = hero.deck.length;
  $('hero-discard').textContent = hero.discard.length;

  // Opponent hand: face-down backs, one per card held.
  $('foe-hand').innerHTML = foe.hand.map(() => '<div class="card-back">&#9650;</div>').join('');

  $('round-text').textContent = 'Round ' + state.round;
  $('turn-text').textContent =
    state.phase === 'won' ? 'Victory!' :
    state.phase === 'lost' ? 'Defeat' :
    state.turn === 'hero' ? 'Your turn' : "Warden's turn…";
  $('score-text').textContent =
    'Damage dealt ' + state.damageDealt + ' · taken ' + state.damageTaken +
    ' · cards played ' + state.cardsPlayed;

  // Energy pips: filled = available now, hollow = already spent.
  let pips = '';
  for (let i = 0; i < hero.maxEnergy; i++) {
    pips += '<div class="pip' + (i < hero.energy ? '' : ' spent') + '"></div>';
  }
  $('energy-pips').innerHTML = pips || '<div class="pip spent"></div>';
  $('energy-text').textContent = hero.energy + ' / ' + hero.maxEnergy + ' energy';

  // Last played card in the middle of the table.
  const slot = $('played-slot');
  if (state.lastPlayed) {
    slot.innerHTML = '';
    const el = cardElement(state.lastPlayed.cardId, null);
    el.classList.add('played-anim');
    el.style.width = '132px';
    el.style.height = '178px';
    slot.appendChild(el);
  } else {
    slot.innerHTML = '<div class="played-empty">last played<br>card lands here</div>';
  }

  // Battle log, newest at the bottom.
  $('log').innerHTML = state.log.slice(-7)
    .map((line) => '<li class="log-' + line.side + '">' + line.text + '</li>')
    .join('');

  // Player hand as real buttons (click, focus, keys 1-5).
  const hand = $('hand');
  hand.innerHTML = '';
  hero.hand.forEach((cardId, i) => {
    const card = CARDS_BY_ID[cardId];
    const btn = cardElement(cardId, String(i + 1));
    const button = document.createElement('button');
    button.type = 'button';
    button.className = btn.className + ' card-in';
    button.innerHTML = btn.innerHTML;
    button.style.animationDelay = (i * 45) + 'ms';
    const playable = state.phase === 'playing' && state.turn === 'hero' &&
      !busy && card.cost <= hero.energy;
    button.disabled = !playable;
    if (playable) button.classList.add('affordable');
    button.setAttribute('aria-label',
      'Play ' + card.name + ', cost ' + card.cost + ' energy. ' + card.desc);
    button.addEventListener('click', () => onPlayCard(i));
    hand.appendChild(button);
  });

  $('end-turn').disabled = !(state.phase === 'playing' && state.turn === 'hero' && !busy);
}

/* ---------------- feedback animations ---------------- */

function showEvents(events) {
  if (!events) return;
  for (const ev of events) {
    if (ev.amount <= 0) continue;
    const panel = $(ev.target + '-panel');
    panel.classList.remove('hit', 'healed');
    void panel.offsetWidth; // restart the animation
    panel.classList.add(ev.type === 'damage' || ev.type === 'poison' ? 'hit' : 'healed');
    setTimeout(() => panel.classList.remove('hit', 'healed'), 480);

    const num = document.createElement('div');
    num.className = 'float-num ' +
      (ev.type === 'heal' ? 'float-heal' : ev.type === 'shield' ? 'float-shield' : 'float-dmg');
    num.textContent = (ev.type === 'damage' || ev.type === 'poison' ? '−' : '+') + ev.amount;
    const rect = panel.getBoundingClientRect();
    const tableRect = $('table').getBoundingClientRect();
    num.style.left = (rect.left - tableRect.left + rect.width * 0.42) + 'px';
    num.style.top = (rect.top - tableRect.top + 6) + 'px';
    $('table').appendChild(num);
    setTimeout(() => num.remove(), 1100);
  }
}

/* ---------------- turn flow ---------------- */

function onPlayCard(index) {
  if (busy) return;
  const events = playCard(state, 'hero', index);
  if (!events) return;
  render();
  showEvents(events);
  if (state.phase !== 'playing') showEndOverlay();
}

function onEndTurn() {
  if (busy || state.phase !== 'playing' || state.turn !== 'hero') return;
  busy = true;
  logLine(state, 'sys', 'You end your turn.');
  const events = startTurn(state, 'foe');
  render();
  showEvents(events);
  if (state.phase !== 'playing') { busy = false; showEndOverlay(); return; }
  setTimeout(foeStep, 750);
}

// The Warden plays one card, pauses so it can be read, then decides again.
function foeStep() {
  if (state.phase !== 'playing') { busy = false; showEndOverlay(); return; }
  const index = aiChooseCard(state);
  if (index === -1) {
    logLine(state, 'sys', 'The Warden has no play left and ends its turn.');
    state.round += 1;
    const events = startTurn(state, 'hero');
    busy = false;
    render();
    showEvents(events);
    if (state.phase !== 'playing') showEndOverlay();
    return;
  }
  const events = playCard(state, 'foe', index);
  render();
  showEvents(events);
  if (state.phase !== 'playing') { busy = false; showEndOverlay(); return; }
  setTimeout(foeStep, 950);
}

/* ---------------- overlays ---------------- */

function legendHtml() {
  return Object.keys(KINDS).map((kind) =>
    '<span style="color:var(--x)">' + KINDS[kind].suit + ' ' + KINDS[kind].label + '</span>'
  ).join('').replaceAll('var(--x)', '#ffd9a0');
}

function showOverlay(title, text, buttonText) {
  $('overlay-title').textContent = title;
  $('overlay-text').innerHTML = text;
  $('overlay-button').textContent = buttonText;
  $('overlay-legend').innerHTML = legendHtml();
  $('overlay').classList.remove('hidden');
}

function showEndOverlay() {
  const won = state.phase === 'won';
  showOverlay(
    won ? 'Victory!' : 'Defeat',
    (won
      ? 'The Ash Warden crumbles into drifting embers. The table is yours.'
      : 'Your ember gutters out under the Warden&rsquo;s ash. Shuffle up and try again.') +
      '<br><br>Finished in round <b>' + state.round + '</b> &middot; damage dealt <b>' +
      state.damageDealt + '</b> &middot; taken <b>' + state.damageTaken +
      '</b> &middot; cards played <b>' + state.cardsPlayed + '</b>.',
    'Duel Again'
  );
}

function startFreshDuel() {
  state = createGame(Number(params.get('seed')) || Math.floor(Math.random() * 1e9));
  busy = false;
  $('overlay').classList.add('hidden');
  const events = beginDuel(state);
  render();
  showEvents(events);
}

$('overlay-button').addEventListener('click', startFreshDuel);
$('end-turn').addEventListener('click', onEndTurn);

document.addEventListener('keydown', (event) => {
  if (!$('overlay').classList.contains('hidden')) {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); startFreshDuel(); }
    return;
  }
  if (busy || state.phase !== 'playing' || state.turn !== 'hero') return;
  if (event.key >= '1' && event.key <= '7') {
    onPlayCard(Number(event.key) - 1);
  } else if (event.key === 'Enter' || event.key === ' ') {
    // Space on a focused card button already clicks it; only end the
    // turn when focus is not on a card.
    if (event.key === ' ' && document.activeElement &&
        document.activeElement.classList.contains('card')) return;
    event.preventDefault();
    onEndTurn();
  }
});

/* ---------------- preset scenes (screenshots / demos) ---------------- */

// A believable mid-duel: round 4, shields up, poison ticking, a readable
// log, and a varied hand. Deterministic for a given seed.
function presetTable() {
  state = createGame(seed);
  beginDuel(state);
  state.round = 4;
  state.hero.hp = 22;
  state.hero.shield = 7;
  state.hero.maxEnergy = energyForRound(4);
  state.hero.energy = 3;
  state.hero.hand = ['cinder-blade', 'aegis-bloom', 'venom-thorn', 'kindle-combo', 'mending-rain'];
  state.hero.deck = state.hero.deck.slice(0, 11);
  state.hero.discard = ['ember-strike', 'spark-insight', 'ember-surge', 'aegis-bloom',
    'twin-fangs', 'ember-strike', 'kindle-combo', 'stone-ward'];
  state.foe.hp = 18;
  state.foe.shield = 5;
  state.foe.poison = 3;
  state.foe.poisonTurns = 2;
  state.foe.hand = ['ember-strike', 'stone-ward', 'leech-sigil', 'cinder-blade'];
  state.foe.deck = state.foe.deck.slice(0, 12);
  state.foe.discard = ['aegis-bloom', 'ember-strike', 'venom-thorn', 'spark-insight',
    'ember-strike', 'mending-rain', 'twin-fangs', 'kindle-combo'];
  state.damageDealt = 17;
  state.damageTaken = 15;
  state.cardsPlayed = 9;
  state.lastPlayed = { side: 'foe', cardId: 'stone-ward' };
  state.log = [
    { side: 'sys', text: 'Round 3 — the Warden gains 13 shield from Stone Ward.' },
    { side: 'hero', text: 'You play Venom Thorn — poison 3 for 3 turns.' },
    { side: 'sys', text: 'Poison bites the Warden for 3 damage.' },
    { side: 'foe', text: 'Warden plays Twin Fangs for 10 damage, shield soaked the rest.' },
    { side: 'hero', text: 'You play Aegis Bloom and gain 7 shield.' },
    { side: 'sys', text: 'Your turn — round 4, 4 energy, drew 2.' },
    { side: 'hero', text: 'You play Ember Strike for 6 damage.' },
  ];
  if (screen === 'cover') {
    // The cover shot: a fuller hand with the finisher showing.
    state.hero.hand = ['inferno-lance', 'twin-fangs', 'leech-sigil', 'spark-insight', 'ember-surge'];
    state.hero.energy = 4;
    state.foe.hp = 14;
    state.lastPlayed = { side: 'hero', cardId: 'kindle-combo' };
  }
  $('overlay').classList.add('hidden');
  render();
}

function presetEnd(won) {
  presetTable();
  state.phase = won ? 'won' : 'lost';
  state.round = won ? 7 : 6;
  state.foe.hp = won ? 0 : 9;
  state.hero.hp = won ? 11 : 0;
  state.damageDealt = won ? 38 : 24;
  state.damageTaken = won ? 26 : 35;
  state.cardsPlayed = won ? 16 : 13;
  state.lastPlayed = { side: won ? 'hero' : 'foe', cardId: won ? 'inferno-lance' : 'cinder-blade' };
  render();
  showEndOverlay();
}

if (screen === 'table' || screen === 'cover') {
  presetTable();
} else if (screen === 'win') {
  presetEnd(true);
} else if (screen === 'loss') {
  presetEnd(false);
} else {
  // Title screen over a fresh, untouched table.
  state.hero.maxEnergy = energyForRound(1);
  state.hero.energy = state.hero.maxEnergy;
  render();
  showOverlay(
    'Emberfall Duels',
    'Duel the Ash Warden across the ember table. Both of you start at ' +
    '<b>30 HP</b> with a 24-card deck. Spend energy on attacks, shields, ' +
    'healing, poison and combos &mdash; and bring the Warden down before ' +
    'it brings you down.',
    'Begin the Duel'
  );
}
