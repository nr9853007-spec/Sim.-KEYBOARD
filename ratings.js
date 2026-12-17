(()=>{'use strict';
const games=[['blockhunt','Block Hunt','🧩'],['neonshards','Neon Shards','🔷'],['keystorm','KeyStorm','⌨️'],['literary','Литературный знаток','📚'],['cosmic','Космический выживальщик','🚀'],['shawarma','Shawarma Master','🌯'],['tictactoe','Крестики-нолики','❎'],['reaction','Реакция!','⚡'],['duet','ДУЭТ','🌓'],['neonsnake','NEON SNAKE: Глитч','🐍'],['minigolf','Mini Golf','⛳'],['neonpong','Пончик-Понг','🍩'],['doorbreaker','Симулятор Выбитой Двери','🚪']];
const root=document.querySelector('#gameRatings'),status=document.querySelector('#status'),KEY='n1kmel_hub_local_records_v1',SESSION='n1kmel_hub_local_session_v1',GUEST='n1kmel_hub_guest_v1';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function user(){try{const raw=sessionStorage.getItem(SESSION)||localStorage.getItem(SESSION);return raw?JSON.parse(raw):null}catch{return null}}
function guest(){return sessionStorage.getItem(GUEST)==='1'}
function read(){try{const x=JSON.parse(localStorage.getItem(KEY)||'{}');return x&&typeof x==='object'?x:{}}catch{return{}}}
function paint(){
 const u=user(),all=read();
 root.innerHTML=games.map(([id,name,icon])=>{
  const rows=(Array.isArray(all[id])?all[id]:[]).filter(r=>r&&typeof r.username==='string'&&Number.isFinite(Number(r.score))).sort((a,b)=>id==='reaction'||id==='minigolf'?Number(a.score)-Number(b.score):Number(b.score)-Number(a.score));
  const mine=rows.find(r=>r.username.toLowerCase()===String(u.username).toLowerCase());
  return '<article class="rating-card" data-game="'+id+'"><div class="rating-head"><h2>'+icon+' '+name+'</h2><span class="average">'+rows.length+' игроков</span></div><p class="count">Твой лучший результат в этой игре</p><form class="record-form" data-record-form><input type="number" min="0" max="1000000000" step="1" name="score" required placeholder="Введи рекорд" value="'+(mine?Number(mine.score):'')+'" aria-label="Рекорд в игре '+esc(name)+'"><button class="rate-action" type="submit">Сохранить рекорд</button></form><ol class="leader-list">'+(rows.length?rows.slice(0,10).map((r,i)=>'<li><span class="rank">'+(i+1)+'</span><span class="player-name">'+esc(r.username)+'</span><b>'+Number(r.score)+'</b></li>').join(''):'<li class="leader-empty">Пока нет рекордов. Будь первым!</li>')+'</ol></article>';
 }).join('');
}
if(guest()){status.textContent='Гостям недоступны таблицы рекордов. Вернись на главную и войди в аккаунт.';root.innerHTML='<div class="access-message">🏆 Таблицы рекордов доступны только игрокам с аккаунтом.<br><a href="index.html">Вернуться на главную</a></div>';return}
const current=user();if(!current?.username){status.textContent='Нужен вход в аккаунт';root.innerHTML='<div class="access-message">Для просмотра и сохранения рекордов войди в аккаунт на главной странице.<br><a href="index.html">Перейти ко входу</a></div>';return}
status.textContent='Локальный топ · '+current.username;
root.addEventListener('submit',e=>{
 const form=e.target.closest('[data-record-form]');if(!form)return;e.preventDefault();
 const card=form.closest('[data-game]'),id=card.dataset.game,score=Number(form.elements.score.value);
 if(!Number.isSafeInteger(score)||score<0||score>1000000000){status.textContent='Введи целое число от 0 до 1 000 000 000.';return}
 const all=read(),rows=Array.isArray(all[id])?all[id]:[],name=String(current.username),idx=rows.findIndex(r=>String(r.username).toLowerCase()===name.toLowerCase()),entry={username:name,score,updatedAt:new Date().toISOString()};
 if(idx>=0){const oldScore=Number(rows[idx].score),lowerIsBetter=id==='reaction'||id==='minigolf',better=lowerIsBetter?score<oldScore:score>oldScore;if(!better){status.textContent='Этот результат не лучше твоего сохранённого рекорда.';return}rows[idx]=entry}else rows.push(entry);all[id]=rows;
 try{localStorage.setItem(KEY,JSON.stringify(all));status.textContent='Рекорд сохранён на этом устройстве';paint()}catch{status.textContent='Не удалось сохранить рекорд: проверь хранилище браузера.'}
});
paint();
})();