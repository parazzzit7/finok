# Stage 05 — текстовые операции Lavi

T-05.1 подготовил parser/drafts от main f055409a64b366125be419d113bc798b626de7a2. T-05.2 подключает их к webhook в ветке agent/telegram-stage-05-text-operations и Draft PR №11.

## Сообщения и parser

Webhook проверяет secret до storage. /start и существующий finok_help callback сохраняют прежний путь ingestion/outbox и Mini App button. Текстовые финансовые действия принимаются только из обычных private message updates от пользователя. Group/channel/bot/edited/media/service/unknown content исключается. Callback help сохраняется, финансовые callbacks не добавляются. Неизвестные slash-команды получают помощь. Затем точные нормализованные Подтвердить/Отменить/Изменить маршрутизируются отдельно, остальные сообщения проходят parser. «Подтвердить покупку 500» не становится подтверждением.

Parser детерминированный, server-only, без I/O. Использует positiveMoney, normalizeCurrency и validateCreateOperation общего Telegram finance domain. Основной FinOK chat/split/corrections/batch parser не меняется. Счета и категории загружаются общим finance RPC layer только по owner проверенного update. Индикаторы владельца и UUID из текста отвергаются. Точное normalized имя имеет приоритет над ограниченными aliases, archived/deleted/foreign сущности исключаются. При нескольких счетах предлагаются до 10 имён без UUID. Неизвестные счета открывают Mini App для настройки. Fallback категории возможен только на системную Другое нужного kind.

Фразы — Кофе 350, Продукты 1 250 с Тинькофф, Продукты 1250,50 с наличных, Зарплата 80000 на Сбер, Перевёл 5000 с Тинькофф на Наличные, Перевод 100 USD с Долларовой карты на Наличные 9200 RUB. Применимость зависит от реальных owner accounts/categories. Явная пользовательская категория приоритетнее aliases кофе/кафе, магазин/продукты, такси/транспорт, зарплата. Поддержаны целые, группы пробелов по три цифры, точка/запятая до 4 знаков, ₽ и трёхбуквенная currency. Exponents, zero/negative и overflow отвергаются. Деньги проходят decimal strings/BigInt, Number используется только для идентификаторов/времени. Разные валюты перевода требуют двух явных сумм, общий domain validator проверяет направление, разные счета и равенство сумм одной валюты.

Источник времени — message.date проверенного update, converted to ISO UTC. Для сегодня/вчера wire задаёт фиксированный UTC+03:00. Telegram не передаёт пользовательскую timezone, setting ещё нет. DST-aware named zones, явные сложные календарные даты, batch, split, компенсации, OCR/voice/AI остаются за пределами MVP. Максимальная длина текста 1000 символов. Raw message отдельно не хранится, preview/input сохраняют нормализованные значения и метку операции. Все bot replies plain text, parse_mode отсутствует, HTML/Markdown символы буквальные. Ошибки статические, текст/токены/SQL/stack не логируются.

## Миграции и транзакции

Подготовлены последовательные additive migrations, обе пока не применялись удалённо.

- 20261116141936_telegram_operation_drafts.sql из T-05.1 добавляет source metadata, parser version, terminal timestamps, один awaiting draft на owner, unique update и TTL 30 минут. Опубликованный файл сохранён без изменений.
- 20261120072942_telegram_text_confirmation.sql создана штатной CLI migration new. Добавляет tenant-aware operation_id FK RESTRICT, unique receipt, CHECK confirmed ↔ operation_id и confirmed_at, индекс rate window и RPC confirmation/gate/replies/process. Новых таблиц нет.

RPC telegram_text_gate делает read-only duplicate/rate check до context reads. telegram_text_process сериализует owner и update через advisory locks и повторяет дедупликацию перед side effects. В одной транзакции выполняются user upsert, update registration, draft/action и все outbox inserts. При отказе транзакция откатывается целиком, webhook возвращает безопасный retryable 503. Персональный текст входящего сообщения не передаётся SQL, передаётся нормализованный результат parser/ответ.

При новом parsed сообщении process вызывает существующий draft RPC. Повтор update сохраняет draft/mutation ID. Новый draft supersede старый, out-of-order delivery не вытесняет более новый. До confirmation finance operation/parts отсутствуют.

telegram_confirm_draft получает owner/id, advisory lock и FOR UPDATE, проверяет terminal state/expiry, whitelist сохранённого input, стабильный mutation ID. Затем вызывает существующий telegram_finance_mutate, который повторно проверяет tenant, account/category state/kind, currencies, positive amounts и parts. Operation/parts и confirmed draft с operation_id фиксируются одной транзакцией. Повтор confirmed возвращает существующий operation summary. Стороннее использование mutation ID отклоняется. CHECK запрещает старому generic transition ставить confirmed без receipt независимо от TypeScript. Ошибка INSERT части или receipt откатывает всю операцию. Ожидаемые validation errors в process изолированы subtransaction и превращаются в безопасный ответ, draft остаётся неподтверждённым. Неожиданная DB ошибка откатывает также update/outbox для Telegram retry.

