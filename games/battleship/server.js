/* =========================================================================
 * Battleship — LAN server
 * Express serves the client; Socket.IO runs the realtime two-player game.
 * The server is authoritative: it validates every placement and every shot,
 * and sends each player only their own view of the boards.
 * ========================================================================= */

const path = require('path');
const os = require('os');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const SIZE = 10; // 10 x 10 grid

// Fleet: 2 ships of 3, 3 ships of 2, 4 ships of 1  -> 16 cells total
const FLEET_SIZES = [3, 3, 2, 2, 2, 1, 1, 1, 1];
const REQUIRED = [...FLEET_SIZES].sort((a, b) => a - b).join(',');
const SHIP_NAME = { 3: 'Cruiser', 2: 'Destroyer', 1: 'Patrol Boat' };

const app = express();
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = new Server(server);

/* ----------------------------- game state ------------------------------ */
// Two player slots. Each slot is null or a player object.
let players = [null, null];
let phase = 'lobby'; // 'lobby' | 'placement' | 'battle' | 'gameover'
let turn = 0;        // index of player whose turn it is during battle
let winner = null;   // player index of winner, or null

function makePlayer(socketId, name) {
  return {
    socketId,
    name,
    ready: false,
    connected: true,
    ships: [],            // [{ id, size, cells:[{r,c}], hits:Set("r,c") }]
    shots: new Map(),     // "r,c" -> 'hit' | 'miss'  (shots THIS player fired)
  };
}

function resetGame(keepNames = false) {
  const names = players.map((p) => (p ? p.name : null));
  players = players.map((p, i) => {
    if (!p) return null;
    const np = makePlayer(p.socketId, keepNames ? names[i] : p.name);
    np.connected = p.connected;
    return np;
  });
  phase = players.every((p) => p && p.connected) ? 'placement' : 'lobby';
  turn = 0;
  winner = null;
}

/* --------------------------- helper utilities -------------------------- */
const ck = (r, c) => `${r},${c}`;
const inBounds = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;
const isSunk = (ship) => ship.hits.size === ship.size;
const allSunk = (p) => p.ships.length > 0 && p.ships.every(isSunk);

// Convert {r,c} -> label like "C4" (col letter A-J, row number 1-10)
function label(r, c) {
  return String.fromCharCode(65 + c) + (r + 1);
}

/* ---------------------- placement validation --------------------------- */
// fleet = array of ships, each an array of {r,c}. Returns {ok, error, ships}.
function validateFleet(fleet) {
  if (!Array.isArray(fleet)) return { ok: false, error: 'Malformed fleet.' };

  const sizes = fleet.map((s) => s.length).sort((a, b) => a - b).join(',');
  if (sizes !== REQUIRED) {
    return { ok: false, error: 'Wrong fleet composition.' };
  }

  const occupied = new Map(); // "r,c" -> shipIndex
  for (let i = 0; i < fleet.length; i++) {
    const cells = fleet[i];
    // all cells in bounds and unique across the whole board
    for (const cell of cells) {
      if (!cell || !inBounds(cell.r, cell.c)) {
        return { ok: false, error: 'A ship is off the board.' };
      }
      if (occupied.has(ck(cell.r, cell.c))) {
        return { ok: false, error: 'Ships overlap.' };
      }
      occupied.set(ck(cell.r, cell.c), i);
    }
    // shape: single cell, or a straight contiguous line
    if (!isStraightLine(cells)) {
      return { ok: false, error: 'Ships must be straight lines.' };
    }
  }

  // adjacency: no cell of one ship may touch (incl. diagonally) another ship
  for (const [keyStr, owner] of occupied) {
    const [r, c] = keyStr.split(',').map(Number);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const neighbor = occupied.get(ck(r + dr, c + dc));
        if (neighbor !== undefined && neighbor !== owner) {
          return { ok: false, error: 'Ships cannot touch each other.' };
        }
      }
    }
  }

  const ships = fleet.map((cells, i) => ({
    id: i,
    size: cells.length,
    cells: cells.map((c) => ({ r: c.r, c: c.c })),
    hits: new Set(),
  }));
  return { ok: true, ships };
}

