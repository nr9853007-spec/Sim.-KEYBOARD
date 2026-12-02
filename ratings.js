(()=>{'use strict';
const games=[['blockhunt','Block Hunt','🧩'],['neonshards','Neon Shards','🔷'],['keystorm','KeyStorm','⌨️'],['literary','Литературный знаток','📚'],['cosmic','Космический выживальщик','🚀'],['shawarma','Shawarma Master','🌯'],['tictactoe','Крестики-нолики','❎'],['reaction','Реакция!','⚡'],['duet','ДУЭТ','🌓'],['coloring','Разукрасить','🎨'],['neonsnake','NEON SNAKE: Глитч','🐍'],['minigolf','Mini Golf','⛳'],['neonpong','Пончик-Понг','🍩']];
const root=document.querySelector('#gameRatings'),status=document.querySelector('#status'),KEY='n1kmel_hub_local_ratings_v1',SESSION='n1kmel_hub_local_session_v1';
let chosen={},data=[];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function currentUser(){try{const raw=sessionStorage.getItem(SESSION)||localStorage.getItem(SESSION);return raw?JSON.parse(raw):null}catch{return null}}
function read(){try{const x=JSON.parse(localStorage.getItem(KEY)||'{}');return x&&typeof x==='object'?x:{}}catch{return{}}}
function paint(){
 const user=currentUser();
 root.innerHTML=games.map(([id,name,icon])=>{
  const rows=data[id]||[],avg=rows.length?(rows.reduce((n,x)=>n+x.rating,0)/rows.length).toFixed(1):'—',mine=rows.find(x=>x.username.toLowerCase()===String(user?.username||'').toLowerCase());
  return '<article class="rating-card" data-game="'+id+'"><div class="rating-head"><h2>'+icon+' '+name+'</h2><span class="average">★ '+avg+'</span></div><p class="count">'+rows.length+' оценок на этом устройстве</p><div class="stars" role="group" aria-label="Твоя оценка игры '+esc(name)+'">'+[1,2,3,4,5].map(n=>'<button type="button" data-star="'+n+'" aria-label="'+n+' звёзд" class="'+((chosen[id]||mine?.rating)===n?'active':'')+'">★</button>').join('')+'</div><button class="rate-action" type="button" data-submit>'+(mine?'Изменить оценку':'Сохранить оценку')+'</button><div class="players">'+(rows.length?rows.slice(0,8).map(p=>'<span class="player-chip">'+esc(p.username)+' <b>'+p.rating+'★</b></span>').join(''):'<span class="player-chip">Пока нет оценок</span>')+'</div></article>';
 }).join('');
}
function load(){data=read();const user=currentUser();status.textContent=user?'Локальные оценки этого браузера':'Чтобы оценивать игры, войди в аккаунт на главной странице';paint()}
root.addEventListener('click',e=>{
 const card=e.target.closest('.rating-card');if(!card)return;const id=card.dataset.game;
 if(e.target.dataset.star){chosen[id]=Number(e.target.dataset.star);card.querySelectorAll('[data-star]').forEach(b=>b.classList.toggle('active',Number(b.dataset.star)===chosen[id]));return}
 if(e.target.matches('[data-submit]')){
  const user=currentUser();if(!user?.username){status.textContent='Сначала войди в локальный аккаунт на главной странице.';return}
  if(!chosen[id]){status.textContent='Сначала выбери количество звёзд';return}
  const all=read(),rows=Array.isArray(all[id])?all[id]:[],old=rows.findIndex(x=>x.username.toLowerCase()===user.username.toLowerCase()),entry={username:user.username,rating:chosen[id]};
  if(old>=0)rows[old]=entry;else rows.push(entry);all[id]=rows;
  try{localStorage.setItem(KEY,JSON.stringify(all));status.textContent='Оценка сохранена на этом устройстве';load()}catch{status.textContent='Не удалось сохранить оценку: хранилище браузера переполнено.'}
 }
});
load();
})();