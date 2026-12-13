// 引入 Node.js 內建的 http 模組，用來建立伺服器實例
const http = require('http');
// 引入 express 套件，用來提供靜態網頁與路由
const express = require('express');
// 引入 socket.io 的 Server 類別，用來處理即時雙向連線
const { Server } = require('socket.io');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const TEACHER_KEY = process.env.TEACHER_KEY || 'teacher1234';
const ALLOW_ORIGIN = process.env.ALLOW_ORIGIN || '*';

const allowedOrigins = ALLOW_ORIGIN === '*'
  ? true
  : ALLOW_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean);

app.use((req, res, next) => {
  const requestOrigin = req.headers.origin;
  if (allowedOrigins === true) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

app.use(express.static('public'));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST']
  }
});

// 玩家代表色清單（用於搶地旗幟與角色顏色）
const PLAYER_COLORS = [
  { hex: '#ef4444', int: 0xef4444, name: '烈焰紅' },
  { hex: '#3b82f6', int: 0x3b82f6, name: '海洋藍' },
  { hex: '#22c55e', int: 0x22c55e, name: '翡翠綠' },
  { hex: '#a855f7', int: 0xa855f7, name: '夢幻紫' },
  { hex: '#f97316', int: 0xf97316, name: '活力橘' },
  { hex: '#06b6d4', int: 0x06b6d4, name: '晴空青' },
  { hex: '#ec4899', int: 0xec4899, name: '櫻花粉' },
  { hex: '#eab308', int: 0xeab308, name: '閃耀金' }
];

// 時間倍率：15 秒 = 1 遊戲小時（24 小時 = 360 秒 = 360,000 毫秒）
const REAL_MS_PER_GAME_HOUR = 15000;
const DAY_DURATION_MS = 24 * REAL_MS_PER_GAME_HOUR; // 360,000 ms (6 分鐘為一天)

const rooms = new Map();
const socketRoomMap = new Map();

function clamp(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, num));
}

function sanitizeNickname(rawName) {
  if (typeof rawName !== 'string') return '玩家';
  const trimmed = rawName.trim().slice(0, 12);
  return trimmed.length > 0 ? trimmed : '玩家';
}

function sanitizeChatText(rawText) {
  if (typeof rawText !== 'string') return '';
  return rawText.trim().slice(0, 80);
}

function generateRoomCode() {
  let code = '';
  do {
    code = String(Math.floor(1000 + Math.random() * 9000));
  } while (rooms.has(code));
  return code;
}

function assignPlayerColor(room) {
  const usedHex = new Set([...room.players.values()].map((p) => p.colorHex));
  for (const c of PLAYER_COLORS) {
    if (!usedHex.has(c.hex)) return c;
  }
  return PLAYER_COLORS[room.players.size % PLAYER_COLORS.length];
}

function getOrCreateRoom(roomCode) {
  if (!rooms.has(roomCode)) {
    rooms.set(roomCode, {
      code: roomCode,
      roundStartTime: Date.now(),
      multiplayerActive: false,
      dayStartTime: null,
      dayEnded: false,
      players: new Map(),
      // facilityId -> { facilityId, facilityName, scores: { [socketId]: number }, ownerId: string|null, ownerNickname: string|null, ownerColorHex: string|null, ownerColorInt: number|null }
      facilities: new Map(),
      leaderboard: [],
      finishCounter: 0,
      chatHistory: []
    });
  }
  return rooms.get(roomCode);
}

