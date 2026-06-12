/* ===== Battleship — client ============================================= */
const socket = io();

const SIZE = 10;
const FLEET_PLAN = [3, 3, 2, 2, 2, 1, 1, 1, 1]; // 2x3, 3x2, 4x1
const SHIP_NAME = { 3: 'Cruiser', 2: 'Destroyer', 1: 'Patrol Boat' };

let myIdx = null;
let lastState = null;

/* ----------------------------- DOM helpers ----------------------------- */
const $ = (id) => document.getElementById(id);
const ck = (r, c) => `${r},${c}`;
const inBounds = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

function showScreen(name) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  $(`screen-${name}`).classList.add('active');
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}

// Build the 11x11 labelled grid skeleton once; return a map of cell elements.
function buildGrid(container, { clickable = false } = {}) {
  container.innerHTML = '';
  const cells = {};
  // top-left corner
  container.appendChild(el('div', 'lab'));
  // column labels A..J
  for (let c = 0; c < SIZE; c++) {
    container.appendChild(el('div', 'lab', String.fromCharCode(65 + c)));
  }
  // each row: number label + 10 cells
  for (let r = 0; r < SIZE; r++) {
    container.appendChild(el('div', 'lab', String(r + 1)));
    for (let c = 0; c < SIZE; c++) {
      const cell = el('div', 'cell');
      cell.dataset.r = r;
      cell.dataset.c = c;
      if (clickable) cell.classList.add('targetable');
      container.appendChild(cell);
      cells[ck(r, c)] = cell;
    }
  }
  return cells;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/* =======================================================================
 * LOBBY
 * ===================================================================== */
$('joinBtn').addEventListener('click', joinGame);
$('nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinGame(); });

function joinGame() {
  const name = $('nameInput').value.trim();
  if (!name) { $('nameInput').focus(); return; }
  socket.emit('join', { name });
  $('joinBtn').disabled = true;
  $('nameInput').disabled = true;
}

function renderLobby(state) {
  const wrap = $('rosterStatus');
  wrap.hidden = false;
  wrap.innerHTML = '';
  const rows = [
    { who: state.you ? `${state.you.name} (you)` : 'You', present: !!state.you },
    { who: state.opponent ? state.opponent.name : 'Opponent', present: !!state.opponent },
  ];
  rows.forEach((row) => {
    const r = el('div', 'crew-row');
    r.appendChild(el('div', 'who', row.who));
    const tag = el('div', row.present ? 'tag in' : 'tag wait', row.present ? 'aboard' : 'waiting');
    r.appendChild(tag);
    wrap.appendChild(r);
  });
}

/* =======================================================================
 * PLACEMENT
 * ===================================================================== */
let placeCells = {};        // grid cell elements
let placed = [];            // [{ size, cells:[{r,c}] }]
let toPlace = [];           // remaining sizes to place (desc)
let orient = 'h';           // 'h' | 'v'
let placedReady = false;    // have we sent the fleet?

function initPlacement() {
  placeCells = buildGrid($('placeGrid'));
  placed = [];
  toPlace = [...FLEET_PLAN];
  orient = 'h';
  placedReady = false;
  $('placeWaiting').hidden = true;
  Object.values(placeCells).forEach((cell) => {
    cell.addEventListener('mouseenter', onHoverCell);
    cell.addEventListener('click', onClickCell);
  });
  $('placeGrid').addEventListener('mouseleave', clearPreview);
  renderPlacement();
}

function currentSize() { return toPlace.length ? toPlace[0] : null; }

// cells a ship of `size` at anchor (r,c) would occupy with current orientation
function shipCellsAt(r, c, size, o) {
  const out = [];
  for (let i = 0; i < size; i++) {
    out.push(o === 'h' ? { r, c: c + i } : { r: r + i, c });
  }
  return out;
}

function occupiedMap(extra = null, exceptIndex = -1) {
  const map = new Map();
  placed.forEach((ship, idx) => {
    if (idx === exceptIndex) return;
    ship.cells.forEach((cell) => map.set(ck(cell.r, cell.c), idx));
  });
  if (extra) extra.forEach((cell) => map.set(ck(cell.r, cell.c), 'new'));
  return map;
}

// Is placing `cells` valid given everything already placed?
function placementValid(cells) {
  const others = occupiedMap();
  for (const cell of cells) {
    if (!inBounds(cell.r, cell.c)) return false;
    if (others.has(ck(cell.r, cell.c))) return false;
  }
  const own = new Set(cells.map((c) => ck(c.r, c.c)));
  for (const cell of cells) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const key = ck(cell.r + dr, cell.c + dc);
        if (others.has(key) && !own.has(key)) return false; // touches another ship
      }
    }
  }
  return true;
}

