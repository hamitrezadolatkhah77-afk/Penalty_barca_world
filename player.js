const socket = io();
const $ = (sel)=>document.querySelector(sel);
const joinBtn = $('#join');
const nickEl = $('#nick');
const joinBox = $('#joinBox');
const gameBox = $('#game');
const p1El = $('#p1'); const p2El = $('#p2');
const scoreEl = $('#score'); const roundInfo = $('#roundInfo');
const rolesEl = $('#roles'); const waitNote = $('#waitNote');
const revealBox = $('#reveal'); const revealText = $('#revealText');
const endBox = $('#end'); const winnerEl = $('#winner');

const url = new URL(location.href);
const roomId = url.pathname.split('/').pop();
const token = url.searchParams.get('token');

joinBtn.addEventListener('click', () => {
  const nick = nickEl.value.trim() || '';
  socket.emit('player:join', { roomId, token, nick });
});

socket.on('error:msg', (m)=> alert(m));

socket.on('lobby:update', (pub) => {
  joinBox.classList.add('hidden');
  gameBox.classList.remove('hidden');
  update(pub);
});

socket.on('game:start', (pub) => update(pub));
socket.on('game:update', (pub) => update(pub));

socket.on('game:reveal', (info) => {
  const dirMap = { left:'چپ', center:'وسط', right:'راست' };
  const goalTxt = info.goal ? 'گل 🎉' : 'نجات ⛔';
  revealText.textContent = `زننده: ${dirMap[info.shooterChoice]} — دروازه‌بان: ${dirMap[info.keeperChoice]} → ${goalTxt}`;
  revealBox.classList.remove('hidden');
  setTimeout(()=> revealBox.classList.add('hidden'), 1300);
});

socket.on('game:end', (payload) => {
  endBox.classList.remove('hidden');
  const [a,b] = payload.players;
  const sa = payload.scores[a]||0, sb = payload.scores[b]||0;
  let result = 'مساوی';
  if (payload.winnerId) {
    result = (socket.id === payload.winnerId) ? 'شما برنده شدید 🎉' : 'حریف برنده شد 🏆';
  }
  winnerEl.textContent = `${result} — ${faNum(sa)} - ${faNum(sb)}`;
});

$$('#choices button').forEach(btn => {
  btn.addEventListener('click', () => {
    const c = btn.getAttribute('data-choice');
    socket.emit('choice:make', { roomId, choice: c });
    $$('#choices button').forEach(b => b.disabled = true);
    waitNote.classList.remove('hidden');
    setTimeout(()=>{
      $$('#choices button').forEach(b => b.disabled = false);
      waitNote.classList.add('hidden');
    }, 1400);
  });
});

function update(pub) {
  const [a,b] = pub.players;
  p1El.textContent = pub.nick[a] || 'بازیکن ۱';
  p2El.textContent = pub.nick[b] || 'بازیکن ۲';
  scoreEl.textContent = `${faNum(pub.scores[a]||0)} - ${faNum(pub.scores[b]||0)}`;
  roundInfo.textContent = `دور: ${faNum(Math.min(pub.round, pub.maxRounds))} / ${faNum(pub.maxRounds)}`;
  const me = socket.id;
  const roleTxt = me === pub.shooterId ? 'نقش شما: زننده ضربه' :
                   me === pub.keeperId ? 'نقش شما: دروازه‌بان' : 'در حال بازی…';
  rolesEl.textContent = roleTxt;
}

function faNum(n){return String(n).replace(/[0-9]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);}
function $$(s){return Array.from(document.querySelectorAll(s));}