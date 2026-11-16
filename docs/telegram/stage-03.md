# Stage 03 — финансовый домен

Подэтап T-03.1A подготовил additive migration `20261116072255_telegram_finance_schema.sql`. Подэтап T-03.1B добавляет только чистые server-only типы и validators в `src/server/telegram/finance/domain.ts`. Поля совпадают с фактической SQL-схемой. Серверные модели содержат владельца, UUID, version и timestamps. Client mutation inputs исключают владельца и неизвестные поля. Trusted ownerId передаётся через серверный context, принадлежность связанных счетов и категорий проверяется перед принятием операции.

Деньги принимаются исключительно строками. Промежуточное представление — BigInt в единицах 1/10000. Строки ограничены 16 цифрами целой части и 4 дробными, включая ведущие нули во входной длине. Запятая допускается как единственный десятичный разделитель. Ведущие нули нормализуются, отрицательный ноль становится 0.0000. Суммирование и сравнение выполняются без Number. Итог суммы проверяется на диапазон numeric(20,4).

Currency проверяется как формат трёх латинских букв и приводится к uppercase. Проверка существования ISO 4217 кода здесь не выполняется. Имя ограничено 100 Unicode code points согласно SQL char_length. Icon/color допускают nullable text без придуманной SQL-ограниченности. На границе мутации description ограничен 4000 code points, хотя SQL text этого ограничения не имеет. occurred_at принимается как ISO timestamp с Z либо явным offset и нормализуется в UTC, календарные rollover-даты отклоняются.

MVP принимает одну out часть расхода, одну in часть дохода и две разнонаправленные части перевода. Проверяются уникальные sort_order, UUID, активность счетов, tenant и соответствие currency счёту. Для перевода нужны разные счета, отсутствие категории и равные суммы при одинаковых валютах. Для разных валют суммы указываются явно. Уникальность категорий и client_mutation_id остаётся ответственностью БД.

Самопроверка охватывает три риска — незаметное округление, подмена владельца и неверное движение перевода. Тесты проверяют точные decimal преобразования и overflow, owner injection и чужие сущности, направления частей и суммы перевода. SQL, API и UI в T-03.1B не изменяются.

Проверки T-03.1B — 44 targeted domain tests, существующие Telegram tests, полный unit suite, typecheck, lint, production build и diff check. Фактические результаты приведены в отчёте подэтапа. E2E и iOS в этом подэтапе не запускаются. Rollback кода — revert commit подэтапа; пользовательские данные и схема не меняются.


## T-03.2A — серверные web-сессии

Миграция `20261116073524_telegram_web_sessions.sql` добавляет telegram_web_sessions и три service-role-only SECURITY DEFINER RPC с фиксированным search_path. Создание сериализовано по Telegram user ID и атомарно выполняет upsert пользователя, starter categories, отзыв прежней cookie того же владельца и ограничение пяти активных сессий. Шестая сессия отзывает старейшую. Профиль хранится только в минимальном виде first_name/username в сессии, полный initData не сохраняется.

Opaque token создаётся из 32 random bytes и отправляется только в HttpOnly cookie lavi_tg_session. В БД поступает SHA-256 hash. Срок 12 часов проверяется в SQL и server-only helper requireTelegramSession. Cookie имеет Path=/, SameSite=Lax, Max-Age=43200 и Secure при NODE_ENV=production. В тестах допускается NODE_ENV=test для локального HTTP.

POST session теперь принимает JSON с единственным initData. HMAC/600 секунд проверяются до DB. GET проверяет cookie/hash/expiry/revoke, DELETE идемпотентно отзывает текущий hash и очищает cookie. Все ответы no-store. Origin мутаций сопоставляется с TELEGRAM_MINI_APP_URL и доверенными Vercel environment URLs; Host и forwarded headers не используются как allowlist. На localhost есть явно ограниченный development path.

Страница сохраняет SDK/theme/safe-area и сначала пробует GET, затем при 401 делает POST JSON. Browser E2E fixture обновлён под новый ответ, сами E2E по условиям подэтапа не запускались.

Проверки — 8 новых session tests, 29 существующих Telegram tests, 6 структурных finance migration tests в полном suite; полный suite 383 passed. Typecheck/lint/build/diff check PASS. Исполняемая SQL-проверка tests/telegramWebSession.database.cjs использует внешний временный PGlite 0.3.14 через NODE_PATH, без добавления dependency в проект. Она проверила исполнение миграций, cap/rotation/revoke/rollback, seed idempotency и отказ anon/authenticated. Команда воспроизведения после установки PGlite в отдельный временный каталог — NODE_PATH=<temporary-prefix>/node_modules node tests/telegramWebSession.database.cjs. PGlite использует одно подключение, параллельные hosted-сессии Supabase здесь не проверялись.

Для будущего release миграции finance и sessions должны быть применены по порядку до активации кода. Rollback — вернуть deployment на предыдущий проверенный код; сессии и migration history сохранять. В этом подэтапе миграции выполнялись только в локальной in-memory БД, удалённые базы и Production не менялись.