function onHoverCell(e) {
  if (placedReady) return;
  const size = currentSize();
  if (!size) return;
  const r = +e.currentTarget.dataset.r;
  const c = +e.currentTarget.dataset.c;
  const cells = shipCellsAt(r, c, size, orient);
  const ok = placementValid(cells);
  clearPreview();
  cells.forEach((cell) => {
    const node = placeCells[ck(cell.r, cell.c)];
    if (node) node.classList.add(ok ? 'preview-ok' : 'preview-bad');
  });
}

function clearPreview() {
  Object.values(placeCells).forEach((cell) =>
    cell.classList.remove('preview-ok', 'preview-bad'));
}

function onClickCell(e) {
  if (placedReady) return;
  const r = +e.currentTarget.dataset.r;
  const c = +e.currentTarget.dataset.c;

  // clicking an existing ship picks it back up
  const occ = occupiedMap();
  if (occ.has(ck(r, c))) {
    const idx = occ.get(ck(r, c));
    const [ship] = placed.splice(idx, 1);
    toPlace.push(ship.size);
    toPlace.sort((a, b) => b - a);
    clearPreview();
    renderPlacement();
    return;
  }

  const size = currentSize();
  if (!size) return;
  const cells = shipCellsAt(r, c, size, orient);
  if (!placementValid(cells)) { toast('Ships cannot overlap or touch.'); return; }
  placed.push({ size, cells });
  toPlace.shift();
  clearPreview();
  renderPlacement();
}

function renderPlacement() {
  // paint ships
  Object.values(placeCells).forEach((cell) =>
    cell.classList.remove('ship', 'removable'));
  placed.forEach((ship) => {
    ship.cells.forEach((cell) => {
      const node = placeCells[ck(cell.r, cell.c)];
      if (node) node.classList.add('ship', 'removable');
    });
  });

  // fleet roster: show each size with remaining-to-place count
  const list = $('fleetList');
  list.innerHTML = '';
  const distinct = [3, 2, 1];
  const nextSize = currentSize();
  let nextShown = false;
  distinct.forEach((size) => {
    const total = FLEET_PLAN.filter((s) => s === size).length;
    const placedCount = placed.filter((s) => s.size === size).length;
    const item = el('div', 'fleet-item');
    if (placedCount === total) item.classList.add('done');
    if (!nextShown && size === nextSize) { item.classList.add('next'); nextShown = true; }
    const left = el('div');
    const label = el('span', null, `${SHIP_NAME[size]} `);
    const pips = el('span', 'pips');
    for (let i = 0; i < size; i++) pips.appendChild(el('span', 'pip'));
    left.appendChild(label);
    left.appendChild(pips);
    item.appendChild(left);
    item.appendChild(el('div', 'count', `${placedCount}/${total}`));
    list.appendChild(item);
  });

  $('readyBtn').disabled = toPlace.length !== 0;
}

$('rotateBtn').addEventListener('click', () => { orient = orient === 'h' ? 'v' : 'h'; });
document.addEventListener('keydown', (e) => {
  if ((e.key === 'r' || e.key === 'R') && $('screen-placement').classList.contains('active')) {
    orient = orient === 'h' ? 'v' : 'h';
  }
});
$('clearBtn').addEventListener('click', () => {
  if (placedReady) return;
  placed = [];
  toPlace = [...FLEET_PLAN];
  clearPreview();
  renderPlacement();
});
$('randomBtn').addEventListener('click', randomizeFleet);
$('readyBtn').addEventListener('click', () => {
  if (toPlace.length !== 0) return;
  socket.emit('placeFleet', { fleet: placed.map((s) => s.cells) });
  placedReady = true;
  $('placeWaiting').hidden = false;
  ['rotateBtn', 'randomBtn', 'clearBtn', 'readyBtn'].forEach((id) => ($(id).disabled = true));
});

function randomizeFleet() {
  if (placedReady) return;
  for (let attempt = 0; attempt < 400; attempt++) {
    const trial = [];
    const map = new Map();
    let ok = true;
    for (const size of FLEET_PLAN) {
      const cells = tryPlaceRandom(size, map);
      if (!cells) { ok = false; break; }
      cells.forEach((cell) => map.set(ck(cell.r, cell.c), true));
      trial.push({ size, cells });
    }
    if (ok) {
      placed = trial;
      toPlace = [];
      clearPreview();
      renderPlacement();
      return;
    }
  }
  toast('Could not auto-place — try again.');
}

