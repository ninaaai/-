const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(__dirname));

const PORT = process.env.PORT || 3000;
const rooms = new Map();

const PHASES = {
  WAITING: 'waiting',
  DISCUSSION: 'discussion',
  FINAL_VOTE: 'finalVote',
  RUNOFF_VOTE: 'runoffVote',
  TIE_BREAK: 'tieBreak',
  RESULT: 'result',
  MISSION_GUESS: 'missionGuess',
  MISSION_REVEAL: 'missionReveal',
};

const SPY_COUNT = 2;

const KEYWORD_SETS = [
  { citizen: '커피', spy: '차', category: '마시는 것' },
  { citizen: '라면', spy: '국수', category: '면 음식' },
  { citizen: '김치찌개', spy: '된장찌개', category: '국물 음식' },
  { citizen: '치킨', spy: '피자', category: '배달 음식' },
  { citizen: '떡볶이', spy: '순대', category: '분식' },
  { citizen: '귤', spy: '사과', category: '과일' },
  { citizen: '바다', spy: '산', category: '자연' },
  { citizen: '버스', spy: '지하철', category: '대중교통' },
  { citizen: '영화', spy: '드라마', category: '볼거리' },
  { citizen: '노래방', spy: '영화관', category: '놀거리' },
  { citizen: '냉장고', spy: '세탁기', category: '집안 물건' },
  { citizen: '휴대폰', spy: '텔레비전', category: '전자기기' },
  { citizen: '우산', spy: '장화', category: '비 오는 날 물건' },
  { citizen: '운동화', spy: '슬리퍼', category: '신는 것' },
  { citizen: '강아지', spy: '고양이', category: '반려동물' },
  { citizen: '아침', spy: '저녁', category: '하루 중 시간' },
  { citizen: '여름', spy: '겨울', category: '계절' },
  { citizen: '생일', spy: '명절', category: '특별한 날' },
  { citizen: '시장', spy: '마트', category: '장 보는 곳' },
  { citizen: '종이책', spy: '신문', category: '읽는 것' },
  { citizen: '목욕탕', spy: '찜질방', category: '쉬는 공간' },
  { citizen: '김밥', spy: '샌드위치', category: '간단한 음식' },
  { citizen: '택시', spy: '자가용', category: '이동 수단' },
  { citizen: '편지', spy: '문자', category: '연락 수단' },
  { citizen: '사진', spy: '그림', category: '보는 기록' },
];

const QUESTION_BANK = [
  '이걸 싫어하는 사람은 어떤 이유로 싫어할까요?',
  '이게 사라진 하루를 상상하면, 제일 불편한 점은 무엇일까요?',
  '이걸 처음 접한 외계인에게 설명한다면 어떻게 말할까요?',
  '이걸 너무 좋아하는 사람은 어떤 모습일까요?',
  '이것 때문에 작은 다툼이 생긴다면 이유는 무엇일까요?',
  '이걸 선물로 받는다면 어떤 반응이 나올까요?',
  '이게 사람이라면 어떤 성격일까요?',
  '이걸 아껴야 한다면 어떻게 사용해야 할까요?',
  '이걸 가족 모임에서 꺼내면 어떤 반응이 나올까요?',
  '이것과 관련된 흔한 실수는 무엇일까요?',
  '이걸 하루 종일 가지고 있어야 한다면 어떤 일이 생길까요?',
  '이걸 자랑한다면 어떤 점을 자랑할 수 있을까요?',
  '이걸 몰래 숨긴다면 왜 숨겼을까요?',
  '이것 때문에 기분이 좋아지는 순간은 언제일까요?',
  '이것 때문에 곤란해지는 순간은 언제일까요?',
  '이걸 처음 배우는 아이에게 조심하라고 말한다면 뭐라고 할까요?',
  '이걸 너무 많이 사용하면 어떤 문제가 생길까요?',
  '이걸 가장 잘 아는 사람은 어떤 사람일까요?',
  '이걸 오래 못 보면 어떤 기분일까요?',
  '이것이 갑자기 비싸진다면 사람들은 어떻게 할까요?',
  '이걸 두고 칭찬한다면 어떤 표현이 어울릴까요?',
  '이걸 잘 모르는 척하려면 어떤 말실수를 할까요?',
  '이것과 관련된 추억을 하나 만든다면 어떤 장면일까요?',
  '이걸 두고 어른과 아이가 다르게 생각한다면 어떤 차이가 있을까요?',
];

