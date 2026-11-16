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