// 計算各玩家目前擁有的旗幟數並產生搶地排行榜
function buildTerritoryStandings(room) {
  const flagCounts = new Map();
  for (const [id] of room.players.entries()) {
    flagCounts.set(id, 0);
  }
  for (const fac of room.facilities.values()) {
    if (fac.ownerId && flagCounts.has(fac.ownerId)) {
      flagCounts.set(fac.ownerId, flagCounts.get(fac.ownerId) + 1);
    }
  }

  const list = [];
  for (const [id, player] of room.players.entries()) {
    const lbEntry = room.leaderboard.find((e) => e.id === id);
    list.push({
      id,
      nickname: player.nickname,
      colorHex: player.colorHex,
      colorInt: player.colorInt,
      colorName: player.colorName,
      flagCount: flagCounts.get(id) || 0,
      correctCount: lbEntry ? lbEntry.correctCount : 0
    });
  }

  list.sort((a, b) => {
    if (b.flagCount !== a.flagCount) return b.flagCount - a.flagCount;
    return b.correctCount - a.correctCount;
  });

  return list.map((item, idx) => ({ ...item, rank: idx + 1 }));
}

function serializeFacilities(room) {
  const result = {};
  for (const [fid, fac] of room.facilities.entries()) {
    result[fid] = {
      facilityId: fac.facilityId,
      facilityName: fac.facilityName,
      scores: fac.scores,
      ownerId: fac.ownerId,
      ownerNickname: fac.ownerNickname,
      ownerColorHex: fac.ownerColorHex,
      ownerColorInt: fac.ownerColorInt,
      ownerCorrect: fac.ownerId ? (fac.scores[fac.ownerId] || 0) : 0
    };
  }
  return result;
}

function broadcastTerritoryState(room) {
  io.to(room.code).emit('territoryUpdate', {
    multiplayerActive: room.multiplayerActive,
    dayStartTime: room.dayStartTime,
    dayDurationMs: DAY_DURATION_MS,
    dayEnded: room.dayEnded,
    facilities: serializeFacilities(room),
    standings: buildTerritoryStandings(room)
  });
}

function sortLeaderboard(list) {
  return [...list].sort((a, b) => {
    if (a.completed && !b.completed) return -1;
    if (!a.completed && b.completed) return 1;
    if (a.completed && b.completed) {
      if (a.finishOrder !== b.finishOrder) return a.finishOrder - b.finishOrder;
      return a.elapsedMs - b.elapsedMs;
    }
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    return b.firstTryCorrect - a.firstTryCorrect;
  });
}

function buildPublicLeaderboard(room) {
  return sortLeaderboard(room.leaderboard).map((entry, index) => ({
    rank: index + 1,
    id: entry.id,
    nickname: entry.nickname,
    characterId: entry.characterId,
    correctCount: entry.correctCount,
    firstTryCorrect: entry.firstTryCorrect,
    completed: entry.completed,
    finishOrder: entry.finishOrder,
    elapsedMs: entry.elapsedMs,
    finishedAtServerTime: entry.finishedAtServerTime
  }));
}

function syncAndBroadcastRoomRank(room, forceBroadcast = false) {
  const nextBoard = buildPublicLeaderboard(room);
  const prevStr = JSON.stringify(room.leaderboard);
  const nextStr = JSON.stringify(nextBoard);
  if (forceBroadcast || prevStr !== nextStr) {
    room.leaderboard = nextBoard;
    io.to(room.code).emit('rank', room.leaderboard);
  }
}

function appendSystemChat(room, text) {
  const sysMsg = {
    id: `${Date.now()}-${Math.random()}`,
    system: true,
    nickname: '系統',
    text,
    time: new Date().toLocaleTimeString('zh-TW', { hour12: false })
  };
  room.chatHistory.push(sysMsg);
  if (room.chatHistory.length > 30) room.chatHistory.shift();
  io.to(room.code).emit('chat', sysMsg);
}

