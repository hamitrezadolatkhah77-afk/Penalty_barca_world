const path = require('path');
const fs = require('fs');
const express = require('express');
const { customAlphabet } = require('nanoid');
const app = express();
const http = require('http').createServer(app);
const { Server } = require('socket.io');
const io = new Server(http);

const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || 'changeme'; // set a real secret in production

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

const nanoid = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 6);

// Data
const rooms = new Map(); // roomId -> state
const resultsFile = path.join(__dirname, 'results.json');
if (!fs.existsSync(resultsFile)) fs.writeFileSync(resultsFile, '[]');

function saveResult(result) {
  const data = JSON.parse(fs.readFileSync(resultsFile, 'utf8'));
  data.push(result);
  fs.writeFileSync(resultsFile, JSON.stringify(data, null, 2));
}

// Helpers
function authAdmin(req, res, next) {
  const key = req.query.key || req.headers['x-admin-key'];
  if (key === ADMIN_KEY) return next();
  return res.status(401).send('Unauthorized (admin key required)');
}

// UI routes
app.get('/admin', authAdmin, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/play/:roomId', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/watch/:roomId', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'viewer.html'));
});

// API routes
app.post('/api/room/create', authAdmin, (req, res) => {
  const { player1, player2, maxRounds } = req.body;
  const roomId = nanoid();
  const tokens = { p1: nanoid(), p2: nanoid() };

  const state = {
    roomId,
    tokens,
    createdAt: Date.now(),
    maxRounds: Math.min(Math.max(parseInt(maxRounds || 5), 3), 10),
    phase: 'lobby', // lobby | choose | reveal | ended
    players: [],
    nick: {},
    scores: {},
    round: 1,
    shooterIndex: 0,
    choices: { shooter: null, keeper: null },
    whitelist: {
      [tokens.p1]: { slot: 0, name: (player1 || 'Player 1').toString().slice(0,20) },
      [tokens.p2]: { slot: 1, name: (player2 || 'Player 2').toString().slice(0,20) },
    }
  };
  rooms.set(roomId, state);
  res.json({
    roomId,
    joinLinks: {
      player1: `/play/${roomId}?token=${tokens.p1}`,
      player2: `/play/${roomId}?token=${tokens.p2}`
    },
    watchLink: `/watch/${roomId}`
  });
});

app.get('/api/room/:roomId', (req, res) => {
  const state = rooms.get(req.params.roomId);
  if (!state) return res.status(404).json({ error: 'not_found' });
  res.json(publicState(state));
});

app.post('/api/room/:roomId/start', authAdmin, (req, res) => {
  const state = rooms.get(req.params.roomId);
  if (!state) return res.status(404).json({ error: 'not_found' });
  if (state.players.length < 2) return res.status(400).json({ error: 'need_two_players' });
  state.phase = 'choose';
  io.to(state.roomId).emit('game:start', publicState(state));
  io.to(state.roomId).emit('game:update', publicState(state));
  res.json({ ok: true });
});

app.post('/api/room/:roomId/abort', authAdmin, (req, res) => {
  const state = rooms.get(req.params.roomId);
  if (!state) return res.status(404).json({ error: 'not_found' });
  io.to(state.roomId).emit('game:aborted', { reason: 'admin_aborted' });
  rooms.delete(state.roomId);
  res.json({ ok: true });
});

app.get('/api/results', authAdmin, (req, res) => {
  const data = JSON.parse(fs.readFileSync(resultsFile, 'utf8'));
  res.json(data);
});

http.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

