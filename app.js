const socket = io();

let roomCode = null;
let roomState = null;
let myInfo = null;
let voiceOn = true;
let selectedVoteIds = new Set();

const $ = (id) => document.getElementById(id);
const phaseNames = {
  waiting: '대기중',
  discussion: '토론중',
  finalVote: '최종 투표',
  runoffVote: '결선 투표',
  tieBreak: '방장 선택',
  result: '결과 공개',
  missionGuess: '행동미션 추리',
  missionReveal: '행동미션 공개',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function showToast(message) {
  $('toast').textContent = message;
  $('toast').classList.remove('hidden');
  setTimeout(() => $('toast').classList.add('hidden'), 2600);
}

function speak(message) {
  if (!voiceOn || !('speechSynthesis' in window)) return;
  const clean = String(message || '').replace(/^🎤\s*AI 진행자:\s*/, '').replace(/^🎤\s*/, '');
  if (!clean.trim()) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = 'ko-KR';
  utter.rate = 0.96;
  window.speechSynthesis.speak(utter);
}

function isHost() {
  return roomState && roomState.hostId === socket.id;
}

function currentMissionTarget() {
  if (!roomState?.currentMissionTargetId) return null;
  return roomState.players.find(p => p.id === roomState.currentMissionTargetId) || null;
}

function renderPrivateCard() {
  const card = $('myCard');
  if (!myInfo) {
    card.className = 'secret-card empty';
    card.innerHTML = '게임이 시작되면 내 제시어와 행동미션이 표시됩니다.';
    return;
  }

  const roleEmoji = myInfo.role === 'spy' ? '🕵️' : '👥';
  const roleHint = myInfo.role === 'spy'
    ? '당신은 스파이입니다. 시민들과 다른 제시어를 받았습니다. 시민처럼 자연스럽게 대화하세요.'
    : '당신은 시민입니다. 같은 제시어를 받은 사람들을 찾고, 다른 결의 대답을 하는 스파이 2명을 찾아보세요.';

  card.className = 'secret-card';
  card.innerHTML = `
    <div class="role">
      <strong>${roleEmoji} ${escapeHtml(myInfo.roleLabel)}</strong>
      <span class="badge">대분류: ${escapeHtml(myInfo.category)}</span>
    </div>
    <div class="info-row">
      <b>내 제시어</b>
      <div class="keyword">${escapeHtml(myInfo.keyword)}</div>
      <span>대화 중 제시어를 직접 말하지 마세요.</span>
    </div>
    <div class="info-row">
      <b>내 행동미션</b>
      <span>${escapeHtml(myInfo.mission)}</span>
    </div>
    <div class="info-row">
      <b>내 목표</b>
      <span>${escapeHtml(roleHint)}</span>
    </div>
  `;
}

function renderPlayers() {
  const playersEl = $('players');
  if (!roomState) return;

  playersEl.innerHTML = roomState.players.map(p => {
    const roleBadge = p.revealedRole
      ? `<span class="badge ${p.revealedRole === 'spy' ? 'spy' : 'citizen'}">${p.revealedRole === 'spy' ? '스파이' : '시민'}</span>`
      : '';
    const missionBadge = p.missionRevealed
      ? `<span class="badge mission">미션 공개됨</span>`
      : '';
    const hostBadge = p.isHost ? '<span class="badge">방장</span>' : '';
    const meBadge = p.id === socket.id ? '<span class="badge">나</span>' : '';

    return `
      <div class="player">
        <div class="player-main">
          <div class="player-name">${escapeHtml(p.name)}</div>
          <div class="player-tags">${hostBadge}${meBadge}${roleBadge}${missionBadge}</div>
          ${p.missionRevealed ? `<div class="hint">🎭 ${escapeHtml(p.mission)}</div>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function renderNarrator() {
  const title = $('narratorTitle');
  const body = $('narratorBody');
  const questionBox = $('questionBox');
  const rules = $('ruleList');

  if (!roomState) return;

  questionBox.classList.add('hidden');
  questionBox.textContent = '';

  if (roomState.phase === 'waiting') {
    title.textContent = '친구들이 모이는 중입니다';
    body.textContent = `현재 ${roomState.players.length}명입니다. 최소 4명이 모이면 시작할 수 있어요. 스파이는 2명입니다.`;
    rules.innerHTML = `
      <li>시민들은 같은 제시어를 받습니다.</li>
      <li>스파이 2명은 시민과 다른 제시어를 받습니다.</li>
      <li>모든 플레이어는 캐릭터 행동미션을 하나씩 받습니다.</li>
      <li>행동미션은 승패에 영향이 없고, 끝난 뒤 한 명씩 추리하고 공개합니다.</li>
    `;
    return;
  }

  if (roomState.phase === 'discussion') {
    title.textContent = `${roomState.round}/${roomState.totalRounds} 라운드 토론`;
    body.textContent = `대분류는 “${roomState.category}”입니다. 제시어를 직접 말하지 말고, 질문에 애매하게 답하며 스파이를 찾아보세요.`;
    questionBox.classList.remove('hidden');
    questionBox.textContent = `🎤 ${roomState.currentQuestion}`;
    rules.innerHTML = `
      <li>제시어를 직접 말하면 안 됩니다.</li>
      <li>너무 정확한 답보다, 여러 해석이 가능한 답이 좋습니다.</li>
      <li>이상한 행동은 행동미션일 수도 있고, 스파이의 연막일 수도 있습니다.</li>
    `;
    return;
  }

  if (roomState.phase === 'finalVote') {
    title.textContent = '최종 투표 시간';
    body.textContent = '스파이라고 생각하는 사람 2명을 선택하세요. 시민들이 스파이 2명을 모두 맞히면 시민 승리입니다.';
    rules.innerHTML = `
      <li>각자 스파이로 의심되는 사람 2명을 선택합니다.</li>
      <li>자기 자신은 선택할 수 없습니다.</li>
      <li>전체 투표 상위 2명이 실제 스파이 2명과 일치하면 시민 승리입니다.</li>
    `;
    return;
  }

  if (roomState.phase === 'runoffVote') {
    const lockedNames = (roomState.runoff?.lockedIds || [])
      .map(id => roomState.players.find(p => p.id === id)?.name)
      .filter(Boolean)
      .join(', ');
    const candidates = (roomState.runoff?.candidates || []).map(c => c.name).join(', ');
    title.textContent = '결선 투표 시간';
    body.textContent = `${lockedNames ? `${lockedNames}님은 최종 후보로 확정되었습니다. ` : ''}${candidates} 중 ${roomState.runoff?.pickCount || 1}명을 다시 선택합니다.`;
    rules.innerHTML = `
      <li>최종 후보 2명을 정하기 위한 짧은 재투표입니다.</li>
      <li>동률 후보 중에서만 선택합니다.</li>
      <li>결선에서도 동률이면 방장이 최종 후보를 선택합니다.</li>
    `;
    return;
  }

  if (roomState.phase === 'tieBreak') {
    const candidates = (roomState.runoff?.tieBreak?.candidates || []).map(c => c.name).join(', ');
    title.textContent = '방장 최종 선택';
    body.textContent = `결선에서도 동률입니다. 방장이 ${candidates} 중 최종 후보를 선택합니다.`;
    rules.innerHTML = `
      <li>게임이 길어지지 않도록 방장이 마지막 후보를 정합니다.</li>
      <li>선택이 끝나면 바로 결과가 공개됩니다.</li>
    `;
    return;
  }

  if (roomState.phase === 'result') {
    const win = roomState.result?.citizenWin;
    title.textContent = win ? '시민 승리!' : '스파이 승리!';
    body.textContent = roomState.result?.reason || '결과가 공개되었습니다.';
    rules.innerHTML = renderResultHtml();
    return;
  }

  if (roomState.phase === 'missionGuess' || roomState.phase === 'missionReveal') {
    const target = currentMissionTarget();
    title.textContent = '행동미션 공개 시간';
    body.textContent = target
      ? `${target.name}님의 행동미션이 무엇이었을지 다 같이 추리해보세요. 방장이 준비되면 정답을 공개합니다.`
      : '방장이 한 명씩 선택하면, 먼저 다 같이 추리한 뒤 정답을 공개합니다.';
    rules.innerHTML = `
      ${renderResultHtml()}
      <li>행동미션은 점수나 승패에 영향이 없습니다.</li>
      <li>한 명씩 “추리 시간”을 가진 뒤 정답을 공개합니다.</li>
      <li>누가 왜 이상하게 행동했는지 웃으면서 확인하는 시간입니다.</li>
    `;
  }
}

function renderResultHtml() {
  if (!roomState?.result) return '';
  const r = roomState.result;
  const spies = r.spies.map(s => escapeHtml(s.name)).join(', ');
  const voteRows = r.voteRows.map(row => `
    <div class="vote-row">
      <span>${escapeHtml(row.name)}</span>
      <b>${row.count}표</b>
    </div>
  `).join('');
  const finalNames = (r.finalIds || [])
    .map(id => roomState.players.find(p => p.id === id)?.name)
    .filter(Boolean)
    .map(escapeHtml)
    .join(', ');
  const runoffRows = r.runoff?.runoffRows?.length
    ? `<p><b>결선 투표 결과</b></p><div class="vote-table">${r.runoff.runoffRows.map(row => `
      <div class="vote-row">
        <span>${escapeHtml(row.name)}</span>
        <b>${row.count}표</b>
      </div>
    `).join('')}</div>`
    : '';
  const cls = r.citizenWin ? 'result-card' : 'result-card lose';
  return `
    <li class="${cls}">
      <h4>${r.citizenWin ? '시민 승리' : '스파이 승리'}</h4>
      <p>${escapeHtml(r.reason)}</p>
      ${finalNames ? `<p>최종 지목: <b>${finalNames}</b></p>` : ''}
      <p>시민 제시어: <b>${escapeHtml(r.keywordCitizen)}</b> / 스파이 제시어: <b>${escapeHtml(r.keywordSpy)}</b></p>
      <p>스파이: <b>${spies}</b></p>
      <p><b>최종 투표 결과</b></p>
      <div class="vote-table">${voteRows}</div>
      ${runoffRows}
    </li>
  `;
}

function renderActions() {
  const text = $('actionText');
  const buttons = $('actionButtons');
  buttons.innerHTML = '';
  if (!roomState) return;

  const host = isHost();
  $('startBtn').disabled = !(host && roomState.phase === 'waiting');
  $('nextRoundBtn').disabled = !(host && roomState.phase === 'discussion' && roomState.round < roomState.totalRounds);
  $('startVoteBtn').disabled = !(host && roomState.phase === 'discussion');
  $('finishVoteBtn').disabled = !(host && roomState.phase === 'finalVote' && Object.keys(roomState.votes).length > 0);
  $('startMissionBtn').disabled = !(host && ['result', 'missionGuess', 'missionReveal'].includes(roomState.phase));
  $('resetBtn').disabled = !host;

  if (roomState.phase === 'waiting') {
    text.textContent = host
      ? '친구들이 모두 들어오면 게임 시작을 눌러주세요. 최소 4명이 필요합니다.'
      : '방장이 게임을 시작할 때까지 기다려주세요.';
    return;
  }

  if (roomState.phase === 'discussion') {
    text.textContent = host
      ? '질문을 읽고 대화하세요. 충분히 이야기했으면 다음 질문 또는 최종 투표를 시작하세요.'
      : 'AI 질문에 답하면서 스파이를 찾아보세요. 제시어를 직접 말하면 안 됩니다.';
    return;
  }

  if (roomState.phase === 'finalVote') {
    const alreadyVoted = !!roomState.votes[socket.id];
    text.textContent = alreadyVoted
      ? '최종 투표를 제출했습니다. 다른 사람들이 제출할 때까지 기다려주세요.'
      : '스파이라고 생각하는 사람 2명을 선택하고 제출하세요.';

    if (!alreadyVoted) {
      roomState.players.filter(p => p.id !== socket.id).forEach(p => {
        const btn = document.createElement('button');
        btn.className = selectedVoteIds.has(p.id) ? 'vote-btn selected' : 'vote-btn';
        btn.textContent = `${selectedVoteIds.has(p.id) ? '✓ ' : ''}${p.name}`;
        btn.onclick = () => {
          if (selectedVoteIds.has(p.id)) selectedVoteIds.delete(p.id);
          else {
            if (selectedVoteIds.size >= 2) showToast('2명까지만 선택할 수 있어.');
            else selectedVoteIds.add(p.id);
          }
          renderActions();
        };
        buttons.appendChild(btn);
      });
      const submit = document.createElement('button');
      submit.textContent = `최종 투표 제출 (${selectedVoteIds.size}/2)`;
      submit.disabled = selectedVoteIds.size !== 2;
      submit.onclick = () => {
        socket.emit('submitVote', { code: roomCode, targetIds: [...selectedVoteIds] });
      };
      buttons.appendChild(submit);
    }
    return;
  }

  if (roomState.phase === 'runoffVote') {
    const alreadyVoted = !!roomState.runoff?.votes?.[socket.id];
    const pickCount = roomState.runoff?.pickCount || 1;
    text.textContent = alreadyVoted
      ? '결선 투표를 제출했습니다. 다른 사람들이 제출할 때까지 기다려주세요.'
      : `동률 후보 중 ${pickCount}명을 선택하고 제출하세요.`;

    if (!alreadyVoted) {
      const candidateIds = new Set((roomState.runoff?.candidates || []).map(c => c.id));
      [...selectedVoteIds].forEach(id => { if (!candidateIds.has(id)) selectedVoteIds.delete(id); });

      (roomState.runoff?.candidates || []).filter(c => c.id !== socket.id).forEach(c => {
        const btn = document.createElement('button');
        btn.className = selectedVoteIds.has(c.id) ? 'vote-btn selected' : 'vote-btn';
        btn.textContent = `${selectedVoteIds.has(c.id) ? '✓ ' : ''}${c.name}`;
        btn.onclick = () => {
          if (selectedVoteIds.has(c.id)) selectedVoteIds.delete(c.id);
          else {
            if (selectedVoteIds.size >= pickCount) showToast(`${pickCount}명까지만 선택할 수 있어.`);
            else selectedVoteIds.add(c.id);
          }
          renderActions();
        };
        buttons.appendChild(btn);
      });
      const submit = document.createElement('button');
      submit.textContent = `결선 투표 제출 (${selectedVoteIds.size}/${pickCount})`;
      submit.disabled = selectedVoteIds.size !== pickCount;
      submit.onclick = () => {
        socket.emit('submitRunoffVote', { code: roomCode, targetIds: [...selectedVoteIds] });
      };
      buttons.appendChild(submit);
    }

    if (host) {
      const finish = document.createElement('button');
      finish.className = 'secondary';
      finish.textContent = '결선 투표 마감';
      finish.onclick = () => socket.emit('forceFinishRunoffVote', { code: roomCode });
      buttons.appendChild(finish);
    }
    return;
  }

  if (roomState.phase === 'tieBreak') {
    const pickCount = roomState.runoff?.tieBreak?.pickCount || 1;
    text.textContent = host
      ? `동률 후보 중 ${pickCount}명을 선택하면 결과가 공개됩니다.`
      : '결선에서도 동률이라 방장이 최종 후보를 선택하는 중입니다.';
    if (host) {
      const candidateIds = new Set((roomState.runoff?.tieBreak?.candidates || []).map(c => c.id));
      [...selectedVoteIds].forEach(id => { if (!candidateIds.has(id)) selectedVoteIds.delete(id); });
      (roomState.runoff?.tieBreak?.candidates || []).forEach(c => {
        const btn = document.createElement('button');
        btn.className = selectedVoteIds.has(c.id) ? 'vote-btn selected' : 'vote-btn';
        btn.textContent = `${selectedVoteIds.has(c.id) ? '✓ ' : ''}${c.name}`;
        btn.onclick = () => {
          if (selectedVoteIds.has(c.id)) selectedVoteIds.delete(c.id);
          else {
            if (selectedVoteIds.size >= pickCount) showToast(`${pickCount}명까지만 선택할 수 있어.`);
            else selectedVoteIds.add(c.id);
          }
          renderActions();
        };
        buttons.appendChild(btn);
      });
      const submit = document.createElement('button');
      submit.textContent = `최종 후보 선택 (${selectedVoteIds.size}/${pickCount})`;
      submit.disabled = selectedVoteIds.size !== pickCount;
      submit.onclick = () => socket.emit('resolveTieBreak', { code: roomCode, targetIds: [...selectedVoteIds] });
      buttons.appendChild(submit);
    }
    return;
  }

  if (roomState.phase === 'result') {
    text.textContent = host
      ? '결과가 공개되었습니다. 이제 행동미션 공개 시작 버튼을 눌러 한 명씩 추리 시간을 가져보세요.'
      : '결과가 공개되었습니다. 곧 행동미션 공개 시간이 시작됩니다.';
    return;
  }

  if (roomState.phase === 'missionGuess' || roomState.phase === 'missionReveal') {
    const target = currentMissionTarget();
    if (target) {
      text.textContent = host
        ? `${target.name}님의 행동미션 추리 시간입니다. 사람들이 충분히 추리했으면 정답 공개를 누르세요.`
        : `${target.name}님의 행동미션이 무엇이었는지 추리해보세요.`;
      if (host) {
        const revealBtn = document.createElement('button');
        revealBtn.textContent = `${target.name} 정답 공개`;
        revealBtn.onclick = () => socket.emit('revealMission', { code: roomCode });
        buttons.appendChild(revealBtn);
      }
      return;
    }

    text.textContent = host
      ? '행동미션을 공개할 플레이어를 선택하세요. 선택 후 바로 정답이 공개되지 않고, 먼저 추리 시간이 주어집니다.'
      : '방장이 행동미션을 공개할 사람을 고르는 중입니다.';

    if (host) {
      roomState.players.filter(p => !p.missionRevealed).forEach(p => {
        const btn = document.createElement('button');
        btn.textContent = `${p.name} 미션 추리 시작`;
        btn.onclick = () => socket.emit('chooseMissionTarget', { code: roomCode, targetId: p.id });
        buttons.appendChild(btn);
      });
      if (roomState.allMissionsRevealed) {
        text.textContent = '모든 행동미션이 공개되었습니다. 새 게임을 시작할 수 있어요.';
      }
    }
  }
}

function renderChat() {
  const chat = $('chat');
  if (!roomState) return;
  chat.innerHTML = roomState.chat.map(msg => `
    <div class="chat-msg"><strong>${escapeHtml(msg.name)}</strong> <span class="hint">${escapeHtml(msg.time)}</span><br>${escapeHtml(msg.message)}</div>
  `).join('');
  chat.scrollTop = chat.scrollHeight;
}

function renderLog() {
  const log = $('log');
  if (!roomState) return;
  log.innerHTML = roomState.log.map(item => `
    <div class="log-item ${item.narrator ? 'narrator' : ''}">
      <span class="hint">${escapeHtml(item.time)}</span><br>${escapeHtml(item.message)}
    </div>
  `).join('');
  log.scrollTop = log.scrollHeight;
}

function renderRoom() {
  if (!roomState) return;
  $('entry').classList.add('hidden');
  $('room').classList.remove('hidden');
  $('copyCodeBtn').textContent = roomState.code;
  $('phaseLabel').textContent = phaseNames[roomState.phase] || roomState.phase;

  renderPrivateCard();
  renderPlayers();
  renderNarrator();
  renderActions();
  renderChat();
  renderLog();
}

$('createBtn').onclick = () => {
  socket.emit('createRoom', { name: $('nameInput').value });
};

$('joinBtn').onclick = () => {
  socket.emit('joinRoom', { name: $('nameInput').value, code: $('codeInput').value });
};

$('entryForm').addEventListener('submit', (event) => {
  event.preventDefault();
  if ($('codeInput').value.trim()) $('joinBtn').click();
  else $('createBtn').click();
});

$('copyCodeBtn').onclick = async () => {
  if (!roomCode) return;
  try {
    await navigator.clipboard.writeText(roomCode);
    showToast('방 코드를 복사했어.');
  } catch {
    showToast(`방 코드: ${roomCode}`);
  }
};

$('voiceBtn').onclick = () => {
  voiceOn = !voiceOn;
  $('voiceBtn').textContent = voiceOn ? '🔊 AI 목소리 켜짐' : '🔇 AI 목소리 꺼짐';
  if (!voiceOn && 'speechSynthesis' in window) window.speechSynthesis.cancel();
};

$('startBtn').onclick = () => socket.emit('startGame', { code: roomCode });
$('nextRoundBtn').onclick = () => socket.emit('nextRound', { code: roomCode });
$('startVoteBtn').onclick = () => {
  selectedVoteIds.clear();
  socket.emit('startFinalVote', { code: roomCode });
};
$('finishVoteBtn').onclick = () => socket.emit('forceFinishVote', { code: roomCode });
$('startMissionBtn').onclick = () => socket.emit('startMissionReveal', { code: roomCode });
$('resetBtn').onclick = () => {
  selectedVoteIds.clear();
  socket.emit('resetGame', { code: roomCode });
};

$('chatForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = $('chatInput');
  socket.emit('sendChat', { code: roomCode, message: input.value });
  input.value = '';
});

socket.on('joinedRoom', ({ code }) => {
  roomCode = code;
  selectedVoteIds.clear();
  showToast(`방 ${code}에 입장했어.`);
});

socket.on('privateInfo', (info) => {
  myInfo = info;
  renderPrivateCard();
});

socket.on('roomState', (state) => {
  const previousLastLog = roomState?.log?.[roomState.log.length - 1]?.message;
  const previousPhase = roomState?.phase;
  roomState = state;
  roomCode = state.code;

  const latest = state.log?.[state.log.length - 1];
  if (latest?.narrator && latest.message !== previousLastLog) speak(latest.message);

  if (previousPhase !== state.phase) selectedVoteIds.clear();
  renderRoom();
});

socket.on('errorMessage', showToast);