const MISSION_BANK = [
  '대화 중 “우왕~”을 3번 이상 말하기',
  '대화 중 “아니 근데”를 4번 이상 말하기',
  '자기 의견을 말할 때마다 “솔직히 말하면”으로 시작하기',
  '대화 중 “그건 인정”을 3번 이상 말하기',
  '대화 중 “약간...”을 5번 이상 말하기',
  '누가 의심받을 때마다 “헉...”이라고 반응하기',
  '누군가 말하면 “그건 좀 소름인데요?”를 2번 이상 말하기',
  '중요한 말이 나올 때마다 “잠깐만요”라고 끼어들기',
  '한 사람을 정해서 3번 이상 “선생님”이라고 부르기',
  '한 사람을 정해서 3번 이상 칭찬하기',
  '한 사람의 의견에 3번 이상 동의하기',
  '한 사람에게만 질문을 2번 이상 하기',
  '모든 답변에 음식 비유를 2번 이상 넣기',
  '무슨 말을 하든 “그래서 더 수상해요”로 2번 이상 끝내기',
  '누가 말하면 “반대로 생각해보면”을 2번 이상 말하기',
  '자기 경험담을 2번 이상 억지로 연결하기',
  '대화 중 “제 기준에서는”을 3번 이상 말하기',
  '의심받을 때마다 “제가요?”라고 2번 이상 되묻기',
  '누군가의 말을 2번 이상 그대로 따라 말하기',
  '대화 중 “정리하면”을 3번 이상 말하기',
  '누군가를 의심할 때마다 “냄새가 나는데요?”라고 말하기',
  '대화 중 “진짜로요?”를 3번 이상 말하기',
  '대화 중 “제가 보기엔”을 3번 이상 말하기',
  '누군가 말하면 “좋은 지적이에요”를 2번 이상 말하기',
  '대화 중 갑자기 날씨 얘기를 2번 이상 끼워넣기',
  '대화 중 본인 취향을 2번 이상 강하게 주장하기',
  '다른 사람 말에 “맞아요, 근데...”를 3번 이상 붙이기',
  '누군가의 이름을 부르며 3번 이상 직접 질문하기',
  '대화 중 “이건 감으로 봐야 해요”를 2번 이상 말하기',
  '누군가를 의심할 때 손가락질하는 척하며 “범인은 당신?”을 2번 이상 말하기',
  '대화 중 “저는 억울합니다”를 2번 이상 말하기',
  '누군가 말하면 “오~ 전문가인데요?”를 2번 이상 말하기',
  '자기 답변에 “ㅋㅋㅋ”를 3번 이상 붙이기',
  '대화 중 “일단 저는 아닙니다”를 2번 이상 말하기',
  '누군가의 의견을 듣고 “그럴 수도 있죠”를 3번 이상 말하기',
];

function createRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function sample(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle(arr) {
  return [...arr].sort(() => Math.random() - 0.5);
}

function nowTime() {
  return new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

function addLog(room, message, narrator = false) {
  room.log.push({ time: nowTime(), message, narrator });
}

function playerList(room) {
  return [...room.players.values()];
}

function publicPlayer(player) {
  return {
    id: player.id,
    name: player.name,
    isHost: player.isHost,
    revealedRole: player.revealedRole || null,
    missionRevealed: !!player.missionRevealed,
    mission: player.missionRevealed ? player.mission : null,
  };
}

function publicRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    round: room.round,
    totalRounds: room.totalRounds,
    category: room.keywordSet?.category || null,
    currentQuestion: room.questions[room.round - 1] || null,
    players: playerList(room).map(publicPlayer),
    log: room.log.slice(-80),
    chat: room.chat.slice(-80),
    votes: Object.fromEntries(room.votes),
    selectedVote: room.selectedVote || [],
    result: room.result,
    runoff: room.runoff ? {
      lockedIds: room.runoff.lockedIds || [],
      candidates: room.runoff.candidates || [],
      pickCount: room.runoff.pickCount || 1,
      votes: Object.fromEntries(room.runoff.votes || new Map()),
      originalVoteRows: room.runoff.originalVoteRows || [],
      tieBreak: room.runoff.tieBreak || null,
    } : null,
    currentMissionTargetId: room.currentMissionTargetId || null,
    allMissionsRevealed: playerList(room).length > 0 && playerList(room).every(p => p.missionRevealed),
  };
}

