# Watheeq Worker

هذا Worker مبني على Hono ويعرض `/api/health` و`/api/activate` و`/api/sync`، ويستخدم binding باسم `DB` لقاعدة Cloudflare D1.

## الربط والنشر

1. أنشئ قاعدة D1 باسم `watheeq` واحصل على `database_id`.
2. استبدل `REPLACE_WITH_CLOUDFLARE_D1_DATABASE_ID` في `wrangler.toml`.
3. نفّذ migrations عبر `wrangler d1 migrations apply watheeq --remote`.
4. انشر Worker عبر `wrangler deploy`، ثم عرّف `VITE_API_BASE_URL` للواجهة.

لا تُضع مفاتيح Cloudflare داخل ملفات الواجهة أو Git. حتى يتم توفير هذه القيم، تعمل الواجهة محلياً عبر Dexie وتحتفظ بكل عملية في طابور المزامنة.
