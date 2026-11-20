# Stage 06.1 — безопасная основа AI parser и согласие

Исходный main: `1042c1c9542dfa52c295ad3ab29e3a538b8e8c7b`. Ветка: `agent/telegram-stage-06-ai-parser`. Этот этап готовит код и Preview; AI **не подключён** к webhook. Hosted migrations, Supabase, Production и environment variables не изменяются.

## Инварианты и границы

Детерминированный parser остаётся первым. Его `parsed`, ошибки денег, уточнение счетов/категорий и управляющие сообщения не вызывают AI. Только `unsupported` после локальных safety-проверок и актуального согласия может вызвать один provider request. Ошибки AI, хранилища, лимита или circuit breaker дают статическое предложение переформулировать фразу или открыть Mini App.

`parseWithAi` возвращает существующий `ParseResult`, не имеет draft/operation write capability и не импортирован в webhook/flow. Preview-кандидат использует `lavi-text-1` и совместим с существующим draft payload. В T-06.2 его следует передавать существующему atomic text process; не создавать параллельную запись ledger. Создание черновика не подтверждает операцию: сохранение только через существующий explicit-confirmation RPC. Ни UI toggle, ни eval не выполняют финансовые записи.

Общие `resolveAccountHint`/`resolveCategoryHint` извлечены из прежнего parser без изменения его поведения. AI hints разрешаются ими только внутри active/nondeleted owner context; денежные строки нормализуются общим BigInt domain. Затем существующий `validateCreateOperation` повторяет ownership, currency, category kind и parts/transfer checks. UUID из AI не принимаются. Неизвестные accounts не создаются; category fallback допустим только на существующую системную «Другое» правильного kind. Несовместимый kind отвергается. Для FX нужны две явно заданные суммы. Даты current/today/yesterday используют доверенное время и фиксированный UTC+03:00; явные сложные даты требуют уточнения.

## OpenAI contract и privacy

На 20 ноября 2026 проверена официальная документация:

