(() => {
  "use strict";
  const API_BASE = "https://REPLACE-WITH-WORKER-URL.workers.dev";
  const SESSION_KEY = "n1kmel_api_token";
  const REMEMBER_KEY = "n1kmel_api_token_remembered";
  const getToken = () => {
    try { return sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(REMEMBER_KEY) || ""; } catch { return ""; }
  };
  const setToken = (token, remember) => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(REMEMBER_KEY);
      (remember ? localStorage : sessionStorage).setItem(remember ? REMEMBER_KEY : SESSION_KEY, token);
    } catch {}
  };
  const clearToken = () => {
    try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(REMEMBER_KEY); } catch {}
  };
  async function request(url, options={}) {
    const path = url.startsWith("/api") ? url : "/api" + url;
    const headers = new Headers(options.headers || {});
    if (options.body && !headers.has("Content-Type")) headers.set("Content-Type","application/json");
    const token = getToken();
    if (token) headers.set("Authorization","Bearer " + token);
    let response;
    try {
      response = await fetch(API_BASE + path, {...options, headers, mode:"cors", credentials:"omit"});
    } catch {
      throw new Error("Сервер аккаунтов недоступен. Проверь адрес Cloudflare Worker в api-client.js.");
    }
    const data = await response.json().catch(()=>({}));
    if (!response.ok) {
      if (response.status === 401) clearToken();
      throw new Error(data.error || "Ошибка запроса (" + response.status + ").");
    }
    let remember = false;
    try { remember = !!(options.body && JSON.parse(options.body).rememberDevice); } catch {}
    if (data.token) setToken(data.token, remember);
    if (path === "/api/logout") clearToken();
    return data;
  }
  window.HUB_API = { request, clearToken, getToken };
})();