function isStraightLine(cells) {
  if (cells.length <= 1) return true;
  const rows = cells.map((c) => c.r);
  const cols = cells.map((c) => c.c);
  const sameRow = rows.every((r) => r === rows[0]);
  const sameCol = cols.every((c) => c === cols[0]);
  if (!sameRow && !sameCol) return false;
  const line = (sameRow ? cols : rows).slice().sort((a, b) => a - b);
  for (let i = 1; i < line.length; i++) {
    if (line[i] !== line[i - 1] + 1) return false; // must be contiguous
  }
  return true;
}

/* ------------------------ personalized state --------------------------- */
// Build the view ONE player sees. They see their own ships + incoming shots,
// and only hit/miss results on the opponent's grid.
function viewFor(idx) {
  const me = players[idx];
  const opp = players[idx === 0 ? 1 : 0];

  const base = {
    phase,
    you: me ? { name: me.name, ready: me.ready } : null,
    opponent: opp
      ? { name: opp.name, ready: opp.ready, connected: opp.connected }
      : null,
    yourTurn: phase === 'battle' && turn === idx,
    winner: winner === null ? null : players[winner]?.name ?? null,
    youWon: winner === idx,
  };

  if (!me) return base;

  // Your own waters: ships + the shots the OPPONENT fired at you
  const yourBoard = emptyGrid('empty');
  for (const ship of me.ships) {
    for (const cell of ship.cells) yourBoard[cell.r][cell.c] = 'ship';
  }
  if (opp) {
    for (const [keyStr, res] of opp.shots) {
      const [r, c] = keyStr.split(',').map(Number);
      yourBoard[r][c] = res === 'hit' ? 'ship-hit' : 'miss';
    }
  }

  // Target grid: the shots YOU fired at the opponent
  const targetBoard = emptyGrid('unknown');
  for (const [keyStr, res] of me.shots) {
    const [r, c] = keyStr.split(',').map(Number);
    targetBoard[r][c] = res; // 'hit' | 'miss'
  }
  // Reveal full outline of any opponent ship you have sunk
  if (opp) {
    for (const ship of opp.ships) {
      if (isSunk(ship)) {
        for (const cell of ship.cells) targetBoard[cell.r][cell.c] = 'sunk';
      }
    }
  }

  base.yourBoard = yourBoard;
  base.targetBoard = targetBoard;
  base.shipsRemaining = {
    you: me.ships.filter((s) => !isSunk(s)).length,
    opponent: opp ? opp.ships.filter((s) => !isSunk(s)).length : 0,
  };
  return base;
}

function emptyGrid(fill) {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(fill));
}

function broadcastState(extraMessages = {}) {
  players.forEach((p, idx) => {
    if (!p || !p.connected) return;
    const view = viewFor(idx);
    view.message = extraMessages[idx] || null;
    io.to(p.socketId).emit('state', view);
  });
}

