# FinOK Telegram Integration — read-only аудит

Дата аудита: 16 сентября 2026 года.

## 1. Область и границы аудита

Аудит выполнен без изменения функциональности, пользовательских данных, IndexedDB, localStorage, Supabase и production-конфигурации. Production deployment, миграции, webhook и переключение источника истины не выполнялись.

Проверены:

- Git-состояние, локальные и remote-ветки, существующие pull request и незавершённые изменения;
- `package.json`, lockfile и фактически установленное дерево зависимостей;
- структура `src`, границы модулей и соответствие FSD;
- Next.js API Route Handlers, middleware, авторизация и работа с секретами;
- локальное хранение, ledger, синхронизация и Supabase schema;
- unit- и E2E-тесты, Playwright-конфигурация и воспроизводимость падений;
- GitHub CI/status checks, Vercel project/deployments и конфигурация;
- Capacitor/iOS project, targets, schemes, entitlements, App Group и widgets;
- фактическая готовность к Telegram Bot и Mini App.

### Зафиксированные состояния

Есть два разных состояния, которые нельзя смешивать:

1. **Коммитная база аудита** — `3fa9e1ddb36f87a58a701e3690b6a9b7804927f4`, ветка `origin/agent/prepare-vercel`. Из неё создана изолированная ветка документации `agent/telegram-stage-00-audit`.
2. **Локальный рабочий overlay** — staged, unstaged и untracked изменения в основном worktree. Они не включены в ветку аудита, не изменялись и не считаются проверенной частью продукта.

Это разделение обязательно: production deployment в момент аудита указывает на `3fa9e1d`, а локальный overlay содержит более новые, но незавершённые и частично пересекающиеся реализации.

## 2. Резюме

FinOK сейчас представляет собой local-first приложение на Next.js 15/React 19 с PWA-интерфейсом и Capacitor-контейнером для iOS. Центральный `FinanceState` хранится на устройстве в IndexedDB, ledger и другие производные данные рассчитываются на клиенте. Опциональная синхронизация передаёт в Supabase цельный JSON-снимок состояния по пользовательскому sync key.

Формальной FSD-архитектуры нет: код организован плоскими техническими каталогами (`app`, `components`, `hooks`, `lib`, `services`, `repositories`, `server`, `types`), а `src/app/page.tsx` и `src/hooks/useFinance.ts` являются крупными центрами оркестрации.

Telegram Bot/Mini App в кодовой базе отсутствуют: нет Telegram SDK, webhook, проверки `initData`, связывания Telegram identity с владельцем финансовых данных и Telegram-специфичного UI.

Переход к общей серверной БД пока нельзя безопасно выполнять как cutover. Основные блокеры:

- нет серверной модели пользователя/владельца и tenant isolation;
- sync использует blind last-write-wins для цельного JSON и допускает потерю конкурентных изменений;
- API с расходуемыми AI-ресурсами доступны без app-level authorization и rate limiting;
- `PUT /api/push/subscription` обращается к таблице, отсутствующей в `supabase/schema.sql`;
- Supabase представлен одним изменяемым schema-файлом без истории миграций;
- основной worktree содержит несколько незавершённых наборов изменений и потенциально важный commit, доступный только через stale worktree metadata;
- полный E2E baseline красный: 40 падений из 483 обнаруженных тестов.

## 3. Фактическая архитектура

### 3.1. Runtime и пользовательские клиенты

```text
Web/PWA (Next.js client UI) ─┐
                            ├─ FinanceState → IndexedDB → client ledger/selectors
iOS (Capacitor WKWebView) ──┘                  │
                                               ├─ /api/sync → Supabase JSON snapshot
                                               ├─ /api/ai/* → OpenAI
                                               ├─ /api/quotes → external quote providers
                                               └─ /api/widgets/* → widget snapshot/push metadata

iOS WidgetKit ← App Group snapshot / protected widget API

Telegram Bot / Mini App: отсутствуют
```

Основной источник истины для активного клиента — `FinanceState` в `useFinance`. На сервер передаётся снимок всего состояния; сервер не является нормализованным доменным ledger и не разрешает конфликты на уровне сущностей.

### 3.2. Frontend и состояние

