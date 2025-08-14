const $ = s=>document.querySelector(s);

const makeBtn = $('#make');
const p1 = $('#p1');
const p2 = $('#p2');
const maxRounds = $('#maxRounds');
const links = $('#links');
const control = $('#control');
const roomInfo = $('#roomInfo');
const startBtn = $('#start');
const abortBtn = $('#abort');
const live = $('#live');
const watchLink = $('#watchLink');
const resultsBox = $('#resultsBox');
const refreshResults = $('#refreshResults');

let currentRoom = null;

makeBtn.addEventListener('click', async () => {
  const body = new URLSearchParams({
    player1: p1.value.trim() || 'Player 1',
    player2: p2.value.trim() || 'Player 2',
    maxRounds: maxRounds.value || '5',
  });
  const res = await fetch('/api/room/create?key='+encodeURIComponent(adminKey), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  const data = await res.json();
  currentRoom = data.roomId;
  links.innerHTML = `
    <div class="pre">
      لینک بازیکن ۱: <a target="_blank" href="${data.joinLinks.player1}">${data.joinLinks.player1}</a>
      \nلینک بازیکن ۲: <a target="_blank" href="${data.joinLinks.player2}">${data.joinLinks.player2}</a>
    </div>
  `;
  control.classList.remove('hidden');
  watchLink.innerHTML = `<a target="_blank" href="${data.watchLink}">${data.watchLink}</a>`;
  await pollRoom();
});

startBtn.addEventListener('click', async ()=>{
  await fetch(`/api/room/${currentRoom}/start?key=${encodeURIComponent(adminKey)}`, { method:'POST' });
  await pollRoom();
});

abortBtn.addEventListener('click', async ()=>{
  await fetch(`/api/room/${currentRoom}/abort?key=${encodeURIComponent(adminKey)}`, { method:'POST' });
  currentRoom = null;
  roomInfo.textContent = 'لغو شد.';
});

async function pollRoom(){
  if (!currentRoom) return;
  const res = await fetch(`/api/room/${currentRoom}`);
  const pub = await res.json();
  render(pub);
}

function render(pub){
  roomInfo.textContent = `اتاق: ${pub.roomId} — وضعیت: ${pub.phase} — بازیکنان: ${Object.values(pub.nick).join(' vs ')}`;
  live.innerHTML = `
    <div class="topbar">
      <div class="pill">${pub.nick[pub.players[0]]||'بازیکن ۱'}</div>
      <div class="score">${faNum(pub.scores[pub.players[0]]||0)} - ${faNum(pub.scores[pub.players[1]]||0)}</div>
      <div class="pill">${pub.nick[pub.players[1]]||'بازیکن ۲'}</div>
    </div>
    <div>دور: ${faNum(Math.min(pub.round, pub.maxRounds))} / ${faNum(pub.maxRounds)}</div>
  `;
}

refreshResults.addEventListener('click', async ()=>{
  const res = await fetch('/api/results?key='+encodeURIComponent(adminKey));
  const data = await res.json();
  resultsBox.textContent = JSON.stringify(data, null, 2);
});

function faNum(n){return String(n).replace(/[0-9]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);}