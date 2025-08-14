const socket = io();
const $ = (sel)=>document.querySelector(sel);
const url = new URL(location.href);
const roomId = url.pathname.split('/').pop();
const p1El = $('#p1'); const p2El = $('#p2'); const scoreEl = $('#score');
const roundInfo = $('#roundInfo'); const events = $('#events'); const info = $('#info');

socket.emit('viewer:join', { roomId }); // not used but reserved

socket.on('lobby:update', (pub) => { render(pub); info.textContent='در انتظار شروع…'; });
socket.on('game:start', (pub) => { render(pub); info.textContent='بازی شروع شد'; });
socket.on('game:update', (pub) => render(pub));
socket.on('game:reveal', (ev) => {
  const dirMap = { left:'چپ', center:'وسط', right:'راست' };
  const goalTxt = ev.goal ? 'گل 🎉' : 'نجات ⛔';
  appendEvent(`شوت: ${dirMap[ev.shooterChoice]} | شیرجه: ${dirMap[ev.keeperChoice]} → ${goalTxt}`);
});
socket.on('game:end', (p) => appendEvent('پایان بازی'));

function render(pub){
  const [a,b]=pub.players;
  p1El.textContent = pub.nick[a] || 'بازیکن ۱';
  p2El.textContent = pub.nick[b] || 'بازیکن ۲';
  scoreEl.textContent = `${faNum(pub.scores[a]||0)} - ${faNum(pub.scores[b]||0)}`;
  roundInfo.textContent = `دور: ${faNum(Math.min(pub.round, pub.maxRounds))} / ${faNum(pub.maxRounds)}`;
}
function appendEvent(t){ events.textContent += (t+'\n'); }
function faNum(n){return String(n).replace(/[0-9]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);}