function emitRoom(room) {
  io.to(room.code).emit('roomState', publicRoom(room));
}

function getRoomOrError(socket, code) {
  const room = rooms.get(String(code || '').trim().toUpperCase());
  if (!room) socket.emit('errorMessage', '방을 찾을 수 없어. 방 코드를 확인해줘.');
  return room;
}

function sendPrivateInfo(room) {
  for (const p of room.players.values()) {
    io.to(p.id).emit('privateInfo', {
      role: p.role,
      roleLabel: p.role === 'spy' ? '스파이' : '시민',
      keyword: p.keyword,
      mission: p.mission,
      category: room.keywordSet.category,
      spyCount: SPY_COUNT,
    });
  }
}

function startGame(room) {
  const players = playerList(room);
  const spyIds = new Set(shuffle(players).slice(0, SPY_COUNT).map(p => p.id));
  const keywordSet = sample(KEYWORD_SETS);
  const missions = shuffle(MISSION_BANK);
  const questions = shuffle(QUESTION_BANK);
  const totalRounds = players.length <= 4 ? 2 : 3;

  room.keywordSet = keywordSet;
  room.round = 1;
  room.totalRounds = totalRounds;
  room.questions = questions.slice(0, totalRounds);
  room.votes.clear();
  room.selectedVote = [];
  room.result = null;
  room.runoff = null;
  room.currentMissionTargetId = null;
  room.phase = PHASES.DISCUSSION;

  players.forEach((p, i) => {
    p.role = spyIds.has(p.id) ? 'spy' : 'citizen';
    p.keyword = spyIds.has(p.id) ? keywordSet.spy : keywordSet.citizen;
    p.mission = missions[i % missions.length];
    p.revealedRole = null;
    p.missionRevealed = false;
  });

  addLog(room, '🎤 AI 진행자: 게임을 시작합니다. 시민들은 같은 제시어, 스파이 2명은 다른 제시어를 받았습니다.', true);
  addLog(room, `🎤 AI 진행자: 대분류는 “${keywordSet.category}”입니다. 제시어를 직접 말하지 말고 대답하세요.`, true);
  addLog(room, `🎤 AI 진행자: ${room.round}라운드 질문 — ${room.questions[0]}`, true);
  sendPrivateInfo(room);
}

function getVoteRows(room, votesMap = room.votes) {
  const counts = new Map();
  for (const targets of votesMap.values()) {
    for (const targetId of targets) {
      counts.set(targetId, (counts.get(targetId) || 0) + 1);
    }
  }
  const rows = playerList(room).map(p => ({ id: p.id, name: p.name, count: counts.get(p.id) || 0 }));
  rows.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'));
  return rows;
}

function determineSlots(rows, pickCount) {
  const activeRows = rows.filter(r => r.count > 0);
  if (activeRows.length < pickCount) {
    return { status: 'notEnough', selectedIds: [], definiteIds: [], tieCandidates: [] };
  }

  const cutoff = activeRows[pickCount - 1].count;
  const definite = activeRows.filter(r => r.count > cutoff);
  const tiedAtCutoff = activeRows.filter(r => r.count === cutoff);
  const needed = pickCount - definite.length;

  if (tiedAtCutoff.length === needed) {
    return { status: 'clear', selectedIds: [...definite, ...tiedAtCutoff].map(r => r.id) };
  }

  return {
    status: 'tie',
    definiteIds: definite.map(r => r.id),
    tieCandidates: tiedAtCutoff.map(r => ({ id: r.id, name: r.name, count: r.count })),
    pickCount: needed,
  };
}