io.on('connection', (socket) => {
  socket.on('join', (payload = {}) => {
    const data = payload && typeof payload === 'object' ? payload : {};
    const nickname = sanitizeNickname(data.nickname);
    const characterId = Math.round(clamp(data.characterId, 1, 20));

    const rawCode = typeof data.roomCode === 'string' ? data.roomCode.trim() : '';
    const roomCode = /^\d{4}$/.test(rawCode) ? rawCode : generateRoomCode();

    const oldRoomCode = socketRoomMap.get(socket.id);
    if (oldRoomCode && rooms.has(oldRoomCode)) {
      const oldRoom = rooms.get(oldRoomCode);
      oldRoom.players.delete(socket.id);
      socket.leave(oldRoomCode);
    }

    const room = getOrCreateRoom(roomCode);
    socket.join(roomCode);
    socketRoomMap.set(socket.id, roomCode);

    const colorObj = assignPlayerColor(room);
    const playerObj = {
      id: socket.id,
      nickname,
      characterId,
      colorHex: colorObj.hex,
      colorInt: colorObj.int,
      colorName: colorObj.name,
      x: 0,
      z: 0,
      facing: 0
    };
    room.players.set(socket.id, playerObj);

    const existingIdx = room.leaderboard.findIndex((item) => item.id === socket.id);
    if (existingIdx === -1) {
      room.leaderboard.push({
        id: socket.id,
        nickname,
        characterId,
        correctCount: 0,
        firstTryCorrect: 0,
        completed: false,
        finishOrder: null,
        elapsedMs: null,
        finishedAtServerTime: null
      });
    } else {
      room.leaderboard[existingIdx].nickname = nickname;
      room.leaderboard[existingIdx].characterId = characterId;
    }

    socket.emit('joinedRoom', {
      roomCode: room.code,
      playerId: socket.id,
      nickname,
      colorHex: playerObj.colorHex,
      colorInt: playerObj.colorInt,
      colorName: playerObj.colorName,
      multiplayerActive: room.multiplayerActive,
      dayStartTime: room.dayStartTime,
      dayDurationMs: DAY_DURATION_MS,
      dayEnded: room.dayEnded,
      facilities: serializeFacilities(room),
      standings: buildTerritoryStandings(room),
      chatHistory: room.chatHistory
    });

    appendSystemChat(room, `${nickname}（${playerObj.colorName}）加入了房間 #${room.code}（目前線上 ${room.players.size} 人）`);
    syncAndBroadcastRoomRank(room, true);
    broadcastTerritoryState(room);
  });

  // 玩家在進入房間彈窗選擇「是否進入多人模式？是 / 否」
  socket.on('startMultiplayerMode', () => {
    const roomCode = socketRoomMap.get(socket.id);
    if (!roomCode || !rooms.has(roomCode)) return;
    const room = rooms.get(roomCode);
    const player = room.players.get(socket.id);

    if (!room.multiplayerActive || room.dayEnded) {
      room.multiplayerActive = true;
      room.dayStartTime = Date.now();
      room.dayEnded = false;
      room.facilities.clear();
      for (const entry of room.leaderboard) {
        entry.correctCount = 0;
        entry.firstTryCorrect = 0;
        entry.completed = false;
        entry.finishOrder = null;
        entry.elapsedMs = null;
      }
      appendSystemChat(
        room,
        `🏁 ${player ? player.nickname : '玩家'} 開啟了「多人答題搶地模式」！每個設施固定 5 題，答對最多插旗，一天（6分鐘）後結算冠軍！`
      );
    }

    io.to(room.code).emit('multiplayerStarted', {
      dayStartTime: room.dayStartTime,
      dayDurationMs: DAY_DURATION_MS
    });
    broadcastTerritoryState(room);
  });

  // 玩家在某個設施答對一題，檢查是否取得或反超該設施旗幟
  socket.on('facilityAnswer', (payload = {}) => {
    const roomCode = socketRoomMap.get(socket.id);
    if (!roomCode || !rooms.has(roomCode)) return;
    const room = rooms.get(roomCode);
    const player = room.players.get(socket.id);
    if (!player) return;

    // 若尚未開啟多人模式，收到搶地答題時也自動同步開啟
    if (!room.multiplayerActive) {
      room.multiplayerActive = true;
      room.dayStartTime = Date.now();
      room.dayEnded = false;
    }
    if (room.dayEnded) return;

    const data = payload && typeof payload === 'object' ? payload : {};
    const facilityId = String(data.facilityId || '').slice(0, 40);
    const facilityName = String(data.facilityName || '遊樂設施').slice(0, 30);
    if (!facilityId) return;

    const correctCountInFacility = Math.round(clamp(data.correctCount, 0, 5));

    if (!room.facilities.has(facilityId)) {
      room.facilities.set(facilityId, {
        facilityId,
        facilityName,
        scores: {},
        ownerId: null,
        ownerNickname: null,
        ownerColorHex: null,
        ownerColorInt: null
      });
    }

    const fac = room.facilities.get(facilityId);
    fac.scores[socket.id] = correctCountInFacility;

    const prevOwnerId = fac.ownerId;
    const prevOwnerScore = prevOwnerId ? (fac.scores[prevOwnerId] || 0) : 0;

    // 若目前無人插旗且答對 >= 1 題，或答對次數「反超」（嚴格大於）原旗主，則插上該玩家代表色旗幟
    if (correctCountInFacility > 0 && (!prevOwnerId || correctCountInFacility > prevOwnerScore)) {
      fac.ownerId = socket.id;
      fac.ownerNickname = player.nickname;
      fac.ownerColorHex = player.colorHex;
      fac.ownerColorInt = player.colorInt;

      if (prevOwnerId && prevOwnerId !== socket.id) {
        appendSystemChat(
          room,
          `🚩 反超成功！【${player.nickname}】在「${facilityName}」答對 ${correctCountInFacility}/5 題，奪下旗幟並插上${player.colorName}旗！`
        );
      } else if (prevOwnerId !== socket.id) {
        appendSystemChat(
          room,
          `🚩 【${player.nickname}】在「${facilityName}」答對 ${correctCountInFacility}/5 題，率先插上${player.colorName}旗！`
        );
      }
    }

    broadcastTerritoryState(room);
  });

  socket.on('chat', (payload = {}) => {
    const roomCode = socketRoomMap.get(socket.id);
    if (!roomCode || !rooms.has(roomCode)) return;
    const room = rooms.get(roomCode);
    const player = room.players.get(socket.id);
    if (!player) return;

    const data = payload && typeof payload === 'object' ? payload : {};
    const cleanText = sanitizeChatText(data.text);
    if (!cleanText) return;

    const chatMsg = {
      id: `${Date.now()}-${Math.random()}`,
      system: false,
      senderId: socket.id,
      nickname: player.nickname,
      text: cleanText,
      time: new Date().toLocaleTimeString('zh-TW', { hour12: false })
    };

    room.chatHistory.push(chatMsg);
    if (room.chatHistory.length > 30) room.chatHistory.shift();
    io.to(room.code).emit('chat', chatMsg);
  });

  socket.on('move', (payload = {}) => {
    const roomCode = socketRoomMap.get(socket.id);
    if (!roomCode || !rooms.has(roomCode)) return;
    const room = rooms.get(roomCode);
    const player = room.players.get(socket.id);
    if (!player) return;

    const data = payload && typeof payload === 'object' ? payload : {};
    player.x = clamp(data.x, -200, 200);
    player.z = clamp(data.z, -200, 200);
    player.facing = clamp(data.facing, -Math.PI * 2, Math.PI * 2);
  });

  socket.on('progress', (payload = {}) => {
    const roomCode = socketRoomMap.get(socket.id);
    if (!roomCode || !rooms.has(roomCode)) return;
    const room = rooms.get(roomCode);
    const entry = room.leaderboard.find((item) => item.id === socket.id);
    if (!entry) return;

    const data = payload && typeof payload === 'object' ? payload : {};
    const correctCount = Math.round(clamp(data.correctCount, 0, 100));
    const firstTryCorrect = Math.round(clamp(data.firstTryCorrect, 0, correctCount));

    entry.correctCount = correctCount;
    entry.firstTryCorrect = firstTryCorrect;

    if (correctCount >= 6 && !entry.completed) {
      const serverNow = Date.now();
      room.finishCounter += 1;
      entry.completed = true;
      entry.finishOrder = room.finishCounter;
      entry.elapsedMs = Math.max(0, serverNow - room.roundStartTime);
      entry.finishedAtServerTime = serverNow;
    }

    syncAndBroadcastRoomRank(room, false);
    broadcastTerritoryState(room);
  });

  socket.on('reset', (payload = {}) => {
    const roomCode = socketRoomMap.get(socket.id);
    if (!roomCode || !rooms.has(roomCode)) return;
    const room = rooms.get(roomCode);

    const data = payload && typeof payload === 'object' ? payload : {};
    const providedKey = typeof data.teacherKey === 'string'
      ? data.teacherKey
      : (typeof data.key === 'string' ? data.key : '');

    if (providedKey !== TEACHER_KEY) {
      socket.emit('resetResult', { ok: false, message: '老師密碼錯誤，無法重置開局' });
      return;
    }

    room.roundStartTime = Date.now();
    room.finishCounter = 0;
    room.leaderboard = [];
    room.facilities.clear();
    room.dayEnded = false;
    if (room.multiplayerActive) {
      room.dayStartTime = Date.now();
    }

    for (const [id, player] of room.players.entries()) {
      room.leaderboard.push({
        id,
        nickname: player.nickname,
        characterId: player.characterId,
        correctCount: 0,
        firstTryCorrect: 0,
        completed: false,
        finishOrder: null,
        elapsedMs: null,
        finishedAtServerTime: null
      });
    }

    syncAndBroadcastRoomRank(room, true);
    broadcastTerritoryState(room);
    io.to(room.code).emit('roundReset', { roundStartTime: room.roundStartTime });
    socket.emit('resetResult', { ok: true, message: '已成功重置並開啟新一局' });
  });

  socket.on('disconnect', () => {
    const roomCode = socketRoomMap.get(socket.id);
    socketRoomMap.delete(socket.id);
    if (!roomCode || !rooms.has(roomCode)) return;

    const room = rooms.get(roomCode);
    const leftPlayer = room.players.get(socket.id);
    room.players.delete(socket.id);

    if (leftPlayer) {
      appendSystemChat(room, `${leftPlayer.nickname} 離開了房間（目前線上 ${room.players.size} 人）`);
    }

    if (room.players.size === 0) {
      rooms.delete(roomCode);
    } else {
      broadcastTerritoryState(room);
    }
  });
});