Все новые функции SECURITY DEFINER имеют search_path pg_catalog,public, revoke EXECUTE от PUBLIC/anon/authenticated, grant только service_role. RLS/FORCE RLS drafts сохраняются, dynamic SQL отсутствует. Доступ идёт через отдельную ingestion configuration и Supabase RPC, внутренних HTTP вызовов своего API нет.

## Confirmation и доставка

Reply keyboard содержит Подтвердить, Изменить, Отменить. Cancel идемпотентно ставит cancelled, edit ставит superseded и просит новую полную фразу. Expired/cancelled/superseded и чужие drafts не подтверждаются. Краткий success summary формируется из сохранённой operation, включает реальные суммы/currencies/accounts/category. В текст не включаются owner ID, UUID и внутренние поля.

Telegram не объединяет ReplyKeyboardRemove и inline web_app markup. Поэтому terminal response состоит из двух outbox items — summary с remove_keyboard, затем «Открыть Lavi» web_app. Они доставляются последовательно. При неуспехе первого send следующие остаются pending, чтобы кнопка открытия не опередила удаление keyboard. claim атомарно переводит pending→sending. finish учитывает весь набор outbox данного update. Send failure сохраняется как failed с фиксированным кодом и не откатывает финансовую operation. Повтор update восстанавливает pending replies, кроме случая активной sending/failed доставки. Автоматический worker повторов failed/stuck sending остаётся отдельной эксплуатационной задачей. Retry внешней Telegram доставки может дать повтор сообщения при неизвестном результате сети, financial idempotency сохраняется.

Persistent rate limit — 20 сообщений text flow за 60 секунд на owner по telegram_updates.received_at, с повторной проверкой под lock в process. In-memory counter не используется. Legacy /start сохраняет прежний ingestion path. Превышение лимита получает безопасный ответ, финансовые действия не выполняются. Network timeouts ограничены, maxDuration webhook увеличен до 30 секунд для bounded RPC/outbox calls.

## Проверки T-05.2

- Новые webhook routing/service tests — 12 passed.
- Parser/draft TS + webhook + Prompt №20 targeted — 61 passed, включая 41 T-05.1 parser test.
- Существующие Telegram tests — 29 passed.
- Полный unit suite — 456 passed, 0 failed/skipped.
- Typecheck, lint, production build, git diff --check — PASS.
- SQL/PGlite draft tests, complete webhook/SQL/outbox integration и существующая Finance API integration — PASS.

Integration исполнила все migration files в отдельной in-memory PostgreSQL. Проверены preview без operation, duplicate update, stable mutation ID, supersede, cancel/edit/expiry, реальные expense/income/RUB transfer/FX transfer, повтор и два одновременно отправленных confirmation requests с единственной operation, operation_id receipt, generic confirmation denied, tenant/category/deleted revalidation, реальный INSERT part failure rollback, send failure retention, pending reply recovery, rate limit, parser exception, grants. Изменено старое SQL ожидание T-05.1 generic confirm — теперь ожидается отказ БД, его заменяет проверка atomic confirm. Финансовые assertions сохранены.

PGlite 0.3.14 подключён из внешнего temporary prefix через NODE_PATH, dependencies/lockfile не менялись. Команда после npm test — NODE_PATH=<prefix>/node_modules node --conditions=react-server tests/telegramTextWebhook.database.cjs. Конкурентные JS submissions проходят реальный SQL, но PGlite использует одно подключение. Многосессионное ожидание PostgreSQL row/advisory locks требуется подтвердить hosted integration. Browser E2E и iOS не запускались по scope.

## Rollout и rollback

PR остаётся Draft. Следующий шаг — отдельно разрешённое применение обеих pending migrations к Telegram database и hosted verification, затем отдельный release. Код данного этапа проходит Preview build, но Preview build не доказывает live DB flow до применения migrations. Production, основная/Telegram Supabase, Vercel variables, webhook registration/allowed_updates и BotFather не изменялись.

Rollback кода — revert двух T-05.2 commits. Additive migrations/history и финансовые записи при будущем rollout сохраняются. Удалять операции, таблицы или schema history не требуется. Перед live rollout нужны backup/restore plan, hosted multi-session confirmation/rollback проверка и наблюдение доставки Telegram. Offset UTC+03:00 документирован до появления timezone setting.