function startRunoff(room, voteRows, slotInfo) {
  room.phase = PHASES.RUNOFF_VOTE;
  room.runoff = {
    lockedIds: slotInfo.definiteIds || [],
    candidates: slotInfo.tieCandidates || [],
    pickCount: slotInfo.pickCount || 1,
    votes: new Map(),
    originalVoteRows: voteRows,
    tieBreak: null,
  };

  const lockedNames = room.runoff.lockedIds
    .map(id => room.players.get(id)?.name)
    .filter(Boolean);
  const candidateNames = room.runoff.candidates.map(c => c.name).join(', ');
  const lockedText = lockedNames.length
    ? `${lockedNames.join(', ')}님은 최종 후보로 고정됩니다. `
    : '';

  addLog(
    room,
    `🎤 AI 진행자: 최종 후보 ${SPY_COUNT}명을 확정하기 어렵습니다. ${lockedText}${candidateNames} 중 ${room.runoff.pickCount}명을 다시 선택하세요.`,
    true
  );
}

function finishWithFinalIds(room, finalIds, voteRows, reasonOverride = null) {
  const players = playerList(room);
  const spyIds = new Set(players.filter(p => p.role === 'spy').map(p => p.id));
  const selectedIds = new Set(finalIds);
  const citizenWin = [...spyIds].every(id => selectedIds.has(id)) && selectedIds.size === SPY_COUNT;
  const reason = reasonOverride || (citizenWin
    ? '시민들이 스파이 2명을 모두 찾아냈습니다.'
    : '최종 지목에 시민이 포함되었습니다.');

  for (const p of players) p.revealedRole = p.role;

  room.phase = PHASES.RESULT;
  room.result = {
    citizenWin,
    reason,
    keywordCitizen: room.keywordSet.citizen,
    keywordSpy: room.keywordSet.spy,
    spies: players.filter(p => p.role === 'spy').map(p => ({ id: p.id, name: p.name })),
    voteRows,
    finalIds,
    runoff: room.runoff ? {
      originalVoteRows: room.runoff.originalVoteRows || [],
      lockedIds: room.runoff.lockedIds || [],
      runoffRows: room.runoff.lastRows || [],
    } : null,
  };

  addLog(room, `🎤 AI 진행자: 최종 결과 — ${citizenWin ? '시민 승리!' : '스파이 승리!'} ${reason}`, true);
  addLog(room, `🎤 AI 진행자: 시민 제시어는 “${room.keywordSet.citizen}”, 스파이 제시어는 “${room.keywordSet.spy}”였습니다.`, true);
  room.runoff = null;
}

function finishVote(room) {
  const voteRows = getVoteRows(room, room.votes);
  const slotInfo = determineSlots(voteRows, SPY_COUNT);

  if (slotInfo.status === 'notEnough') {
    finishWithFinalIds(room, [], voteRows, '스파이를 2명까지 좁히지 못했습니다.');
    return;
  }

  if (slotInfo.status === 'tie') {
    startRunoff(room, voteRows, slotInfo);
    return;
  }

  finishWithFinalIds(room, slotInfo.selectedIds, voteRows);
}

function finishRunoff(room) {
  if (!room.runoff) return;
  const rows = getVoteRows(room, room.runoff.votes)
    .filter(r => room.runoff.candidates.some(c => c.id === r.id));
  room.runoff.lastRows = rows;
  const slotInfo = determineSlots(rows, room.runoff.pickCount);

  if (slotInfo.status === 'clear') {
    const finalIds = [...room.runoff.lockedIds, ...slotInfo.selectedIds];
    finishWithFinalIds(room, finalIds, rows);
    return;
  }

  if (slotInfo.status === 'notEnough') {
    room.phase = PHASES.TIE_BREAK;
    room.runoff.tieBreak = {
      definiteIds: [],
      candidates: room.runoff.candidates,
      pickCount: room.runoff.pickCount,
      reason: '결선 투표에서도 후보가 충분히 좁혀지지 않았습니다.',
    };
    addLog(room, `🎤 AI 진행자: 결선에서도 결론이 나지 않았습니다. 방장이 최종 후보 ${room.runoff.pickCount}명을 선택합니다.`, true);
    return;
  }

  room.phase = PHASES.TIE_BREAK;
  room.runoff.tieBreak = {
    definiteIds: slotInfo.definiteIds || [],
    candidates: slotInfo.tieCandidates || [],
    pickCount: slotInfo.pickCount || 1,
    reason: '결선 투표에서도 동률이 나왔습니다.',
  };
  const names = room.runoff.tieBreak.candidates.map(c => c.name).join(', ');
  addLog(room, `🎤 AI 진행자: 결선에서도 동률입니다. 방장이 ${names} 중 ${room.runoff.tieBreak.pickCount}명을 선택합니다.`, true);
}