// 每 0.1 秒廣播玩家位置、代表色，並檢查多人搶地「一天（24遊戲小時 = 360秒）」是否結束
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.players.size === 0) continue;

    // 檢查多人模式一日計時是否到期
    if (room.multiplayerActive && !room.dayEnded && room.dayStartTime) {
      const elapsed = now - room.dayStartTime;
      if (elapsed >= DAY_DURATION_MS) {
        room.dayEnded = true;
        const standings = buildTerritoryStandings(room);
        const winner = standings[0] || null;
        appendSystemChat(
          room,
          winner
            ? `🏆 一天時間到！恭喜【${winner.nickname}】以 ${winner.flagCount} 面旗幟奪得搶地冠軍，登上頒獎台！`
            : '🏆 一天時間到！搶地遊戲結束！'
        );
        io.to(room.code).emit('dayEnded', {
          standings,
          winner
        });
        broadcastTerritoryState(room);
      }
    }

    const snapshot = [];
    for (const player of room.players.values()) {
      snapshot.push({
        id: player.id,
        nickname: player.nickname,
        characterId: player.characterId,
        colorHex: player.colorHex,
        colorInt: player.colorInt,
        x: player.x,
        z: player.z,
        facing: player.facing
      });
    }
    io.to(room.code).emit('players', snapshot);
  }
}, 100);

server.listen(PORT, () => {
  console.log(`多人遊戲伺服器已啟動：http://localhost:${PORT}`);
});