- `src/app/page.tsx` — client component и основной UI-компоновщик, около 2 688 строк.
- `src/hooks/useFinance.ts` — центральное состояние, миграции, мутации, persistence и sync, около 1 079 строк.
- `src/lib/types.ts` — доменная модель, около 774 строк; версия схемы состояния — 13.
- `src/lib/ledger.ts` — общий расчёт ledger по счетам, операциям, продуктам, портфелю и корректировкам. Переводы сохраняют нейтральность для доходов/расходов.
- `src/services/*` — импорт, прогнозы, парсинг операций, recurring events, quotes и другие доменные сервисы.
- `src/repositories/operationsRepository.ts` — process-local `Set` для idempotency/action adapter, а не постоянный серверный repository.
- `public/sw.js` — PWA shell/static cache; финансовое состояние Service Worker не хранит.

Локальное состояние хранится в IndexedDB:

- database: `finok-device-v1`;
- object store: `state`;
- key: `finance-state`.

Legacy `localStorage` используется для миграции/метаданных, sync key и safety markers. После успешного сохранения основной legacy snapshot удаляется. Сброс или очистка этих хранилищ в рамках аудита не выполнялись.

### 3.3. Структура `src`

Состояние коммитной базы:

| Область | Файлы | Примерный объём TS/TSX |
|---|---:|---:|
| `src/app` | 13 | 3 063 строк |
| `src/components` | 41 | 2 900 строк |
| `src/hooks` | 5 | 1 207 строк |
| `src/lib` | 47 | 3 705 строк |
| `src/prompts` | 1 | 8 строк |
| `src/repositories` | 1 | 15 строк |
| `src/server` | 2 | 135 строк |
| `src/services` | 25 | 1 983 строки |
| `src/types` | 2 | 242 строки |
| `tests` | 43 | 1 638 строк |
| `e2e` | 11 | 1 502 строки |

### 3.4. FSD

Feature-Sliced Design фактически не внедрён. Нет устойчивых слоёв `app / pages / widgets / features / entities / shared`, публичных API slices и контролируемого направления импортов. Текущая структура — плоское разделение по техническому типу файлов.

Это не требует немедленного переписывания. Для Telegram-интеграции важнее сначала выделить проверяемые границы: server auth/identity, domain application services, storage adapters и transport adapters. Массовый перенос файлов до фиксации этих контрактов создаст большой regression risk без автоматической пользы.

## 4. Зависимости и команды

### 4.1. Доступные scripts

`package.json` определяет:

- `dev`;
- `build`;
- `build:ios`;
- `start`;
- `typecheck`;
- `lint`;
- `test`;
- `test:e2e`;
- `ios:sync`;
- `ios:open`.

Важно: `lint` запускает только `tsc --noEmit`. Отдельного ESLint/biome/stylelint-прохода нет, поэтому успешный `npm run lint` не доказывает соблюдение lint-правил.

### 4.2. Основные зависимости

- Next.js `^15.5.13` (`15.5.21` после чистого `npm ci`);
- React/React DOM `19.0.0`;
- Capacitor core/CLI/iOS `8.4.2`;
- Capacitor Local Notifications `8.2.1`;
- Recharts `2.15.1`;
- Lucide React `0.468.0`;
- TypeScript `5.7.2`;
- Playwright `1.62.x`.

`@capacitor/cli` находится в production dependencies, хотя используется как build tool. Из-за этого его транзитивные advisory учитываются командой `npm audit --omit=dev`.

`npm ci` сообщает, что используемая ветка Recharts 2.x больше активно не поддерживается. Обновление требует отдельной проверки совместимости графиков и не должно смешиваться с Telegram stage.

### 4.3. Security advisory baseline

`npm audit --omit=dev` завершился с кодом ошибки и сообщил 6 уязвимостей: 1 critical и 5 high. Затронуты цепочки с `next`, `postcss`, `sharp`, `nanoid`, `@xmldom/xmldom` и `brace-expansion`. Автоматический `audit fix` не запускался: это изменило бы lockfile и выходит за read-only scope.

## 5. API routes и серверная граница

