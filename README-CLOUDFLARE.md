# N1kmeL's Hub

Статический сайт публикуется через GitHub Pages. API аккаунтов, отзывы, оценки, обращения и админ-панель работают через Cloudflare Workers + Cloudflare D1.

## Первичная настройка Cloudflare

1. Создай D1 database с именем \`n1kmel-hub\`.
2. В Cloudflare Dashboard → Workers & Pages создай Worker \`n1kmel-hub-api\`.
3. Привяжи D1 database к Worker с binding name \`DB\`.
4. Выполни SQL из \`worker/schema.sql\` в D1 Console.
5. Добавь Worker secrets:
   - \`SESSION_SECRET\`: длинная случайная строка (не менее 32 случайных байт).
   - \`ADMIN_PASSWORD\`: новый пароль администратора (не менее 12 символов).
6. В Variables добавь \`ADMIN_USERNAME=N1kmeL\` и \`FRONTEND_ORIGINS=https://nr9853007-spec.github.io\`.
7. После публикации Worker скопируй его адрес вида \`https://n1kmel-hub-api.<account>.workers.dev\` в начало \`api-client.js\`, вместо \`https://REPLACE-WITH-WORKER-URL.workers.dev\`.
8. Закоммить и опубликуй изменения GitHub Pages.

## Разработка Worker

Установи Wrangler локально и укажи настоящий D1 database ID в \`wrangler.toml\`, затем выполни:

\`\`\`bash
npx wrangler d1 create n1kmel-hub
npx wrangler d1 execute n1kmel-hub --remote --file=worker/schema.sql
npx wrangler secret put SESSION_SECRET
npx wrangler secret put ADMIN_PASSWORD
npx wrangler deploy
\`\`\`

В \`wrangler.toml\` замени \`REPLACE_WITH_D1_DATABASE_ID\` на ID созданной базы. Не помещай секреты в GitHub.

## Безопасность

Пароли хешируются PBKDF2-HMAC-SHA256 с отдельной случайной солью. API принимает подписанный токен через Authorization header; по умолчанию он хранится в sessionStorage, а при выборе «Запомнить» — в localStorage. Не используй один пароль на разных сайтах. Защити frontend от XSS и не добавляй секреты в репозиторий.

Новая D1 база пуста: старые аккаунты, оценки, отзывы и обращения не переносятся.
