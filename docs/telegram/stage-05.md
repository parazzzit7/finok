# Stage 05.1 — text parser и operation drafts

Основа main f055409a64b366125be419d113bc798b626de7a2. Отдельная ветка agent/telegram-stage-05-text-operations. Детерминированный baseline подготавливает черновик и preview обычного сообщения. Live webhook подключается в следующем подэтапе. В этом подэтапе существующий handler остаётся прежним.

## Parser и домен

Чистый server-only parser не выполняет SQL. Он использует positiveMoney, normalizeCurrency и validateCreateOperation из Telegram finance domain. Основной chatOperationParser, split/corrections/batch и IndexedDB не импортируются. Их number-based extraction и широкая грамматика несовместимы с ограниченной Telegram MVP грамматикой и decimal strings. Сохранена существующая точная money model через BigInt, суммы никогда не преобразуются в Number.

Поддержаны Кофе 350, Продукты 1 250 с Тинькофф, Продукты 1250,50 с наличных, Зарплата 80000 на Сбер, Получил 5000 на Сбер, Доход 1200 на наличные, Перевёл 5000 с Тинькофф на Наличные и Перевод 100 USD с Долларовой карты на Наличные 9200 RUB. Распознавание зависит от реально существующих account/category records. Система возвращает parsed, needs_account, needs_category, ambiguous, unsupported, invalid_amount, invalid_currency, invalid_transfer или no_accounts.

Case-insensitive NFKC match имён имеет приоритет над ограниченными aliases. Алиасы счетов ограничены наличные/наличных/нал/наличка, тинькофф/тиньк/тбанк/т-банк, сбер/сбербанк, долларовая карта/долларовой карты. Сопоставление идёт только внутри активных non-deleted accounts владельца. Единственный счёт можно выбрать автоматически, при нескольких требуется имя. UUID из текста отвергаются. Категории фильтруются по owner/kind/deleted, точное пользовательское имя приоритетнее aliases кофе→кафе, магазин→продукты, такси→транспорт, зарплата. Fallback допустим только на системную категорию Другое подходящего типа. Поэтому стандартный income Другой доход не подменяет отсутствующую Другое, при необходимости возвращается needs_category.

Денежная грамматика допускает целые, пробелы по три цифры, один decimal separator, максимум 4 дробных знака, ₽/трёхбуквенный currency. Exponents, zero/negative/overflow и malformed grouping отвергаются. Валюта берётся со счёта либо сверяется с явной. Межвалютный перевод требует двух сумм, одинаковая валюта проверяется общим domain validator. Не создаются курсы/счета/категории.

Даты без префикса и сегодня используют переданный clock.now. Вчера означает предыдущий день в явно настроенном фиксированном UTC offset. Caller обязан передать доверенный utcOffsetMinutes, timezone пользователя Telegram сам не передаёт. Offset не угадывается. Preview показывает offset, occurred_at хранится ISO UTC. Явные календарные даты и DST-aware IANA timezone не включены в эту ограниченную грамматику. Сложные даты, несколько операций, split и компенсации возвращают отказ/уточнение.

Лимит сообщения 1000 символов. Secret-like и owner/UUID input отвергаются со статическим безопасным ответом. Parser не логирует сообщения. Raw message в БД не хранится, description содержит короткую метку операции. Preview хранит нормализованные значения и названия для подтверждения. JSON исключает token/initData/cookie. Текст Telegram plain, parse_mode отсутствует, пользовательские HTML/Markdown символы остаются буквальным текстом.

## Draft repository и state machine

Additive migration 20261116141936_telegram_operation_drafts.sql создана штатной Supabase CLI migration new, затем помещена в отдельный Telegram migration tree. Не применялась к hosted базе.

Существующей telegram_drafts достаточно для normalized_payload, owner, timestamps и expiry, но требуются typed source metadata и атомарная уникальность. Добавлены source_update_id с FK RESTRICT, source_message_id, parser_version, confirmed_at, cancelled_at, error_code. State constraint и два partial unique indexes применяются только к finance_operation. Старые generic pending drafts совместимы. Включён FORCE RLS, PUBLIC/anon/authenticated access отозван. Новая SECURITY DEFINER RPC telegram_operation_draft фиксирует search_path и EXECUTE только service_role.