| Route | Метод | Назначение | Текущая защита | Основной риск |
|---|---|---|---|---|
| `/api/ai/parse` | POST | Разбор финансовой команды через OpenAI | Нет app auth/rate limit | Cost abuse, передача финансового текста неавторизованным клиентом |
| `/api/ai/receipt` | POST | OCR/анализ чека, лимит 10 MB | Нет app auth/rate limit; в коммитной базе MIME-проверка без magic bytes | Cost abuse, слабая валидация файла |
| `/api/ai/transcribe` | POST | Транскрибация, лимит 15 MB | Нет app auth/rate limit | Cost abuse, загрузка произвольного контента |
| `/api/push/config` | GET | Публичная VAPID-конфигурация | Публичный endpoint | Низкий риск сам по себе |
| `/api/push/subscription` | PUT | Web Push subscription | Общий sync key | Schema drift: таблицы нет в зафиксированной Supabase schema |
| `/api/quotes` | POST | Получение котировок | Нет app auth/rate limit | Внешние запросы и abuse; cache только в памяти instance |
| `/api/quotes` | DELETE | Очистка cache котировок | Нет app auth | Любой клиент может очищать process-local cache |
| `/api/sync` | GET/PUT | Чтение/запись полного FinanceState | `X-FinOK-Sync-Key` | Нет identity/ownership, CAS и entity-level conflict control |
| `/api/widgets/device` | POST | Регистрация widget device | Sync key | Общий секрет вместо пользовательской сессии |
| `/api/widgets/push-token` | PUT | Привязка APNs token | Bearer device token | Требует операционного контроля lifecycle/revocation |
| `/api/widgets/snapshot` | GET | Минимальный widget snapshot | Bearer device token | Корректность зависит от общего JSON snapshot |

`src/middleware.ts` добавляет CORS для `capacitor://localhost` и legacy redirects. Middleware не выполняет authentication/authorization. Same-origin web-клиенты могут обращаться к публичным API напрямую.

Секреты читаются из переменных окружения. Их значения в ходе аудита не выводились и не копировались. В локальном `.env.local` обнаружено только имя `OPENAI_API_KEY`; содержимое не исследовалось.

## 6. Supabase и синхронизация

### 6.1. Зафиксированная schema

`supabase/schema.sql` содержит:

- `finok_sync(sync_id primary key, payload jsonb, updated_at bigint)`;
- `finok_widget_devices`;
- `finok_widget_push_tokens`.

RLS включён, но policies отсутствуют. Сервер использует service-role credential, который обходит RLS. Отдельной least-privilege server role нет.

API `/api/push/subscription` пишет в `finok_push_subscriptions`, но этой таблицы нет в `supabase/schema.sql`. Это фактическое расхождение API и declarative schema. Без read-only доступа к production schema невозможно доказать, существует ли таблица только в production.

В репозитории нет версионированной истории Supabase migrations; присутствует один изменяемый schema-файл. Поэтому нельзя надёжно восстановить последовательность production изменений или автоматически проверить drift.

### 6.2. Sync protocol

Текущий протокол:

1. Клиент отправляет `X-FinOK-Sync-Key` длиной не менее 8 символов.
2. Сервер вычисляет SHA-256 и использует digest как `sync_id`.
3. В Supabase целиком записывается JSON `FinanceState` и переданный клиентом `updatedAt`.
4. Клиент примерно раз в 5 секунд сравнивает timestamps и применяет last-write-wins.

Отсутствуют:

- user/session identity и server-side ownership check;
- проверка энтропии sync key;
- compare-and-swap/revision precondition;
- merge на уровне сущностей;
- per-entity versions и tombstones;
- server-authoritative clock;
- transaction log/audit trail;
- строгая schema validation входного `FinanceState`;
- явный request body limit для sync;
- server-side financial integrity check перед commit.

Следствие: два активных клиента могут независимо изменить разные сущности, после чего более новый цельный snapshot молча перезапишет изменения другого клиента. Для общей Web/iOS/Telegram платформы это неприемлемый риск потери данных.

## 7. PWA, Next.js и Vercel

- Next.js использует App Router и Route Handlers.
- Для iOS поддержан optional static export через `NEXT_OUTPUT=export`, `images.unoptimized` и исключение route handler extensions из export build.
- Production build успешен. Главная страница: примерно 359 kB route size и 465 kB First Load JS; shared JS — около 102 kB. Middleware — около 34.5 kB.
- В репозитории нет `vercel.json`; framework определяется как Next.js.
- Проект связан с Vercel project `money-ok-clone` и GitHub repository `parazzzit7/finok`.
- Последний проверенный production deployment имеет статус `READY`, построен из commit `3fa9e1d` ветки `agent/prepare-vercel`; production alias — `money-ok-clone.vercel.app`.
- За последние 7 дней Vercel connector не сообщил runtime errors, но доступная выборка не содержит достаточного traffic/log evidence для вывода о полном отсутствии runtime-проблем.