/* ----------------------------- socket wiring --------------------------- */
io.on('connection', (socket) => {
  socket.on('join', ({ name }) => {
    name = (name || '').toString().trim().slice(0, 20) || 'Captain';

    // Reclaim a disconnected slot, else take an empty one
    let idx = players.findIndex((p) => p && !p.connected);
    if (idx === -1) idx = players.findIndex((p) => p === null);

    if (idx === -1) {
      socket.emit('rejected', { reason: 'The game already has two players.' });
      return;
    }

    const wasThere = players[idx];
    if (wasThere) {
      wasThere.socketId = socket.id;
      wasThere.connected = true;
      wasThere.name = name;
    } else {
      players[idx] = makePlayer(socket.id, name);
    }
    socket.data.idx = idx;

    if (phase === 'lobby' && players.every((p) => p && p.connected)) {
      phase = 'placement';
    }

    socket.emit('joined', { idx, name });
    broadcastState();
  });

  socket.on('placeFleet', ({ fleet }) => {
    const idx = socket.data.idx;
    if (idx === undefined || phase !== 'placement') return;
    const result = validateFleet(fleet);
    if (!result.ok) {
      socket.emit('placeError', { error: result.error });
      return;
    }
    players[idx].ships = result.ships;
    players[idx].ready = true;

    // Both ready -> start the battle, random first move
    if (players.every((p) => p && p.ready && p.connected)) {
      phase = 'battle';
      turn = Math.random() < 0.5 ? 0 : 1;
      const msgs = {};
      players.forEach((_, i) => {
        msgs[i] = i === turn ? 'Battle stations! You fire first.' : 'Battle stations! Opponent fires first.';
      });
      broadcastState(msgs);
    } else {
      broadcastState({ [idx]: 'Fleet locked in. Waiting for your opponent…' });
    }
  });

  socket.on('fire', ({ r, c }) => {
    const idx = socket.data.idx;
    if (idx === undefined || phase !== 'battle' || turn !== idx) return;
    if (!inBounds(r, c)) return;

    const me = players[idx];
    const oppIdx = idx === 0 ? 1 : 0;
    const opp = players[oppIdx];
    if (me.shots.has(ck(r, c))) return; // already fired here

    // Resolve the shot
    let hitShip = null;
    for (const ship of opp.ships) {
      if (ship.cells.some((cell) => cell.r === r && cell.c === c)) {
        hitShip = ship;
        break;
      }
    }

    const msgs = {};
    if (!hitShip) {
      me.shots.set(ck(r, c), 'miss');
      msgs[idx] = `Splash! You missed at ${label(r, c)}.`;
      msgs[oppIdx] = `Opponent fired at ${label(r, c)} — a miss.`;
      turn = oppIdx; // miss ends your turn
      broadcastState(msgs);
      return;
    }

    // Hit
    me.shots.set(ck(r, c), 'hit');
    hitShip.hits.add(ck(r, c));

    if (allSunk(opp)) {
      phase = 'gameover';
      winner = idx;
      msgs[idx] = `Direct hit at ${label(r, c)} — that was their last ship. Victory!`;
      msgs[oppIdx] = `Your fleet has been destroyed. ${me.name} wins.`;
      broadcastState(msgs);
      return;
    }

    if (isSunk(hitShip)) {
      const nm = SHIP_NAME[hitShip.size];
      msgs[idx] = `Direct hit at ${label(r, c)} — you sank their ${nm}! Fire again.`;
      msgs[oppIdx] = `Your ${nm} was sunk! Opponent fires again.`;
    } else {
      msgs[idx] = `Hit at ${label(r, c)}! Fire again.`;
      msgs[oppIdx] = `Opponent hit one of your ships at ${label(r, c)}.`;
    }
    // A hit means the SAME player keeps firing (turn unchanged).
    broadcastState(msgs);
  });

  socket.on('rematch', () => {
    if (socket.data.idx === undefined) return;
    resetGame(true);
    broadcastState({ 0: 'New game — place your fleet.', 1: 'New game — place your fleet.' });
  });

  socket.on('disconnect', () => {
    const idx = socket.data.idx;
    if (idx === undefined || !players[idx]) return;
    players[idx].connected = false;
    // If a game was in progress, pause it back to lobby-ish state
    if (phase === 'battle' || phase === 'placement') {
      const other = idx === 0 ? 1 : 0;
      if (players[other] && players[other].connected) {
        io.to(players[other].socketId).emit('opponentLeft');
      }
    }
    broadcastState();
  });
});

/* ------------------------------ launch --------------------------------- */
function lanAddresses() {
  const nets = os.networkInterfaces();
  const out = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) out.push(net.address);
    }
  }
  return out;
}

server.listen(PORT, '0.0.0.0', () => {
  const ips = lanAddresses();
  console.log('\n  ⚓  Battleship server is running.\n');
  console.log(`  On this Mac:        http://localhost:${PORT}`);
  if (ips.length) {
    console.log('  On your local WiFi: ' + ips.map((ip) => `http://${ip}:${PORT}`).join('\n                      '));
    console.log('\n  Share one of the WiFi links with the other player.\n');
  } else {
    console.log('\n  (No LAN address detected — make sure WiFi is connected.)\n');
  }
});
