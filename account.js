(()=>{'use strict';
const modal=document.querySelector('#accountModal'),open=document.querySelector('#accountOpen'),mobileOpen=document.querySelector('#accountDrawerOpen'),close=document.querySelector('#accountClose'),tabs=Array.from(document.querySelectorAll('[data-account-mode]')),form=document.querySelector('#accountForm'),message=document.querySelector('#accountMessage'),submit=document.querySelector('#accountSubmit'),registerFields=document.querySelectorAll('.register-only'),signed=document.querySelector('#accountSigned'),formWrap=document.querySelector('#accountFormWrap'),userName=document.querySelector('#accountUserName'),logout=document.querySelector('#accountLogout'),headerLabel=document.querySelector('#accountOpenLabel');
if(!modal||!form)return;
const USERS_KEY='n1kmel_hub_local_users_v1',SESSION_KEY='n1kmel_hub_local_session_v1',GUEST_KEY='n1kmel_hub_guest_v1';
let mode='login',user=null,guest=sessionStorage.getItem(GUEST_KEY)==='1';
const say=(text,ok=false)=>{message.textContent=text;message.classList.toggle('success',ok)};
const readUsers=()=>{try{const x=JSON.parse(localStorage.getItem(USERS_KEY)||'[]');return Array.isArray(x)?x:[]}catch{return[]}};
const writeUsers=users=>localStorage.setItem(USERS_KEY,JSON.stringify(users));
const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)));
const decode=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
async function passwordHash(password,salt){
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},material,256);
 return encode(bits);
}
const safeUser=u=>({username:u.username,role:'user'});
function storeSession(u,remember){const target=remember?localStorage:sessionStorage,other=remember?sessionStorage:localStorage;other.removeItem(SESSION_KEY);target.setItem(SESSION_KEY,JSON.stringify(safeUser(u)))}
function clearSession(){localStorage.removeItem(SESSION_KEY);sessionStorage.removeItem(SESSION_KEY)}
function restoreSession(){try{const raw=sessionStorage.getItem(SESSION_KEY)||localStorage.getItem(SESSION_KEY);if(!raw)return null;const s=JSON.parse(raw);const u=readUsers().find(x=>x.username.toLowerCase()===String(s.username||'').toLowerCase());return u?safeUser(u):null}catch{return null}}
const setMode=next=>{mode=next;tabs.forEach(t=>t.setAttribute('aria-pressed',String(t.dataset.accountMode===mode)));registerFields.forEach(el=>el.hidden=mode!=='register');submit.textContent=mode==='register'?'Создать аккаунт':'Войти';say('');};
const show=()=>{modal.hidden=false;document.body.style.overflow='hidden';if(user){formWrap.hidden=true;signed.hidden=false}else{formWrap.hidden=false;signed.hidden=true;setMode('login');setTimeout(()=>form.elements.username.focus(),30)}};
const hide=()=>{if(!user&&!guest)return;modal.hidden=true;document.body.style.overflow='';};
const paintUser=u=>{user=u||null;if(user){guest=false;sessionStorage.removeItem(GUEST_KEY)}headerLabel.textContent=user?user.username:(guest?'Гость':'Аккаунт');if(user){formWrap.hidden=true;signed.hidden=false;userName.textContent=user.username}else{formWrap.hidden=false;signed.hidden=true}document.dispatchEvent(new CustomEvent('hub:authchange',{detail:{user,guest}}))};
open?.addEventListener('click',show);mobileOpen?.addEventListener('click',e=>{e.preventDefault();show()});close?.addEventListener('click',hide);modal.addEventListener('click',e=>{if(e.target===modal)hide()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.hidden)hide()});document.querySelector('#accountGuest')?.addEventListener('click',()=>{guest=true;sessionStorage.setItem(GUEST_KEY,'1');paintUser(null);hide()});
document.addEventListener('click',e=>{if(!guest)return;const a=e.target.closest('a[href]');if(!a)return;const href=(a.getAttribute('href')||'').split('?')[0];if(href.endsWith('minecraft.html')||href.endsWith('ratings.html')){e.preventDefault();e.stopPropagation();say(href.endsWith('minecraft.html')?'Minecraft доступен только после входа в аккаунт.':'Топ игроков доступен только после входа в аккаунт.');show()}},true);tabs.forEach(t=>t.addEventListener('click',()=>setMode(t.dataset.accountMode)));
form.addEventListener('submit',async e=>{
 e.preventDefault();const username=form.elements.username.value.trim(),password=form.elements.password.value,confirm=form.elements.confirmPassword.value,remember=!!form.elements.rememberDevice?.checked;
 if(!/^[A-Za-z0-9_]{3,20}$/.test(username)){say('Логин: 3–20 символов, только латинские буквы, цифры и _.');return}
 if(password.length<8){say('Пароль должен содержать минимум 8 символов.');return}
 if(mode==='register'&&password!==confirm){say('Пароли не совпадают.');return}
 submit.disabled=true;submit.textContent='Подождите…';
 try{
  const users=readUsers();let found=users.find(x=>x.username.toLowerCase()===username.toLowerCase());
  if(mode==='register'){
   if(found)throw new Error('Этот логин уже занят на этом устройстве.');
   const salt=crypto.getRandomValues(new Uint8Array(16)),hash=await passwordHash(password,salt);
   found={username,salt:encode(salt),hash,createdAt:new Date().toISOString()};users.push(found);writeUsers(users);
  }else{
   if(!found)throw new Error('Аккаунт с таким логином на этом устройстве не найден.');
   const hash=await passwordHash(password,decode(found.salt));
   if(hash!==found.hash)throw new Error('Неверный логин или пароль.');
  }
  storeSession(found,remember);paintUser(safeUser(found));form.reset();say(mode==='register'?'Локальный профиль создан!':'Вход выполнен.',true);setTimeout(hide,650);
 }catch(err){say(err.message||'Не удалось сохранить профиль. Проверь настройки хранилища браузера.')}
 finally{submit.disabled=false;submit.textContent=mode==='register'?'Создать аккаунт':'Войти'}
});

user=restoreSession();if(user)guest=false;paintUser(user);if(!user&&!guest)show();
logout?.addEventListener('click',()=>{clearSession();guest=false;sessionStorage.removeItem(GUEST_KEY);paintUser(null);setMode('login');show()});
window.HubLocalAuth={getCurrentUser:()=>user,isGuest:()=>guest,openAccount:show,logout:()=>{clearSession();guest=false;sessionStorage.removeItem(GUEST_KEY);paintUser(null);show()},storageKey:USERS_KEY};
})();