/** Socket.IO game logic **/
io.on('connection', (socket) => {
  socket.on('player:join', ({ roomId, token, nick }) => {
    const state = rooms.get(roomId);
    if (!state) return socket.emit('error:msg', 'اتاق پیدا نشد.');

    // Whitelist check
    const entry = state.whitelist[token];
    if (!entry) return socket.emit('error:msg', 'مجوز ورود ندارید.');

    // Ensure unique slot
    const slotTaken = state.players[entry.slot];
    if (slotTaken && slotTaken !== socket.id) {
      // kick previous if disconnected? For simplicity, block.
      return socket.emit('error:msg', 'این جایگاه قبلاً پر شده است.');
    }

    socket.join(roomId);
    state.players[entry.slot] = socket.id;
    const displayName = (nick || entry.name || ('Player ' + (entry.slot+1))).toString().slice(0,20);
    state.nick[socket.id] = displayName;
    state.scores[socket.id] = state.scores[socket.id] || 0;

    io.to(roomId).emit('lobby:update', publicState(state));
  });

  socket.on('choice:make', ({ roomId, choice }) => {
    const state = rooms.get(roomId);
    if (!state || state.phase !== 'choose') return;
    const normalized = String(choice || '').toLowerCase();
    if (!['left','center','right'].includes(normalized)) return;

    const shooterId = state.players[state.shooterIndex];
    const keeperId = state.players[1 - state.shooterIndex];
    if (![shooterId, keeperId].includes(socket.id)) return;

    if (socket.id === shooterId) state.choices.shooter = normalized;
    if (socket.id === keeperId) state.choices.keeper = normalized;

    io.to(roomId).emit('game:update', publicState(state));

    if (state.choices.shooter && state.choices.keeper) {
      // reveal
      state.phase = 'reveal';
      const goal = state.choices.shooter !== state.choices.keeper;
      if (goal) state.scores[shooterId] += 1;

      io.to(roomId).emit('game:reveal', {
        shooterId, keeperId,
        shooterChoice: state.choices.shooter,
        keeperChoice: state.choices.keeper,
        goal
      });

      // reset & switch
      state.choices = { shooter: null, keeper: null };
      state.shooterIndex = 1 - state.shooterIndex;

      // round progression
      if (state.shooterIndex === 0) state.round += 1;

      // end logic
      if (isEnded(state)) {
        state.phase = 'ended';
        const payload = winnerPayload(state);
        io.to(roomId).emit('game:end', payload);
        saveResult({
          roomId: state.roomId,
          at: new Date().toISOString(),
          players: payload.players.map(id => state.nick[id] || id),
          scores: payload.players.map(id => state.scores[id] || 0),
          winner: payload.winnerId ? (state.nick[payload.winnerId] || payload.winnerId) : null,
          roundsPlayed: payload.roundsPlayed
        });
      } else {
        state.phase = 'choose';
        io.to(roomId).emit('game:update', publicState(state));
      }
    }
  });

  socket.on('disconnect', () => {
    // If a player disconnects, keep room but mark lobby status
    for (const [roomId, state] of rooms.entries()) {
      if (!state.players) continue;
      const idx = state.players.indexOf(socket.id);
      if (idx !== -1) {
        state.players[idx] = null;
        delete state.nick[socket.id];
        io.to(roomId).emit('lobby:update', publicState(state));
      }
    }
  });
});

function isEnded(state) {
  const [a,b] = state.players;
  if (!a || !b) return false;
  // regular 5 rounds (each pair is 1 round)
  if (state.round <= state.maxRounds) return false;
  // after max rounds, if scores differ and shooterIndex===0 (pair completed), game ends
  if (state.shooterIndex === 0) {
    if ((state.scores[a]||0) !== (state.scores[b]||0)) return true;
  }
  return false;
}

function publicState(state) {
  const shooterId = (state.players||[])[state.shooterIndex] || null;
  const keeperId = (state.players||[])[1 - state.shooterIndex] || null;
  return {
    roomId: state.roomId,
    phase: state.phase,
    round: state.round,
    maxRounds: state.maxRounds,
    players: state.players || [],
    nick: state.nick || {},
    scores: state.scores || {},
    shooterId, keeperId,
    hasChoices: {
      shooter: !!state.choices.shooter,
      keeper: !!state.choices.keeper
    }
  };
}

function winnerPayload(state) {
  const [a,b] = state.players;
  let winnerId = null;
  const sa = state.scores[a]||0;
  const sb = state.scores[b]||0;
  if (sa > sb) winnerId = a;
  if (sb > sa) winnerId = b;
  return {
    scores: state.scores,
    winnerId,
    players: state.players,
    nick: state.nick,
    roundsPlayed: Math.min(state.round, state.maxRounds)
  };
}