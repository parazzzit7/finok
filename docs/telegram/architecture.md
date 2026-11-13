# Telegram ingestion и источник истины FinOK

Основная база FinOK остаётся единственным будущим источником истины для пользователей FinOK, счетов, категорий, операций, остатков, FX, компенсаций, бюджетов, целей и инвестиций. Stage 01 её не изменяет.

Отдельный физический Supabase-проект `finok-telegram-ingestion` хранит Telegram IDs, метаданные updates, состояние диалога, неподтверждённые drafts и outbox. `finok_user_id` является только будущей ссылкой. Финансовые таблицы здесь отсутствуют. Будущие одноразовые токены привязки принадлежат ingestion-контруру, их реализация следует отдельным этапом.

```mermaid
flowchart LR
  Telegram -->|POST + secret| Webhook
  Webhook -->|atomic RPC| Ingestion[Separate Telegram ingestion DB]
  Ingestion --> Outbox
  Outbox -->|sendMessage| Telegram
  Future[Future confirmed command] -.-> API[Authorized FinOK API]
  API -.-> Main[Main FinOK DB — source of truth]
```

Webhook использует только `TELEGRAM_INGEST_*`. Конфигурация отклоняет совпадение URL или service-role key с доступной основной конфигурацией. Реальный отдельный project ID и регион необходимо сверить перед live activation. Идентичность проекта нельзя доказать одним названием переменной.

## Приём и доставка

`telegram_ingest` сериализует один update_id через transaction advisory lock и в одной транзакции регистрирует update, upsert пользователя и outbox с уникальным ключом. При ошибке транзакция целиком откатывается. Повтор update_id не вызывает отправку. Неподдерживаемые updates отмечаются ignored без raw payload. Поддерживаются private chats и команды `/start`, `/start@bot`, start payload до 64 ASCII символов, callback `finok_help`.

`telegram_claim` атомарно переводит pending в sending. После ответа Telegram `telegram_finish` сохраняет sent либо failed. Последовательная отправка ограничена timeout 4 секунды, отдельный DB RPC ограничен 2,5 секунды. Webhook имеет maxDuration 15 секунд.

Bot API не предоставляет idempotency key для sendMessage. Потеря ответа после фактической доставки неоднозначна. Outbox failed/sending сохраняется и автоматически не переотправляется при повторе update. Перед ручным retry оператор должен сверить доставку. После проверки в отдельной ingestion DB можно перевести конкретный failed item в pending и вызвать серверную `deliverOutbox`. При crash после ingest, до claim, запись останется pending. Постоянный worker/recovery scheduler и reconciliation неоднозначных доставок требуют отдельной задачи до эксплуатации под нагрузкой. Этот этап предоставляет сохранение и claim, а не автономную фоновую доставку.

## Безопасность и хранение

RLS включён на пяти таблицах, anon/authenticated лишены table privileges, публичные execute grants для RPC отозваны. Доступ разрешён service_role только с сервера. Raw message/start payload, имена, username и полный Telegram Update не сохраняются. Хранятся только минимальные Telegram IDs/language и заранее определённый исходящий текст. Health выполняет limit=0 и возвращает только безопасные состояния и SHA.

Черновики имеют expires_at, sessions поддерживают expires_at. Реальная очистка истёкших данных и политика удаления Telegram IDs должны быть согласованы до их будущего использования. Основной ledger в этот контур не входит.

Контракты сверены с [Telegram Bot API](https://core.telegram.org/bots/api#setwebhook).
