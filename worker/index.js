const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const RATED_GAMES = new Set(["blockhunt","neonshards","keystorm","literary","cosmic","shawarma","tictactoe","reaction","duet","coloring","neonsnake","minigolf","neonpong"]);
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function json(data, status=200, headers={}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...headers } });
}
function b64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
}
function fromB64url(value) {
  const padded = value.replace(/-/g,"+").replace(/_/g,"/") + "=".repeat((4-value.length%4)%4);
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}
async function hmac(secret, value) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), {name:"HMAC",hash:"SHA-256"}, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}
async function tokenFor(user, env, days=7) {
  const payload = b64url(encoder.encode(JSON.stringify({sub:user.id, exp:Math.floor(Date.now()/1000)+days*86400})));
  return payload + "." + b64url(await hmac(env.SESSION_SECRET, payload));
}
async function readUser(request, env) {
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const parts = token.split(".");
  if (parts.length !== 2 || !env.SESSION_SECRET) return null;
  let expected, actual, payload;
  try {
    expected = await hmac(env.SESSION_SECRET, parts[0]);
    actual = fromB64url(parts[1]);
    if (!constantTimeEqual(expected, actual)) return null;
    payload = JSON.parse(decoder.decode(fromB64url(parts[0])));
  } catch { return null; }
  if (!payload.sub || payload.exp < Date.now()/1000) return null;
  const user = await env.DB.prepare("SELECT id, username, role, banned, created_at FROM users WHERE id = ?").bind(payload.sub).first();
  return user && !user.banned ? user : null;
}
async function hashPassword(password, saltBytes=crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({name:"PBKDF2",salt:saltBytes,iterations:210000,hash:"SHA-256"}, key, 256);
  return "pbkdf2$210000$" + b64url(saltBytes) + "$" + b64url(new Uint8Array(bits));
}
async function verifyPassword(password, stored) {
  const [scheme, iterations, salt, expected] = String(stored||"").split("$");
  if (scheme !== "pbkdf2" || iterations !== "210000" || !salt || !expected) return false;
  try {
    const actual = await hashPassword(password, fromB64url(salt));
    return constantTimeEqual(fromB64url(actual.split("$")[3]), fromB64url(expected));
  } catch { return false; }
}
function constantTimeEqual(a,b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i=0;i<a.length;i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
function safeUser(user) {
  return {id:user.id, username:user.username, role:user.role, banned:!!user.banned};
}
function cors(request, env) {
  const origin = request.headers.get("origin") || "";
  const allowed = (env.FRONTEND_ORIGINS || "https://nr9853007-spec.github.io").split(",").map(x=>x.trim()).filter(Boolean);
  const headers = { "vary":"Origin", "access-control-allow-methods":"GET,POST,PATCH,DELETE,OPTIONS", "access-control-allow-headers":"Content-Type, Authorization", "access-control-max-age":"86400" };
  if (allowed.includes(origin)) headers["access-control-allow-origin"] = origin;
  return {origin, allowed:allowed.includes(origin), headers};
}
async function rateLimit(env, key, limit, windowSeconds) {
  const bucket = Math.floor(Date.now()/1000/windowSeconds);
  const id = key + ":" + bucket;
  const row = await env.DB.prepare("INSERT INTO rate_limits (id, hits, expires_at) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET hits=hits+1 RETURNING hits").bind(id, Date.now()+windowSeconds*1000).first();
  return (row?.hits || 1) <= limit;
}
async function ensureAdmin(env) {
  if (!env.ADMIN_PASSWORD || !env.ADMIN_USERNAME) return;
  const username = String(env.ADMIN_USERNAME).trim();
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username) || String(env.ADMIN_PASSWORD).length < 12) throw new Error("Admin setup requires a valid ADMIN_USERNAME and an ADMIN_PASSWORD of at least 12 characters.");
  const found = await env.DB.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE").bind(username).first();
  if (!found) {
    const id = crypto.randomUUID();
    const hash = await hashPassword(env.ADMIN_PASSWORD);
    await env.DB.prepare("INSERT OR IGNORE INTO users (id,username,password_hash,role,banned) VALUES (?,?,?,'admin',0)").bind(id,username,hash).run();
  }
}
function apiError(error) {
  console.error("API error", error);
  return json({error:"Внутренняя ошибка сервера. Попробуй позже."},500);
}
async function handle(request, env) {
  const {origin, allowed, headers} = cors(request, env);
  if (request.method === "OPTIONS") {
    if (!allowed) return new Response(null,{status:403});
    return new Response(null,{status:204,headers});
  }
  if (origin && !allowed) return json({error:"Origin is not allowed."},403);
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/,"") || "/";
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const respond = (data,status=200)=>json(data,status,headers);
  const body = async()=>request.json().catch(()=>({}));
  if (!env.DB || !env.SESSION_SECRET) return respond({error:"Сервис ещё не настроен: проверь привязку D1 и секрет SESSION_SECRET."},503);
  try {
    await ensureAdmin(env);
    if (path === "/api/health" && request.method === "GET") return respond({ok:true,database:"cloudflare-d1"});
    if (path === "/api/register" && request.method === "POST") {
      if (!(await rateLimit(env,"auth:"+ip,10,900))) return respond({error:"Слишком много попыток. Подожди 15 минут."},429);
      const data=await body(), username=String(data.username||"").trim(), password=String(data.password||"");
      if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return respond({error:"Логин: 3–20 символов, латинские буквы, цифры или _."},400);
      if (password.length<8 || password.length>128) return respond({error:"Пароль должен содержать от 8 до 128 символов."},400);
      if (env.ADMIN_USERNAME && username.toLowerCase()===env.ADMIN_USERNAME.toLowerCase()) return respond({error:"Этот логин зарезервирован."},409);
      const id=crypto.randomUUID(), passwordHash=await hashPassword(password);
      try { await env.DB.prepare("INSERT INTO users (id,username,password_hash,role,banned) VALUES (?,?,?,'user',0)").bind(id,username,passwordHash).run(); }
      catch { return respond({error:"Такой логин уже занят. Попробуй придумать другой."},409); }
      const user={id,username,role:"user",banned:0};
      return respond({user:safeUser(user),token:await tokenFor(user,env,data.rememberDevice===true?30:7)},201);
    }
    if (path === "/api/login" && request.method === "POST") {
      if (!(await rateLimit(env,"auth:"+ip,10,900))) return respond({error:"Слишком много попыток. Подожди 15 минут."},429);
      const data=await body(), username=String(data.username||"").trim(), password=String(data.password||"");
      const user=await env.DB.prepare("SELECT id,username,password_hash,role,banned,created_at FROM users WHERE username = ? COLLATE NOCASE").bind(username).first();
      if (!user || !(await verifyPassword(password,user.password_hash))) return respond({error:"Неверный логин или пароль."},401);
      if (user.banned) return respond({error:"Этот аккаунт заблокирован."},403);
      return respond({user:safeUser(user),token:await tokenFor(user,env,data.rememberDevice===true?30:7)});
    }
    if (path === "/api/logout" && request.method === "POST") return respond({ok:true});
    const user = await readUser(request,env);
    if (path === "/api/me" && request.method === "GET") return user ? respond({user:safeUser(user)}) : respond({error:"Сначала войди в аккаунт."},401);
    if (path === "/api/game-ratings" && request.method === "GET") {
      const rows=await env.DB.prepare("SELECT gr.game_id,gr.rating,u.username FROM game_ratings gr JOIN users u ON u.id=gr.user_id WHERE u.banned=0 ORDER BY gr.created_at DESC LIMIT 1000").all();
      const grouped={};
      for(const row of rows.results){const item=grouped[row.game_id]||(grouped[row.game_id]={game_id:row.game_id,total:0,count:0,players:[]});item.total+=row.rating;item.count++;item.players.push({username:row.username,rating:row.rating});}
      return respond({ratings:Object.values(grouped).map(x=>({...x,average:Number((x.total/x.count).toFixed(1))}))});
    }
    if (path === "/api/reviews" && request.method === "GET") {
      const rows=await env.DB.prepare("SELECT r.id,r.rating,r.body,r.created_at,u.username FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.status='approved' AND u.banned=0 ORDER BY r.id DESC LIMIT 100").all();
      return respond({reviews:rows.results});
    }
    if (!user) return respond({error:"Сначала войди в аккаунт."},401);
    if (!(await rateLimit(env,"write:"+user.id,30,3600)) && request.method!=="GET") return respond({error:"Слишком много запросов. Попробуй позже."},429);
    if (path === "/api/game-ratings" && request.method === "POST") {
      const data=await body(),gameId=String(data.gameId||""),rating=Number(data.rating);
      if(!RATED_GAMES.has(gameId)||!Number.isInteger(rating)||rating<1||rating>5)return respond({error:"Выбери игру и оценку от 1 до 5."},400);
      await env.DB.prepare("INSERT INTO game_ratings (user_id,game_id,rating) VALUES (?,?,?) ON CONFLICT(user_id,game_id) DO UPDATE SET rating=excluded.rating,created_at=CURRENT_TIMESTAMP").bind(user.id,gameId,rating).run();
      return respond({ok:true,message:"Оценка сохранена."},201);
    }
    if (path === "/api/reviews" && request.method === "POST") {
      const data=await body(),text=String(data.body||"").trim(),rating=Number(data.rating);
      if(!Number.isInteger(rating)||rating<1||rating>5||text.length<8||text.length>500)return respond({error:"Проверь оценку и текст отзыва (8–500 символов)."},400);
      await env.DB.prepare("INSERT INTO reviews (user_id,rating,body,status) VALUES (?,?,?,'pending')").bind(user.id,rating,text).run();
      return respond({status:"pending",message:"Отзыв отправлен на проверку администратору."},201);
    }
    if (path === "/api/tickets" && request.method === "POST") {
      const data=await body(),place=String(data.place||"").trim(),contact=String(data.contact||"").trim(),details=String(data.details||"").trim();
      if(place.length<2||place.length>100||contact.length<2||contact.length>80||details.length<10||details.length>1000)return respond({error:"Заполни все поля. Описание — от 10 до 1000 символов."},400);
      const result=await env.DB.prepare("INSERT INTO tickets (user_id,place,contact,details,status,reply) VALUES (?,?,?,?,'pending','')").bind(user.id,place,contact,details).run();
      return respond({id:result.meta.last_row_id,status:"pending",message:"Заявка сохранена. Её рассмотрит поддержка."},201);
    }
    if (path === "/api/my/tickets" && request.method === "GET") {
      const rows=await env.DB.prepare("SELECT id,place,contact,details,status,reply,created_at,updated_at FROM tickets WHERE user_id=? ORDER BY id DESC").bind(user.id).all();
      return respond({tickets:rows.results});
    }
    if (path === "/api/my/reviews" && request.method === "GET") {
      const rows=await env.DB.prepare("SELECT id,rating,body,status,created_at FROM reviews WHERE user_id=? ORDER BY id DESC").bind(user.id).all();
      return respond({reviews:rows.results});
    }
    if (path.startsWith("/api/admin/")) {
      if(user.role!=="admin")return respond({error:"Недостаточно прав."},403);
      if(path==="/api/admin/overview" && request.method==="GET"){
        const [users,reviews,tickets]=await Promise.all([
          env.DB.prepare("SELECT id,username,role,banned,created_at FROM users ORDER BY created_at DESC").all(),
          env.DB.prepare("SELECT r.id,r.rating,r.body,r.status,r.created_at,u.username FROM reviews r JOIN users u ON u.id=r.user_id ORDER BY r.id DESC").all(),
          env.DB.prepare("SELECT t.id,t.place,t.contact,t.details,t.status,t.reply,t.created_at,u.username FROM tickets t JOIN users u ON u.id=t.user_id ORDER BY t.id DESC").all()
        ]);
        return respond({users:users.results,reviews:reviews.results,tickets:tickets.results});
      }
      let match=path.match(/^\/api\/admin\/reviews\/(\d+)$/);
      if(match && request.method==="PATCH"){
        const status=String((await body()).status||"");
        if(!["approved","rejected"].includes(status))return respond({error:"Некорректный статус."},400);
        await env.DB.prepare("UPDATE reviews SET status=? WHERE id=?").bind(status,Number(match[1])).run();return respond({ok:true});
      }
      if(match && request.method==="DELETE"){await env.DB.prepare("DELETE FROM reviews WHERE id=?").bind(Number(match[1])).run();return respond({ok:true});}
      match=path.match(/^\/api\/admin\/users\/([0-9a-f-]+)\/ban$/i);
      if(match && request.method==="PATCH"){
        const banned=(await body()).banned===true,id=match[1];
        if(id===user.id)return respond({error:"Нельзя заблокировать собственный аккаунт."},400);
        const target=await env.DB.prepare("SELECT role FROM users WHERE id=?").bind(id).first();
        if(!target||target.role==="admin")return respond({error:"Игрок не найден или это администратор."},404);
        await env.DB.prepare("UPDATE users SET banned=? WHERE id=?").bind(banned?1:0,id).run();return respond({ok:true});
      }
      match=path.match(/^\/api\/admin\/tickets\/(\d+)$/);
      if(match && request.method==="PATCH"){
        const data=await body(),status=String(data.status||""),reply=String(data.reply||"").trim();
        if(!["pending","accepted","rejected","answered"].includes(status)||reply.length>1000)return respond({error:"Проверь статус и ответ."},400);
        await env.DB.prepare("UPDATE tickets SET status=?,reply=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(status,reply,Number(match[1])).run();return respond({ok:true});
      }
    }
    return respond({error:"Маршрут не найден."},404);
  } catch(error) { return apiError(error); }
}
export default { fetch(request,env) { return handle(request,env); } };