## T-03.2B — Finance CRUD API

Причина изменения: схема, validators и web-session уже существовали, но Mini App ещё не имел серверных финансовых endpoints. Добавлены bootstrap, accounts, categories, operations и analytics под `/api/telegram/mini-app/`. Accounts/categories поддерживают GET/POST и PATCH/DELETE по UUID; operations — GET/POST и DELETE по UUID. UI не менялся.

Каждый endpoint вызывает `requireTelegramSession`; owner берётся только из проверенной сессии. Все SQL-запросы идут через server-only repository в отдельную ingestion configuration. Client owner-поля и неизвестные поля отклоняются, включая поля частей при повторном запросе операции. Мутации используют существующую Origin allowlist, JSON-only и лимит 16 KiB. Все ответы no-store; SQL и ключи в ошибки не включаются. DB rows преобразуются в whitelist JSON внутри RPC, без telegram_user_id и служебных полей.

Additive migration `20261116074612_telegram_finance_rpc.sql` добавляет nullable client_mutation_id для accounts/categories, tenant-scoped unique indexes и service-role-only функции `telegram_finance_operation_json`, `telegram_finance_read`, `telegram_finance_mutate`. Функции SECURITY DEFINER имеют фиксированный search_path; EXECUTE отозван у PUBLIC/anon/authenticated. Существующие ENABLE/FORCE RLS и запреты прямого клиентского доступа сохраняются. Migration history контролирует однократное применение: весь файл транзакционный, повторное применение вне migration runner не предусмотрено. Удалённо миграция не применялась.

`telegram_finance_mutate` сериализует мутации одного владельца через transaction advisory lock. Создание операции и частей атомарно, SQL повторно проверяет ownership, живые/активные счета, категорию, валюты, направления, количество частей и суммы. Повтор UUID client_mutation_id возвращает исходную сущность (даже после soft delete) и не применяет запрос заново; изменённый payload с тем же UUID не заменяет исходную операцию. PATCH accounts/categories требует string version, выполняет атомарную проверку и increment; stale version даёт 409. DELETE имеет optional string version и идемпотентен. Физические удаления отсутствуют. Смена валюты счёта или kind категории с историей запрещена, чтобы не переинтерпретировать старые движения. Клиент не задаёт is_system/seed_key; редактирование обычных полей starter category не меняет её системные признаки.

Баланс = opening_balance + входящие parts − исходящие parts не удалённых операций. Денежные значения SQL numeric(20,4) и суммы возвращаются строками; группировка total_balance использует BigInt без float. Переводы не входят в income/expense. Analytics группируется по валютам и категориям, исключает soft-deleted операции; текущий месяц и date-only границы определены в UTC. Диапазон не более 366 дней. История сортируется occurred_at DESC, id DESC, page_size по умолчанию 20, максимум 100; cursor содержит только дату/UUID, любой cursor по-прежнему ограничен owner в SQL. Bootstrap возвращает безопасный профиль сессии, активные счета, категории, последние 20 операций и аналитику месяца.

За пределами MVP: PATCH операции, split-ввод, FX-конвертация аналитики, синхронизация с основной FinOK, UI и удалённый rollout. Разные валюты перевода задаются явными суммами. Архитектура operation parts сохранена для будущего split.

Проверки: 12 новых TypeScript API tests PASS; полный unit suite 395/395 PASS, 0 skipped; существующие Telegram tests 29/29 PASS. Исполняемый `tests/telegramFinanceApi.database.cjs` проверил реальную миграцию/RPC вместе с API: tenant isolation, CRUD, mutation replay, stale version, soft delete с сохранением истории, точные balances, валюты, текущий месяц, фильтры/pagination, rollback при принудительной ошибке INSERT part, direct RPC validation и grants/RLS/FORCE RLS. Существующая SQL session regression также PASS. PGlite 0.3.14 подключён из внешнего временного каталога, package.json/lockfile не менялись. Hosted Supabase и конкурентные сетевые подключения не проверялись; локальный PGlite использует одно подключение.

Воспроизведение SQL/API проверки после компиляции TypeScript tests: `NODE_PATH=<temporary-prefix>/node_modules node --conditions=react-server tests/telegramFinanceApi.database.cjs`. Все тестовые данные находятся только в отдельной in-memory БД, которая закрывается по завершении.

Self-review проверил три способа ошибки: подмена owner/cursor не открывает чужие сущности; ошибка вставки части не оставляет operation; дробные суммы и разные валюты не округляются и не складываются в общее число. Typecheck, lint, production build и diff check PASS. Browser E2E и iOS не запускались по границам подэтапа.

Rollback кода — revert commit API. Перед будущим deployment сначала применить migrations в порядке history к отдельной Telegram-базе с backup/restore-планом. При откате кода сохранить additive schema/history и финансовые записи; не делать destructive down migration. В этом подэтапе базы, Production, Vercel environment и Telegram не изменялись; PR не создаётся.
