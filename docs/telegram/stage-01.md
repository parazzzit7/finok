# Stage 01 — webhook и /start

Исходный commit `b6426a0313e66bf531779efb6ea15d8936c4f401`. Ветка `agent/telegram-stage-01-foundation`, PR направляется в main как Draft.

Реализованы `POST /api/telegram/webhook` и `GET /api/telegram/health`, server-only конфигурация, небольшой Bot API adapter и PostgREST store. Основная финансовая база, UI и iOS остаются вне scope. Webhook проверяет secret через timingSafeEqual SHA-256 digests, JSON Content-Type, потоковый лимит 64 KiB и минимальную структуру update. Лимит выбран для текстового webhook, raw media bytes Telegram здесь не присылает.

Миграция `supabase/telegram-ingestion/migrations/202611130001_foundation.sql` создаёт telegram_users, telegram_updates, telegram_sessions, telegram_drafts, telegram_outbox и три атомарных RPC. Она обёрнута в транзакцию, использует IF NOT EXISTS/CREATE OR REPLACE и предназначена исключительно для отдельного нового проекта. По сведениям владельца для Prompt №3.2 отдельный проект `finok-telegram-ingestion` создан, reference `kynrprensefwamxjldoy`, регион `eu-west-1`. Foundation-миграция применена и проверена, concurrency/deduplication RPC проверены, синтетические данные удалены. В рамках кодовой задачи №3.2 удалённые DB-проверки повторно не выполнялись.

## Проверки

- `npm run test:telegram` — 22 targeted tests PASS, реальные Telegram API и БД заменены fake adapter/store. Дополнительно проверен настоящий PostgREST adapter с mock transport.
- `npm run typecheck`, `npm run lint`, `git diff --check` — PASS.
- `npm run build` — PASS без Telegram production secrets и внешних запросов к Telegram.
- Локальный production-server API smoke — health 200/not_ready, POST webhook без secret и с неверным secret 401, GET webhook 405, главная/manifest/service worker 200.
- Полный E2E и iOS builds не запускались согласно scope.

`server-only@0.0.1` добавлен как минимальный Next.js compile-time барьер для секретных модулей. Node test runner использует react-server condition для этих модулей. Версии остальных dependencies сохранены. Начальный typecheck выявил требование NODE_ENV в augmented ProcessEnv от Next.js, вход конфигурации исправлен на readonly dictionary, повторные проверки прошли.

## Self-review

Проверены три способа ошибиться. При повторе/concurrent update fake-store тест подтверждает единственный outbox/send, SQL обеспечивает транзакционную сериализацию. При потере ответа Telegram запись сохраняется для сверки, автоматический retry отключён из-за риска повторной доставки. При ошибочной основной Supabase URL конфигурация отклоняет совпадение с основной средой, отдельный ingestion store использует только dedicated переменные. Тестовые фикстуры содержат синтетические IDs без финансовых записей.

Локальные fake-store тесты проверяют код. Сведения о выполнении foundation-миграции и реальных DB-проверках предоставлены владельцем отдельно. Нужен отдельный recovery worker для автоматической доставки pending после прерывания процесса. Callback help отправляет краткое дополнительное сообщение, acknowledgement callback spinner пока не реализован.

## Prompt №3.2 — независимый database health

Причина ошибки — health вызывал общий telegramConfig до DB probe. Выделен ingestionConfig с общей проверкой HTTPS URL и запретом повторного использования основной БД. Health проверяет DB независимо от Telegram. Успешная связь обозначается прежним значением connection=ok, общий status остаётся not_ready до полной корректной конфигурации Telegram. При false/исключении DB probe connection=unavailable. URL и секреты в ответ не включаются.

Добавлены семь regression tests, покрывающих пять требуемых состояний, повторное использование основной БД и некорректную Telegram-конфигурацию. Assertions проверяют реальное число вызовов probe и независимые статусы, чтобы поймать исходную регрессию.

Новая миграция `202611130002_telegram_updates_user_index.sql` добавляет IF NOT EXISTS индекс telegram_updates_user для FK telegram_updates.telegram_user_id. Она подготовлена для отдельного применения. Уже применённая foundation-миграция сохранена побайтно.

При self-review проверены три риска — отсутствие Telegram снова блокирует DB probe, исключение probe раскрывает секрет либо превращается в not_configured, выделение конфигурации теряет защиту основной БД. Эти случаи покрыты targeted tests.

Vercel secrets и live webhook пока ожидают отдельной настройки. Действия с Vercel environment и удалёнными миграциями в Prompt №3.2 не выполнялись.

## Rollback

Оставить PR Draft либо revert commits ветки. Живой webhook не зарегистрирован. При будущем тестовом применении новой схемы остановить ingestion и сохранить backup нового проекта, отдельный проект не удалять автоматически. Основная БД и финансовые данные не затронуты.