В рамках аудита deployment не создавался вручную и production не изменялся. Для documentation PR допустим только автоматически создаваемый Git integration Preview.

## 8. Git, ветки и незавершённая работа

### 8.1. Ветки и PR

- `origin/main`: `7cad154`.
- `origin/agent/prepare-vercel`: `3fa9e1d`.
- `agent/prepare-vercel` опережает `origin/main` на 50 commits и не отстаёт от него.
- Локальная ветка `main` устарела и отстаёт от `origin/main` на 63 commits.
- Открыт draft PR #3: `agent/prepare-vercel` → `main`, 50 commits.
- GitHub auto-merge отключён.
- Branch protection и repository rulesets не удалось прочитать через доступную integration: GitHub вернул `403`. Поэтому наличие обязательных reviews/status checks не подтверждено.

На commit `3fa9e1d` GitHub Actions runs отсутствуют. Combined commit status содержит успешный Vercel check. В `.github/workflows` нет workflow-файлов: repository-level CI фактически отсутствует.

### 8.2. Основной dirty worktree

На момент аудита основной worktree содержит три разных вида незавершённой работы.

**Staged: 10 файлов, примерно 294 additions / 17 deletions.**

- новые тесты multi-account compensation;
- изменения `ExpenseCompensationForm`, `useFinance`, money/types;
- изменения chat parser, commit service и validator;
- модель `paymentParts`, multi-account expense и cross-currency compensation.

**Unstaged tracked: 32 файла, примерно 280 additions / 117 deletions плюс обновлённые screenshot binaries.**

- изменения `AGENTS.md`;
- E2E fixtures и сценарии change digest, financial events/scenarios, mobile layout, Money OK import и operation drafts;
- iOS project/storyboard;
- receipt API, `page.tsx`, CSS и несколько UI-компонентов;
- category allocations, forecast projection, receipt validation, native orientation bridge и persistence/E2E migration fixes.

**Untracked:**

- `artifacts/operation-drafts-2026-08-21/`;
- `docs/qa/finok-full-product-qa.md`;
- `e2e/device-storage.spec.ts`;
- SwiftPM workspace metadata;
- `ios/App/App/FinOKBridgeViewController.swift`;
- `src/lib/compactText.ts`, `forecastProjection.ts`, `receiptValidation.ts`;
- unit-тесты для category allocations, compact text, forecast projection, iOS orientation host и receipt validation.

`src/hooks/useFinance.ts` имеет статус `MM`: staged-часть меняет reimbursement/payment normalization, unstaged-часть добавляет category allocations. Это прямое пересечение в центральном state hook.

### 8.3. Конфликты и риск потери работы

- Git index не содержит unmerged entries.
- Conflict markers в исходниках не найдены.
- `git diff --check` не обнаружил whitespace errors.
- Текстового merge conflict сейчас нет, но есть семантический конфликт: staged и unstaged изменения параллельно расширяют `FinanceState`, transaction model и `useFinance`.

Обнаружены stale/prunable worktree records. Commit `ec7fcca` (`feat: support split expense payments and compensation details`) не принадлежит ветке или tag и доступен через metadata отсутствующего worktree. Он содержит более полный вариант staged multi-account cluster. Выполнять `git worktree prune` до выбора владельцем канонического состояния нельзя: это может убрать удобную ссылку на незавершённую работу.

Рекомендация: отдельно зафиксировать решение по `ec7fcca`, staged overlay и unstaged overlay; после этого переносить каждый логический scope в свою ветку через review, а не создавать один общий commit из dirty worktree.

## 9. Tests и baseline

Все команды ниже запускались в изолированном worktree на чистой базе `3fa9e1d`. Генерируемые screenshot/SwiftPM artifacts после прогона были удалены или восстановлены; исходный dirty worktree не использовался.