function hostResolveTie(room, chosenIds) {
  if (!room.runoff?.tieBreak) return;
  const ids = Array.isArray(chosenIds) ? [...new Set(chosenIds.map(String))] : [];
  const validCandidateIds = new Set(room.runoff.tieBreak.candidates.map(c => c.id));
  if (ids.length !== room.runoff.tieBreak.pickCount) {
    throw new Error(`최종 후보 ${room.runoff.tieBreak.pickCount}명을 선택해야 합니다.`);
  }
  if (!ids.every(id => validCandidateIds.has(id))) {
    throw new Error('동률 후보 중에서만 선택할 수 있습니다.');
  }
  const finalIds = [
    ...(room.runoff.lockedIds || []),
    ...(room.runoff.tieBreak.definiteIds || []),
    ...ids,
  ];
  finishWithFinalIds(room, finalIds, room.runoff.lastRows || []);
}

function resetRoom(room) {
  room.phase = PHASES.WAITING;
  room.round = 1;
  room.totalRounds = 0;
  room.keywordSet = null;
  room.questions = [];
  room.votes.clear();
  room.selectedVote = [];
  room.result = null;
  room.runoff = null;
  room.currentMissionTargetId = null;
  room.chat = [];
  for (const p of room.players.values()) {
    p.role = null;
    p.keyword = null;
    p.mission = null;
    p.revealedRole = null;
    p.missionRevealed = false;
  }
  addLog(room, '게임이 초기화되었습니다. 새 게임을 시작할 수 있습니다.');
}