function tryPlaceRandom(size, map) {
  for (let i = 0; i < 200; i++) {
    const o = Math.random() < 0.5 ? 'h' : 'v';
    const r = Math.floor(Math.random() * (o === 'v' ? SIZE - size + 1 : SIZE));
    const c = Math.floor(Math.random() * (o === 'h' ? SIZE - size + 1 : SIZE));
    const cells = shipCellsAt(r, c, size, o);
    let good = true;
    for (const cell of cells) {
      for (let dr = -1; dr <= 1 && good; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (map.has(ck(cell.r + dr, cell.c + dc))) { good = false; break; }
        }
      }
    }
    if (good) return cells;
  }
  return null;
}

/* =======================================================================
 * BATTLE
 * ===================================================================== */
let targetCells = null;
let ownCells = null;

function initBattle() {
  targetCells = buildGrid($('targetGrid'), { clickable: true });
  ownCells = buildGrid($('ownGrid'));
  Object.values(targetCells).forEach((cell) => {
    cell.addEventListener('click', () => fireAt(+cell.dataset.r, +cell.dataset.c));
  });
}

function fireAt(r, c) {
  if (!lastState || !lastState.yourTurn) return;
  if (lastState.targetBoard[r][c] !== 'unknown') return;
  socket.emit('fire', { r, c });
}

function renderBattle(state) {
  // target grid (your shots)
  const tg = $('targetGrid');
  tg.classList.toggle('firing', !!state.yourTurn);
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cell = targetCells[ck(r, c)];
      const v = state.targetBoard[r][c]; // unknown|hit|miss|sunk
      cell.className = 'cell targetable';
      if (v === 'hit') cell.classList.add('hit');
      else if (v === 'miss') cell.classList.add('miss');
      else if (v === 'sunk') cell.classList.add('sunk');
    }
  }
  // own grid (your ships + incoming shots)
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cell = ownCells[ck(r, c)];
      const v = state.yourBoard[r][c]; // empty|ship|ship-hit|miss
      cell.className = 'cell';
      if (v === 'ship') cell.classList.add('ship');
      else if (v === 'ship-hit') cell.classList.add('ship-hit');
      else if (v === 'miss') cell.classList.add('miss');
    }
  }
  // hud
  const banner = $('turnBanner');
  if (state.yourTurn) {
    banner.textContent = 'Your turn — take your shot';
    banner.className = 'turn-banner you';
  } else {
    banner.textContent = `${state.opponent ? state.opponent.name : 'Opponent'} is taking aim…`;
    banner.className = 'turn-banner them';
  }
  $('scoreYou').textContent = state.shipsRemaining.you;
  $('scoreThem').textContent = state.shipsRemaining.opponent;
  if (state.message) $('logLine').textContent = state.message;
}

/* =======================================================================
 * GAME OVER
 * ===================================================================== */
function renderGameover(state) {
  $('gameover').classList.add('show');
  const t = $('goTitle');
  if (state.youWon) { t.textContent = 'Victory'; t.className = 'win'; }
  else { t.textContent = 'Defeated'; t.className = 'lose'; }
  $('goText').textContent = state.message ||
    (state.youWon ? 'You sank the entire enemy fleet.' : 'Your fleet was destroyed.');
}
$('rematchBtn').addEventListener('click', () => {
  $('gameover').classList.remove('show');
  socket.emit('rematch');
});

/* =======================================================================
 * SOCKET EVENTS
 * ===================================================================== */
socket.on('joined', ({ idx }) => { myIdx = idx; });

socket.on('rejected', ({ reason }) => {
  toast(reason);
  $('joinBtn').disabled = false;
  $('nameInput').disabled = false;
});

socket.on('placeError', ({ error }) => {
  toast(error + ' Please re-deploy your fleet.');
  // allow re-placing
  placedReady = false;
  $('placeWaiting').hidden = true;
  ['rotateBtn', 'randomBtn', 'clearBtn', 'readyBtn'].forEach((id) => ($(id).disabled = false));
  $('readyBtn').disabled = toPlace.length !== 0;
});

socket.on('opponentLeft', () => toast('Your opponent disconnected.'));

socket.on('state', (state) => {
  const prevPhase = lastState ? lastState.phase : null;
  lastState = state;

  if (state.phase === 'lobby') {
    showScreen('lobby');
    renderLobby(state);
    return;
  }

  if (state.phase === 'placement') {
    showScreen('placement');
    if (prevPhase !== 'placement') initPlacement(); // fresh board on entry / rematch
    // reflect our ready flag (e.g. after rematch reset)
    if (!state.you.ready && placedReady) {
      placedReady = false;
      initPlacement();
    }
    return;
  }

  if (state.phase === 'battle') {
    showScreen('battle');
    if (prevPhase !== 'battle') initBattle();
    $('gameover').classList.remove('show');
    renderBattle(state);
    return;
  }

  if (state.phase === 'gameover') {
    showScreen('battle');
    renderBattle(state);
    renderGameover(state);
    return;
  }
});