| Проверка | Результат | Примечание |
|---|---|---|
| `npm ci` | PASS | Установлено 161 package; есть Recharts 2.x maintenance warning |
| `npm run typecheck` | PASS | TypeScript без ошибок |
| `npm run lint` | PASS | Это повторный `tsc --noEmit`, а не полноценный linter |
| `npm test` | PASS | 279 passed, 0 failed |
| `npm run build` | PASS | Next.js production build собран |
| `npm audit --omit=dev` | FAIL | 6 vulnerabilities: 1 critical, 5 high |
| `npm run test:e2e` | FAIL | 483 tests: 171 passed, 272 skipped, 40 failed; длительность около 5.9 минуты |
| targeted E2E rerun | FAIL | 2 из 2 выбранных падений воспроизвелись |
| `xcodebuild -list -json` | PASS | Targets/schemes прочитаны; full Xcode build не запускался |

Playwright определяет 7 проектов: iPhone 375, 390, 393, landscape, 430 и desktop 1280/1440.

Основные классы E2E-падений:

- устаревшие quick-add ожидания: тест ждёт `.quick-add-accessory` на Today, тогда как другой тест уже фиксирует quick-add только в Operations;
- forecast test ждёт удалённую вкладку «Ближайшее»;
- change-digest и financial-events fixtures записывают legacy `localStorage`, тогда как приложение читает migrated IndexedDB state;
- Money OK UI expectations расходятся с текущим product/account mapping;
- часть падений — timeout/reduced-motion/screenshot cascades после первичных несовпадений.

Targeted rerun `mobile-ux.spec.ts:110` и `change-digest.spec.ts:11` на `iphone-390`, `workers=1` воспроизвёл оба падения. Это подтверждает, что baseline не является только случайным параллельным flake.

В dirty overlay уже есть изменения E2E fixtures и новый device-storage helper, которые выглядят направленными на часть этих причин. Они не запускались в рамках чистого baseline и не считаются подтверждённым исправлением.

## 10. iOS targets и native integration

`xcodebuild -list -json` подтвердил:

- targets: `App`, `FinOKWidgets`;
- schemes: `App`, `FinOKWidgets`, `CapApp-SPM`, `CapacitorLocalNotifications`;
- App Bundle ID: `app.finok.mobile`, deployment target iOS 15.0;
- Widget Bundle ID: `app.finok.mobile.widgets`, deployment target iOS 17.0;
- App Group: `group.app.finok.mobile.widgets`;
- URL scheme: `finok`;
- widget extension содержит `aps-environment`;
- Capacitor Swift Package использует локальные зависимости из `node_modules`.

iOS unit/UI test targets и CI для Xcode не обнаружены. Полный build/install/launch Simulator в этой read-only проверке не запускался, поэтому runtime iOS и widget delivery не отмечаются как PASS.

В dirty overlay находится незакоммиченный `FinOKBridgeViewController.swift` и связанные изменения Xcode project/storyboard для orientation handling. Они не входят в проверенную базу.

## 11. Готовность Telegram Bot и Mini App

В репозитории нет:

- Telegram Bot framework/SDK;
- webhook route или long-polling worker;
- проверки подписи Telegram Mini App `initData`;
- replay protection по `auth_date`;
- модели связи Telegram user/chat с FinOK owner;
- scoped authorization для чтения/изменения финансовых данных;
- bot command/update idempotency;
- Telegram Mini App entry point, theme/safe-area integration;
- privacy/consent flow для отправки финансовых данных через Telegram;
- bot-specific rate limiting, audit log и revocation.

Использовать текущий sync key как Telegram authentication нельзя: это общий долгоживущий секрет, а не identity/session boundary. Bot token и service-role key должны оставаться только в secret manager/environment; передавать их клиенту или Mini App запрещено.

Безопасная последовательность должна начинаться с server-side identity/ownership и versioned data contract, затем — с read-only Telegram flow, и только после доказанных authorization/idempotency/integrity invariants разрешать мутации.

## 12. Реестр рисков