io.on('connection', (socket) => {
  socket.on('createRoom', ({ name }) => {
    const playerName = String(name || '').trim().slice(0, 18);
    if (!playerName) return socket.emit('errorMessage', '닉네임을 입력해줘.');

    const code = createRoomCode();
    const player = { id: socket.id, name: playerName, isHost: true };
    const room = {
      code,
      hostId: socket.id,
      phase: PHASES.WAITING,
      players: new Map([[socket.id, player]]),
      log: [],
      chat: [],
      round: 1,
      totalRounds: 0,
      keywordSet: null,
      questions: [],
      votes: new Map(),
      selectedVote: [],
      result: null,
      runoff: null,
      currentMissionTargetId: null,
    };
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;

    addLog(room, `${playerName}님이 방을 만들었습니다.`);
    socket.emit('joinedRoom', { code });
    emitRoom(room);
  });

  socket.on('joinRoom', ({ name, code }) => {
    const room = getRoomOrError(socket, code);
    if (!room) return;
    const playerName = String(name || '').trim().slice(0, 18);
    if (!playerName) return socket.emit('errorMessage', '닉네임을 입력해줘.');
    if (room.phase !== PHASES.WAITING) return socket.emit('errorMessage', '이미 시작한 게임에는 들어갈 수 없어.');
    if (room.players.size >= 10) return socket.emit('errorMessage', '최대 10명까지만 입장할 수 있어.');

    room.players.set(socket.id, { id: socket.id, name: playerName, isHost: false });
    socket.join(room.code);
    socket.data.roomCode = room.code;
    addLog(room, `${playerName}님이 입장했습니다.`);
    socket.emit('joinedRoom', { code: room.code });
    emitRoom(room);
  });

  socket.on('startGame', ({ code }) => {
    const room = getRoomOrError(socket, code);
    if (!room) return;
    if (room.hostId !== socket.id) return socket.emit('errorMessage', '방장만 시작할 수 있어.');
    if (room.phase !== PHASES.WAITING) return socket.emit('errorMessage', '대기실에서만 시작할 수 있어.');
    if (room.players.size < 4) return socket.emit('errorMessage', '스파이 2명 모드라 최소 4명이 필요해.');

    startGame(room);
    emitRoom(room);
  });

  socket.on('nextRound', ({ code }) => {
    const room = getRoomOrError(socket, code);
    if (!room) return;
    if (room.hostId !== socket.id) return socket.emit('errorMessage', '방장만 라운드를 넘길 수 있어.');
    if (room.phase !== PHASES.DISCUSSION) return;
    if (room.round >= room.totalRounds) return socket.emit('errorMessage', '마지막 라운드야. 최종 투표를 시작해줘.');

    room.round += 1;
    addLog(room, `🎤 AI 진행자: ${room.round}라운드 질문 — ${room.questions[room.round - 1]}`, true);
    emitRoom(room);
  });

  socket.on('startFinalVote', ({ code }) => {
    const room = getRoomOrError(socket, code);
    if (!room) return;
    if (room.hostId !== socket.id) return socket.emit('errorMessage', '방장만 최종 투표를 시작할 수 있어.');
    if (room.phase !== PHASES.DISCUSSION) return socket.emit('errorMessage', '토론 중에만 최종 투표를 시작할 수 있어.');

    room.phase = PHASES.FINAL_VOTE;
    room.votes.clear();
    addLog(room, '🎤 AI 진행자: 최종 투표입니다. 스파이라고 생각하는 사람 2명을 선택하세요.', true);
    emitRoom(room);
  });

  socket.on('submitVote', ({ code, targetIds }) => {
    const room = getRoomOrError(socket, code);
    if (!room) return;
    if (room.phase !== PHASES.FINAL_VOTE) return;
    const ids = Array.isArray(targetIds) ? [...new Set(targetIds.map(String))] : [];
    if (ids.length !== SPY_COUNT) return socket.emit('errorMessage', '스파이로 의심되는 사람 2명을 선택해야 해.');
    if (ids.includes(socket.id)) return socket.emit('errorMessage', '자기 자신은 투표할 수 없어.');
    if (!ids.every(id => room.players.has(id))) return socket.emit('errorMessage', '존재하지 않는 플레이어가 포함되어 있어.');

    room.votes.set(socket.id, ids);
    const voter = room.players.get(socket.id);
    addLog(room, `${voter.name}님이 최종 투표를 제출했습니다.`);
    if (room.votes.size === room.players.size) finishVote(room);
    emitRoom(room);
  });

  socket.on('forceFinishVote', ({ code }) => {
    const room = getRoomOrError(socket, code);
    if (!room) return;
    if (room.hostId !== socket.id) return socket.emit('errorMessage', '방장만 투표를 마감할 수 있어.');
    if (room.phase !== PHASES.FINAL_VOTE) return;
    if (room.votes.size === 0) return socket.emit('errorMessage', '아직 제출된 투표가 없어.');
    finishVote(room);
    emitRoom(room);
  });

  socket.on('submitRunoffVote', ({ code, targetIds }) => {
    const room = getRoomOrError(socket, code);
    if (!room) return;
    if (room.phase !== PHASES.RUNOFF_VOTE || !room.runoff) return;
    const ids = Array.isArray(targetIds) ? [...new Set(targetIds.map(String))] : [];
    const candidateIds = new Set(room.runoff.candidates.map(c => c.id));
    if (ids.length !== room.runoff.pickCount) return socket.emit('errorMessage', `${room.runoff.pickCount}명을 선택해야 해.`);
    if (ids.includes(socket.id)) return socket.emit('errorMessage', '자기 자신은 투표할 수 없어.');
    if (!ids.every(id => candidateIds.has(id))) return socket.emit('errorMessage', '결선 후보 중에서만 선택할 수 있어.');

    room.runoff.votes.set(socket.id, ids);
    const voter = room.players.get(socket.id);
    addLog(room, `${voter.name}님이 결선 투표를 제출했습니다.`);
    if (room.runoff.votes.size === room.players.size) finishRunoff(room);
    emitRoom(room);
  });

  socket.on('forceFinishRunoffVote', ({ code }) => {
    const room = getRoomOrError(socket, code);
    if (!room) return;
    if (room.hostId !== socket.id) return socket.emit('errorMessage', '방장만 결선 투표를 마감할 수 있어.');
    if (room.phase !== PHASES.RUNOFF_VOTE || !room.runoff) return;
    if (room.runoff.votes.size === 0) return socket.emit('errorMessage', '아직 제출된 결선 투표가 없어.');
    finishRunoff(room);
    emitRoom(room);
  });

  socket.on('resolveTieBreak', ({ code, targetIds }) => {
    const room = getRoomOrError(socket, code);
    if (!room) return;
    if (room.hostId !== socket.id) return socket.emit('errorMessage', '방장만 최종 후보를 선택할 수 있어.');
    if (room.phase !== PHASES.TIE_BREAK || !room.runoff?.tieBreak) return;
    try {
      hostResolveTie(room, targetIds);
    } catch (error) {
      return socket.emit('errorMessage', error.message || '최종 후보 선택에 실패했어.');
    }
    emitRoom(room);
  });

  socket.on('startMissionReveal', ({ code }) => {
    const room = getRoomOrError(socket, code);
    if (!room) return;
    if (room.hostId !== socket.id) return socket.emit('errorMessage', '방장만 행동미션 공개를 시작할 수 있어.');
    if (room.phase !== PHASES.RESULT && room.phase !== PHASES.MISSION_GUESS && room.phase !== PHASES.MISSION_REVEAL) {
      return socket.emit('errorMessage', '게임 결과가 나온 뒤에 행동미션을 공개할 수 있어.');
    }
    room.phase = PHASES.MISSION_GUESS;
    room.currentMissionTargetId = null;
    addLog(room, '🎤 AI 진행자: 행동미션 공개 시간입니다. 한 명씩 추리한 뒤 정답을 공개하세요!', true);
    emitRoom(room);
  });

  socket.on('chooseMissionTarget', ({ code, targetId }) => {
    const room = getRoomOrError(socket, code);
    if (!room) return;
    if (room.hostId !== socket.id) return socket.emit('errorMessage', '방장만 공개 대상을 고를 수 있어.');
    if (![PHASES.RESULT, PHASES.MISSION_GUESS, PHASES.MISSION_REVEAL].includes(room.phase)) return;
    const target = room.players.get(String(targetId));
    if (!target) return socket.emit('errorMessage', '플레이어를 찾을 수 없어.');
    if (target.missionRevealed) return socket.emit('errorMessage', '이미 공개된 플레이어야.');

    room.phase = PHASES.MISSION_GUESS;
    room.currentMissionTargetId = target.id;
    addLog(room, `🎤 AI 진행자: ${target.name}님의 행동미션을 추리해보세요. 아직 정답은 공개하지 않습니다!`, true);
    emitRoom(room);
  });

  socket.on('revealMission', ({ code }) => {
    const room = getRoomOrError(socket, code);
    if (!room) return;
    if (room.hostId !== socket.id) return socket.emit('errorMessage', '방장만 정답을 공개할 수 있어.');
    const target = room.players.get(room.currentMissionTargetId);
    if (!target) return socket.emit('errorMessage', '먼저 공개할 플레이어를 선택해줘.');

    target.missionRevealed = true;
    room.phase = PHASES.MISSION_REVEAL;
    addLog(room, `🎤 AI 진행자: ${target.name}님의 행동미션은 “${target.mission}”였습니다!`, true);
    room.currentMissionTargetId = null;
    emitRoom(room);
  });

  socket.on('resetGame', ({ code }) => {
    const room = getRoomOrError(socket, code);
    if (!room) return;
    if (room.hostId !== socket.id) return socket.emit('errorMessage', '방장만 초기화할 수 있어.');
    resetRoom(room);
    for (const p of room.players.values()) io.to(p.id).emit('privateInfo', null);
    emitRoom(room);
  });

  socket.on('sendChat', ({ code, message }) => {
    const room = getRoomOrError(socket, code);
    if (!room) return;
    const text = String(message || '').trim().slice(0, 300);
    if (!text) return;
    const player = room.players.get(socket.id);
    if (!player) return;
    room.chat.push({ time: nowTime(), name: player.name, message: text });
    emitRoom(room);
  });

  socket.on('disconnect', () => {
    const code = socket.data.roomCode;
    if (!code) return;
    const room = rooms.get(code);
    if (!room) return;
    const player = room.players.get(socket.id);
    if (!player) return;

    room.players.delete(socket.id);
    room.votes.delete(socket.id);
    addLog(room, `${player.name}님이 나갔습니다.`);

    if (room.players.size === 0) {
      rooms.delete(code);
      return;
    }

    if (room.hostId === socket.id) {
      const nextHost = playerList(room)[0];
      room.hostId = nextHost.id;
      nextHost.isHost = true;
      addLog(room, `${nextHost.name}님이 새 방장이 되었습니다.`);
    }
    emitRoom(room);
  });
});

server.listen(PORT, () => {
  console.log(`Workshop spy game running on http://localhost:${PORT}`);
});
