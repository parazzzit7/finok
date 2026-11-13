# Stage 01 — webhook и /start

Исходный commit `b6426a0313e66bf531779efb6ea15d8936c4f401`. Ветка `agent/telegram-stage-01-foundation`, PR направляется в main как Draft.

Реализованы `POST /api/telegram/webhook` и `GET /api/telegram/health`, server-only конфигурация, небольшой Bot API adapter и PostgREST store. Основная финансовая база, UI и iOS остаются вне scope. Webhook проверяет secret через timingSafeEqual SHA-256 digests, JSON Content-Type, потоковый лимит 64 KiB и минимальную структуру update. Лимит выбран для текстового webhook, raw media bytes Telegram здесь не присылает.

Миграция `supabase/telegram-ingestion/migrations/202611130001_foundation.sql` создаёт telegram_users, telegram_updates, telegram_sessions, telegram_drafts, telegram_outbox и три атомарных RPC. Она обёрнута в транзакцию, использует IF NOT EXISTS/CREATE OR REPLACE и предназначена исключительно для отдельного нового проекта. Применение и повторное применение на живом PostgreSQL ещё не проверены. PostgreSQL/docker/Supabase CLI в рабочем окружении отсутствуют. Основная БД не использовалась как замена.

## Проверки

- `npm run test:telegram` — 15 targeted tests PASS, реальные Telegram API и БД заменены fake adapter/store. Дополнительно проверен настоящий PostgREST adapter с mock transport.
- `npm run typecheck`, `npm run lint`, `git diff --check` — PASS.
- `npm run build` — PASS без Telegram production secrets и внешних запросов к Telegram.
- Локальный production-server API smoke — health 200/not_ready, POST webhook без secret и с неверным secret 401, GET webhook 405, главная/manifest/service worker 200.
- Полный E2E и iOS builds не запускались согласно scope.

`server-only@0.0.1` добавлен как минимальный Next.js compile-time барьер для секретных модулей. Node test runner использует react-server condition для этих модулей. Версии остальных dependencies сохранены. Начальный typecheck выявил требование NODE_ENV в augmented ProcessEnv от Next.js, вход конфигурации исправлен на readonly dictionary, повторные проверки прошли.

## Self-review

Проверены три способа ошибиться. При повторе/concurrent update fake-store тест подтверждает единственный outbox/send, SQL обеспечивает транзакционную сериализацию. При потере ответа Telegram запись сохраняется для сверки, автоматический retry отключён из-за риска повторной доставки. При ошибочной основной Supabase URL конфигурация отклоняет совпадение с основной средой, отдельный ingestion store использует только dedicated переменные. Тестовые фикстуры содержат синтетические IDs без финансовых записей.

Ограничения DB integration остаются явными. Fake-store тест не доказывает выполнение SQL на Supabase. Нужны проверка миграции дважды, grants/RLS и конкурентный RPC на новом проекте перед live activation. Нужен отдельный recovery worker для автоматической доставки pending после прерывания процесса. Callback help отправляет краткое дополнительное сообщение, acknowledgement callback spinner пока не реализован.

## Одна ручная процедура активации инфраструктуры

Подключите Supabase plugin в Codex. После этого поручите агенту определить регион существующего FinOK-проекта, проверить free quota, создать отдельный `finok-telegram-ingestion`, применить и повторно проверить указанную миграцию и безопасно настроить шесть переменных из `.env.example` через secret manager/Vercel. Секреты в чат не передаются. Если Bot token ещё отсутствует, его получает владелец непосредственно в Telegram и сохраняет в secret manager. Регистрация живого webhook и Production release требуют следующего явного разрешения.

## Rollback

Оставить PR Draft либо revert commits ветки. Живой webhook не зарегистрирован. При будущем тестовом применении новой схемы остановить ingestion и сохранить backup нового проекта, отдельный проект не удалять автоматически. Основная БД и финансовые данные не затронуты.