| Severity | Риск | Последствие | Требуемое действие до cutover |
|---|---|---|---|
| Critical | Blind whole-state last-write-wins sync | Тихая потеря финансовых изменений между Web/iOS/Telegram | Versioned writes, CAS/conflict protocol, entity ownership, integrity checks и rollback |
| Critical | Нет user identity/tenant isolation | Чужой или утёкший sync key даёт доступ к snapshot | Ввести server auth, owner model и server-side authorization на каждый запрос |
| High | Публичные AI endpoints без auth/rate limit | Финансовая приватность и неконтролируемые расходы | Auth, quotas/rate limit, request audit и безопасная обработка файлов |
| High | Critical/high dependency advisories | Известные уязвимости runtime/build chain | Отдельный upgrade PR с regression baseline |
| High | Schema drift и отсутствие migration history | Невоспроизводимые окружения, риск ручных destructive изменений | Baseline migration, drift check, non-destructive forward migrations |
| High | Красный E2E baseline | Нельзя отличать регрессию Telegram stage от старого сбоя | Классифицировать и стабилизировать обязательный smoke/regression набор |
| High | Незавершённые пересекающиеся Git changes | Потеря/дублирование логики, конфликт моделей | Разделить scope, выбрать канонический commit и проверить каждый PR |
| Medium | Service-role используется для всех DB операций | Избыточные привилегии server endpoints | Узкие RPC/roles/policies и least privilege |
| Medium | Монолитные `page.tsx`/`useFinance.ts` | Высокая стоимость безопасных изменений | Выделять application/domain boundaries по мере этапов, без big-bang rewrite |
| Medium | Нет GitHub Actions и iOS CI | Проверки зависят от локального запуска | Добавить обязательные non-production CI checks отдельным этапом |
| Medium | In-memory quote cache | Непредсказуемость между serverless instances | Явно принять best-effort cache или выбрать общий cache с обоснованием |
| Medium | Нет Telegram security boundary | Нельзя безопасно включить Bot/Mini App | `initData` validation, replay window, identity link, idempotency, audit |

## 13. Технический долг

1. Формализовать server/domain/storage boundaries, не создавая второй ledger или rule engine.
2. Разделить `page.tsx`, `useFinance.ts` и `types.ts` по стабильным ответственностям с сохранением текущей бизнес-логики.
3. Создать версионированные, идемпотентные, non-destructive DB migrations и schema drift check.
4. Ввести реальную authentication/authorization модель и least-privilege доступ к Supabase.
5. Заменить snapshot last-write-wins на контракт безопасной синхронизации с конфликтами и rollback.
6. Защитить AI/quotes API от abuse и добавить наблюдаемость без логирования финансовых данных/секретов.
7. Привести E2E fixtures к IndexedDB и актуальному UI, отделить deterministic regression tests от screenshot evidence.
8. Добавить GitHub CI для typecheck, unit, build, выбранного E2E smoke и iOS build/list checks.
9. Разобрать dependency advisories в отдельном PR с доказанным baseline.
10. Устранить Git hygiene debt: stale worktrees, orphaned commit, устаревший local main и смешанный working overlay.

## 14. Вывод для этапа 00

Репозиторий можно использовать как основу для последовательной интеграции, но критерии безопасного перехода на общую серверную БД и Telegram writes сейчас не выполнены.

До начала реализации необходимо утвердить:

1. Каноническую базовую ветку после решения судьбы draft PR #3.
2. Сохранение или перенос `ec7fcca`, staged и unstaged overlay без смешивания scope.
3. Server identity/ownership model для Web, iOS и Telegram.
4. Версионированный sync/data contract и стратегию конфликтов/rollback.
5. Минимальный обязательный зелёный CI baseline.
6. Состав первого Telegram этапа: рекомендуется read-only identity/linking slice без production webhook и без финансовых мутаций.

Production migration, переключение источника истины, изменение production webhook и публичный релиз требуют отдельного явного подтверждения владельца.

## 15. Rollback документационного этапа

Этот PR изменяет только `docs/telegram/audit.md`. Откат — закрыть PR без merge либо выполнить обычный revert документационного commit после merge. Пользовательские данные, runtime-код, Supabase, Vercel production и iOS targets при этом не затрагиваются.

## 16. Ограничения аудита

- Production database содержимое и schema не читались; расхождение оценено по repository schema и API-коду.
- Значения secrets и environment variables не читались и не выводились.
- GitHub branch protection/rulesets недоступны текущей integration, поэтому их состояние не подтверждено.
- Полный iOS build и Simulator runtime не запускались.
- Реальная iPhone keyboard/safe-area работа не проверялась автоматикой.
- Dirty overlay не тестировался и не модифицировался; его предполагаемые исправления остаются неподтверждёнными.
- Отсутствие Vercel runtime errors в доступной выборке не является доказательством полного production health.