RPC сериализована advisory lock пользователя. Она проверяет owner исходного telegram_updates, source message, whitelist payload и mutation UUID. Create возвращает тот же draft при повторном update, в том числе исходный mutation ID. Новое сообщение supersede текущий неподтверждённый draft. Запоздавшая доставка старого update создаёт superseded draft и сохраняет более новый актуальным. В каждый момент допускается один awaiting_confirmation. Срок подтверждения 30 минут, expiry проверяется в RPC при каждом действии.

Переходы awaiting_confirmation → confirmed/cancelled/expired/superseded/failed терминальны. Confirm записывает только факт согласия и confirmed_at. Ни этот RPC, ни parser, ни подготовительный service не создают finance operation. Следующий подэтап должен атомарно объединить применение утверждённого input через telegram_finance_mutate и состояние draft/receipt в одной SQL-транзакции. Повторная проверка account/category должна происходить в момент ledger commit. Нельзя реализовывать последовательные независимые HTTP confirm→create с риском частичного результата.

prepareOperationDraft принимает trusted webhook context, rate gate callback, clock и repository. Owner берётся из context и проверяется против repository context. Repository загружает accounts/categories через общий server finance RPC layer и использует только ingestionConfig. Вызовов собственного HTTP API нет. Ошибки storage имеют фиксированный код TELEGRAM_DRAFT_UNAVAILABLE. Для следующего wiring этапа text update должен быть зарегистрирован с проверенным owner в telegram_updates до создания draft. В текущий webhook/allowed_updates изменений нет.

## Confirmation messages

Подготовлены обычные сообщения Подтвердить, Отменить и Изменить через reply keyboard. Adapter type поддерживает mutually exclusive inline/reply keyboards. Новые callbacks не требуются. Для изменения пользователь повторно отправляет всю операцию. Команды нормализуются только при полном совпадении текста. Будущий caller получает текущий draft по проверенному владельцу, затем передаёт его ID в tenant-scoped RPC. Подтверждать устаревший/истёкший/чужой ID нельзя.

## Проверки

41 новых TypeScript tests, targeted parser + Prompt №20 suite 49 passed. Полный unit suite 444 passed, 0 failed/skipped. Telegram tests 29 passed. Typecheck/lint/production build PASS. git diff --check PASS.

SQL/PGlite tests исполнили все миграции и проверили duplicate update/stable mutation ID, supersede/out-of-order, expiry, confirmed/cancelled/failed/edit, tenant isolation, unknown fields, отсутствие любых finance operation/parts и запрет anon/authenticated. Существующая SQL Finance API integration PASS. PGlite 0.3.14 установлен вне репозитория, dependencies/lockfile не менялись. Реальная hosted concurrency не проверялась, PGlite выполняет локальные запросы последовательно.

Воспроизведение после компиляции tests командой npm test и установки PGlite во внешний temporary prefix — NODE_PATH=<prefix>/node_modules node --conditions=react-server tests/telegramOperationDrafts.database.cjs. Исполняемая база in-memory, после теста закрывается.

TypeScript /start assertions по-прежнему проверяют точные значения кнопок. Optional property access обновлён из-за union InlineKeyboard|ReplyKeyboard, неопределённая кнопка по-прежнему приводит к падению сравнения. Self-review проверил незаметное округление, подмену tenant и повторное/запоздалое сообщение. Browser E2E и iOS не запускались по границам задачи.

## Rollout и rollback

PR остаётся Draft. Перед следующим подэтапом требуется отдельно применить и hosted-проверить migration, подключить проверенный message context и production rate limit, завершить атомарный confirmation commit и outbox orchestration. На этом подэтапе бот в Production продолжает прежнее поведение. Rollback кода — revert двух commits. После будущего применения additive schema/history сохраняются, destructive down migration не нужна. Production, обе Supabase, Vercel variables, webhook и BotFather не изменялись.