- [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna): Responses API, `reasoning.effort: low`.
- [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs): `text.format`, `json_schema`, `strict:true`, обязательные nullable fields, `additionalProperties:false`; refusal/incomplete/API errors обрабатываются отдельно.
- [Data controls](https://developers.openai.com/api/docs/guides/your-data): `store:false` отключает сохранение application state по этому запросу, но **не является Zero Data Retention**; abuse-monitoring retention зависит от аккаунта/соглашения и может составлять до 30 дней. UI не обещает отсутствие хранения у провайдера.
- [Reservations and Responses usage](https://developers.openai.com/cookbook/articles/per_run_spending_controller_responses_api): `usage.input_tokens` / `output_tokens`; timeout может оставить оплаченный запрос, поэтому reservation не возвращается в квоту.
- [Supabase functions/grants](https://supabase.com/docs/guides/database/functions), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) и changelog проверены; hosted операции не выполнялись.

Server-only `configuredResponsesParser` читает `OPENAI_API_KEY` и `LAVI_AI_PARSER_MODEL` (default `gpt-6-luna`), использует небольшой fetch transport без новой зависимости. Нет автоматического model fallback, tools, DB доступа модели, previous_response_id, conversation history или metadata с identity. Один POST `/v1/responses`, `store:false`, effort low, max output 800 tokens, timeout 8 секунд, response size до 64 KiB, retries отсутствуют. Provider HTTP 401/403/429/5xx, refusal, malformed/incomplete output и timeout возвращают фиксированные error categories без response body/stack.

В запросе только фиксированные instructions, schema, текущий текст, отдельный доверенный timestamp и UTC+03. User data не конкатенируются в instructions. Accounts/categories/IDs, balances, history, profile, owner/session, прошлые сообщения и секреты adapter не получает. Название счёта может присутствовать только внутри самого текущего сообщения пользователя. Опасные owner/secret-like inputs, controls, slash-команды, hidden characters, смешанные confusables, явные инструкции/JSON/XML/Markdown injection, negation/questions/future/multi-action проходят fail-closed gate. Это defense in depth, а не доказательство универсального распознавания injection: семантическое качество модели требует отдельного live eval. Любой output повторно проверяется локальным strict validator и domain; строки не исполняются и не подставляются в SQL.

## Согласие и storage

Подготовлена, **не применена** additive migration `20261120080617_telegram_ai_preferences_and_usage.sql` (имя сгенерировано Supabase CLI).

- `telegram_user_preferences`: owner PK/FK RESTRICT, default false, consent version `lavi-ai-1`, consent timestamp, created/updated, bigint version. Отсутствующая строка читается как disabled/version 0. Выключение снимает согласие. RPC `telegram_ai_preferences` принимает expected version; first insert и subsequent increment атомарны под owner lock; stale version → 409.
- `telegram_ai_usage`: одна reservation на owner + SHA-256 доверенного message key, model, aggregate day UTC+03, request_count=1, input/output token counters, outcome и timestamps. Текст prompt/response, profile, accounts и session не хранятся. Pending reservations также расходуют лимит и видимы при сбое процесса.
- `telegram_ai_provider_state`: глобальный по model persisted circuit breaker без user content.
- Для всех таблиц ENABLE/FORCE RLS, без policies; revoke PUBLIC/anon/authenticated, только серверный service_role имеет select/insert/update. RPC SECURITY DEFINER с `search_path=pg_catalog,public`, revoke PUBLIC/anon/authenticated и grant service_role. API передаёт owner только из `requireTelegramSession`, неизвестные/owner поля и query отвергаются.

`telegram_ai_reserve` проверяет согласие под owner lock, duplicate message, 5 requests/60 секунд, 30/day, затем circuit под отдельным model lock и только потом создаёт reservation. Один и тот же message нельзя повторно отправить модели, даже после timeout. `telegram_ai_finish` tenant-scoped и идемпотентен; считает usage и после 3 последовательных provider transport/auth/rate/server failures открывает circuit на 60 секунд. Успешный provider ответ сбрасывает серию. Terminal refusal/invalid output фиксируются без текста. Provider failure не затрагивает детерминированный путь. Это ограничения вызовов/токенов, не обещание точной денежной стоимости; live runtime pricing и общий бюджет нужно подтвердить перед активацией.

GET/PATCH `/api/telegram/mini-app/preferences`: HttpOnly web-session, mutation Origin, application/json, body ≤2048 bytes, whitelist, no-store, safe error codes. API никогда не принимает client owner. Вкладка «Счета» содержит inline-настройку «Умное распознавание сообщений». По умолчанию выключено. Первый клик открывает объяснение без mutation; только «Согласен, включить» сохраняет consent version. «Не сейчас» не пишет; включение не optimistic. Выключение доступно сразу. UI сообщает, что функция ещё не запущена в боте. Ошибка/отсутствующая migration не мешает финансовым разделам и не показывает несохранённое включение.

## Проверки

Все данные synthetic, только mocks/in-memory PGlite и изолированный localhost `127.0.0.1:3061`. Ключ из Production не извлекался. `LAVI_AI_TEST_API_KEY` в изолированном окружении отсутствует; **live eval NOT RUN**.

- `npm run test:telegram:ai`: 83 passed, включая strict contract, privacy request allowlist, deterministic bypass, consent, hints/domain, provider errors/timeouts, malicious input, limits/circuit fallback, старые parser/webhook tests и mocked eval.
- Mocked eval: 150 уникальных русскоязычных фраз, 15 групп (расходы, разговорные расходы, доходы, переводы, FX, числа словами, опечатки, отрицания, вопросы, injection, неоднозначность, unsupported, controls, длинные сообщения, Unicode). 150/150 schema-valid golden outputs; 70/70 type/amount/currency, 20/20 transfer sides, 80/80 refusal/clarification, 0 false-positive draft candidates. Дополнительно вредоносные fixtures проверены против намеренно permissive provider. **Это contract/mocked метрики, не accuracy GPT-6 Luna**. AI не имеет интерфейса создания operation.
- `NODE_PATH=/private/tmp/lavi-session-postgres/node_modules npm run test:telegram:ai:sql`: PASS. Внешняя существующая PGlite tooling, без app dependency/lockfile changes. Исполнены все migrations в памяти; consent/OCC/ownership, duplicate reservation, minute/day limits, shared circuit/cooldown, finish idempotency, RLS/FORCE/grants, отсутствие raw columns и ledger writes. Также прежние text-webhook, drafts и finance API SQL integrations PASS. PGlite использует одно соединение; hosted multi-session проверка требуется до live activation.
- `npm run test:telegram`: 29 passed.
- `npm test`: 486 passed, 0 failed/skipped, включая прежний Prompt №20 parser/split coverage.
- `npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check`: PASS.
- Targeted `npm run test:e2e -- --config=/private/tmp/lavi06-playwright.config.ts e2e/lavi-ai-consent.spec.ts`: 2 passed — iPhone 393 и desktop 1440. Default off, explain/cancel, explicit enable, reload persistence, disable, failed-save remains off, ≥44 px target, no horizontal overflow, page identity/runtime errors. Browser plugin отсутствует, использован существующий Playwright. Screenshots/trace/logs вне Git. Первоначальный locator нового теста находил также Next route announcer; он ограничен именованной областью настройки без ослабления проверки ошибки. Реальная iOS-клавиатура/Telegram WebView здесь не проверялись.

Полный browser E2E и iOS NOT RUN по scope. Advisors на hosted DB NOT RUN: schema не применялась. SQL role tests и каталог RLS/grants проверены локально.

Codex Security diff scan попытался запуститься, но интеграция вернула ошибку bundled Python helper. Scan не создан и не завершён; автоматический security scan не заявляется. Review границ выполнен по diff и targeted security assertions. Повторный инструментальный scan желательно выполнить до live activation; недоступность инструмента не означает отсутствие уязвимостей.

## Self-review и дальнейший rollout

Проверены три потенциальные ошибки решения: (1) утечка tenant/history в provider — narrow signature и exact request allowlist; (2) duplicate/parallel запросы обходят лимиты или stale UI включает consent — SQL locks/unique reservation, OCC и failed-save E2E; (3) валидный JSON содержит неправильные деньги/чужой счёт/transfer — strict runtime validation и существующий domain, никаких writes из AI. Нет model output → SQL/HTML execution. Existing webhook не импортирует orchestration.

T-06.2 требует отдельного разрешения: review/apply migration только к Telegram ingestion, hosted concurrency/quotas/grants/advisors, безопасный test key и live synthetic eval с документированным бюджетом, оценка false positives/negation/ambiguity, подтверждение доступности `gpt-6-luna` в API-проекте, provider retention controls, затем отдельное подключение orchestration к draft flow. До этого toggle не активирует AI в боте. Не переходить к активации по результатам mocked eval.

Rollback до merge — закрыть Draft PR, current Production не меняется. После будущего разрешённого additive rollout — отключить AI orchestration и сохранить audit/usage/preferences; не удалять финансовые записи и migration history. Pending usage/reservations требуют наблюдения и retention policy перед долгим live rollout; recovery worker, timezone settings, AI quality tuning и денежный org-wide budget остаются следующему этапу.
