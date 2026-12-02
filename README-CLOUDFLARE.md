# N1kmeL's Hub — настройка Cloudflare

Сайт остаётся на GitHub Pages. API аккаунтов, отзывы, оценки, обращения и админ-панель работают через Cloudflare Workers + Cloudflare D1.

## 1. Создай базу D1

1. Открой Cloudflare Dashboard → **Storage & databases → D1 SQL Database**.
2. Создай базу с именем `n1kmel-hub`.
3. Скопируй Database ID и замени `REPLACE_WITH_D1_DATABASE_ID` в `wrangler.toml`.
4. Открой SQL Console базы и выполни весь файл `worker/schema.sql`.

## 2. Подключи Worker к GitHub

1. Открой Cloudflare Dashboard → **Workers & Pages**.
2. Создай Worker Build, подключи репозиторий `nr9853007-spec/Sim.-KEYBOARD` и выбери ветку `main` после принятия Pull Request.
3. Build command оставь пустой; deploy command укажи `npm run deploy:worker`.
4. Убедись, что конфигурация берётся из корневого `wrangler.toml`.
5. В настройках Worker открой **Bindings** и проверь, что D1 привязана с переменной `DB`.

Если подключаешь не через GitHub Builds, можно развернуть локально командами из раздела «Wrangler».

## 3. Добавь секреты Worker

В настройках Worker → **Settings → Variables and Secrets** добавь секреты:

- `SESSION_SECRET` — длинная случайная строка не менее 32 случайных байт.
- `ADMIN_PASSWORD` — новый пароль администратора длиной не менее 12 символов.

Переменные:

- `ADMIN_USERNAME` — `N1kmeL`.
- `FRONTEND_ORIGINS` — `https://nr9853007-spec.github.io`.

Не отправляй эти секреты в чат и не сохраняй их в GitHub. Администратор `N1kmeL` автоматически создаётся при первом обращении к Worker, если его ещё нет.

## 4. Подключи сайт к Worker

1. После публикации скопируй публичный адрес Worker, например `https://n1kmel-hub-api.<account>.workers.dev`.
2. В файле `api-client.js` замени `https://REPLACE-WITH-WORKER-URL.workers.dev` на настоящий адрес.
3. Опубликуй изменения GitHub Pages.
4. Открой адрес Worker с путём `/api/health`. Ответ должен содержать `"ok":true` и `"database":"cloudflare-d1"`.

## Wrangler (альтернативный способ публикации)

Если работаешь с компьютера, установи Node.js 20+, затем из корня репозитория:

```bash
npm install
npx wrangler d1 execute n1kmel-hub --remote --file=worker/schema.sql
npx wrangler secret put SESSION_SECRET
npx wrangler secret put ADMIN_PASSWORD
npm run deploy:worker
```

Базу и её ID всё равно нужно создать заранее, а секреты вводить непосредственно в терминале Cloudflare Wrangler. Не вставляй их в файлы проекта.

## Важные детали

- API использует подписанные bearer-токены, поэтому межсайтовые cookie не требуются.
- По умолчанию токен хранится в `sessionStorage`; если пользователь выбирает «Запомнить», токен сохраняется в `localStorage`.
- Пароли хешируются PBKDF2-HMAC-SHA256 с индивидуальной случайной солью.
- Новая D1 база пустая: старые аккаунты, отзывы, оценки и обращения не переносятся.
- Ветка `cloudflare-accounts` предназначена для проверки изменений перед объединением с `main`.
