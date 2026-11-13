# FinOK Telegram Integration — актуальный preflight-аудит

Проверка 11–13 ноября 2026. Stage 01 не начат. Production, Supabase, Telegram, main и реальные финансовые данные не менялись. Все продуктовые проверки и исправления выполнены в новом изолированном worktree от remote PR №5 `4f6376e20256711ddacb386fb91599af7b64ee07`.

## Происхождение и границы

| Основа | SHA / назначение |
|---|---|
| main | `7cad154d32c0f0f7855078c19d5688a26067a499` |
| PR №3, agent/prepare-vercel → main | `3fa9e1ddb36f87a58a701e3690b6a9b7804927f4`, 50 commits, Open Draft |
| agent/telegram-p20-canonical | `ec7fccaec95b9a70e03552614a1a7e8d8e7c551f`; прямой parent = PR №3 |
| agent/pre-telegram-dirty-preservation | `de7acb8a32b51e2c72b257df0f97f2f28f29b423`; страховка, без PR |
| PR №5 → agent/prepare-vercel | `20ccba49e53279ce9db57f6978ceb49fe1f3714f`; [Draft PR №5](https://github.com/parazzzit7/finok/pull/5); canonical сохранён в ancestry |
| PR №4 → agent/prepare-vercel | Remote до проверки `1284e936c39cd0cd77cc8c09ee5530261c1bcd11`; обновление только документации обычным fast-forward |

Репозиторий private. Canonical/preservation не изменялись и не создавались повторно. Старые prunable records сохранены; worktree prune/gc/reset/rebase/force push не выполнялись. Локальный `6e01041a5ed94eb48cd62445e4b28c8a9e8fd4de` изучен: его тестовые, iOS и audit-данные устарели. Он не публикуется; новая документация подготовлена непосредственно поверх remote PR №4.

Восемь исходных логических commits поверх canonical:

| Commit | Scope |
|---|---|
| `370f154` | chat corrections, локальные batches |
| `1e50d22` | forecast projection: будущий факт учитывается ровно один раз |
| `36745e8` | category allocations, независимые от payment parts |
| `cf75487` | receipt magic-byte validation |
| `4233e24` | compact text |
| `75c5381` | iOS orientation bridge |
| `a04f495` | IndexedDB E2E fixtures |
| `4f6376e` | постоянные правила проекта и историческая QA-документация |

AGENTS.md проверен отдельно: правила финансовой целостности, мобильных overlay, skill routing и программы единой платформы постоянные. Команд конкретного старого запуска/аудита нет. Правила этапов и прямой запрет владельца имеют приоритет над общим правилом production deploy. Файл оставлен без изменений.

## Backup и исходный overlay

Технический backup: `/private/tmp/finok-overlay-backup-20261111T200026Z`. Создан до тестов, вне репозитория, с ограниченными правами. Содержит staged/unstaged binary/full-index patches, index и его entries, HEAD/branch/status, списки staged/unstaged/untracked, копии всех 54 затронутых файлов, включая все 13 untracked и 15 PNG, SHA-256/размеры и manifest с датой/source commit. Stash не использовался.

Manifest SHA-256: `570328b67a87a1f9a726fddf887e3a86caee12dcb4b70b3d29689b283b68f701`.

Повторная проверка: все копии соответствуют manifest и оригиналам; HEAD=`3fa9e1d`, branch=`agent/prepare-vercel`; 10 staged / 32 unstaged / 13 untracked. Index SHA-256=`813026a9a5dded8931b4f6a438a638d771dd769e1352a5008980addb4a71b12e`, status SHA-256=`0a03eff03d61dfead5a14e86ef8a4c69ff7ab7dd395d4bf7039ab24b805a0256` неизменны. `verification-current.json` хранит повторную сверку.

Backup и PNG не публикуются. Сгенерированные при проверке screenshots и native assets сохраняются только локально; продуктовый diff не содержит обновлений snapshots/PNG, `Package.resolved` или lockfile. Preservation содержит 39 текстовых файлов source/test/config/iOS/docs, включая старый `Package.resolved`; это не основание переносить его в PR №5. Её source backup восстанавливает overlay отдельно от canonical, а не заменяет ec7fcca.

## Подтверждённые причины и исправления

1. Валидатор pending split проверял сумму, но commit мог довериться устаревшему `awaiting_confirmation`; add/update transaction не отклонял отсутствующий/архивный счёт и некорректные parts. Добавлен единый `paymentPartsError`, проверка до изменения state и повторная валидация при commit. Отказ storage больше не помечает операцию как committed: повтор возможен без дубля.
2. Редактор показывал общую сумму, но масштабировал split относительно первого part. Для 800=500+300 ввод 900 давал 1440. Теперь масштабирование идёт от общей суммы: 900=562.5+337.5; ID и единственная операция сохраняются.
3. Имена всех счетов присутствовали в DOM, но ellipsis/line-clamp скрывали часть информации. Только payment summary и соответствующая строка редактора получили перенос полного текста; точные суммы не сокращаются. CTA и footer остаются доступны при прокрутке.
4. Тесты использовали прежние quick-add menu, digest card, вкладку «Ближайшее» и input даты. Обращения заменены на нынешний UI, сохранены и усилены проверки persisted state, idempotency и результата импорта. Никакие тесты не удалены и не переведены в skip ради зелёного результата.
5. Прежние два scroll-lock падения были неверным ожиданием: после закрытия дочернего sheet помощник продолжает быть parent overlay. Теперь проверяется ровно один overlay и сохранённый lock, возврат фокуса/scroll, затем ноль overlay и отсутствие lock/inert после полного закрытия. Продуктовый scroll-lock не переписывался.
6. Четыре новых redirect failures вызваны разными origin: сервер нормализует `127.0.0.1` в `localhost`, и IndexedDB другого origin пуст. Новый локальный config использует единый localhost; product redirect не менялся.

## Семантическое объединение пяти пересекающихся файлов

| Файл | Что сохранено из ec7fcca и что добавлено |
|---|---|
| `src/app/page.tsx` | Prompt №20 rendering scoped amount/currency, full gross/net, compensation rate и split accounts сохранён. Добавлены локальный batch parser, общий forecast projection, аналитические category labels и compact text для некритических подписей. Текущая проверка не переписывала этот файл. |
| `src/components/TransactionEditor.tsx` | Сохранены payments editor, все счета, компенсации/rate, action labels и широкая primary CTA. Поверх добавлены allocations view; теперь исправлены shared payment validation, пропорциональное изменение общей суммы и полный перенос payment labels. |
| `src/app/globals.css` | Сохранены размеры действий и gross/net оформление Prompt №20. Добавлены scoped long-name styles; текущая правка снимает скрытие payment identities, без глобального overflow-x:hidden. |
| `src/hooks/useFinance.ts` | Сохранена нормализация reimbursement как inbound. Allocations нормализуются отдельным массивом. Добавлена проверка физических оплат перед add/update state, без миграции данных. |
| `e2e/multi-account-compensation.spec.ts` | Оба исходных сценария сохранены, fixture работает через IndexedDB. Date-only проверяется через `todayDateOnly()`, не UTC `toISOString().slice()`. |

## Матрица Prompt №20

В таблице `unit:P20` = `tests/multiAccountCompensation.test.ts`, `E2E:P20` = оба `e2e/multi-account-compensation.spec.ts`, `E2E:payment` = `e2e/payment-invariants.spec.ts`.

| Инвариант | Результат | Код | Проверка |
|---|---|---|---|
| Одна операция, несколько payment parts | Подтверждён | types/operations, lib/types, operationCommitService.buildMoneyParts | unit:P20 «one logical operation»; E2E:P20 chat |
| Каждый part связан с реальным активным счётом | Подтверждён | operationValidator.paymentPartsError; useFinance.addTransaction/updateTransaction | unit:P20 validation matrix: missing/unknown/archived |
| Корректные amount/currency и сумма base equivalents | Подтверждён | paymentPartsError, buildMoneyParts | unit:P20 currency/total/NaN/Infinity cases; E2E:payment foreign history |
| Неполный split запрещён | Подтверждён | validatePendingOperation; editor.paymentError | unit:P20 incomplete; E2E:payment zero/incomplete |
| Конфликтующий split запрещён | Подтверждён | validatePendingOperation; commitPendingOperation revalidation | unit:P20 conflicting/stale confirmation |
| Нулевые и отрицательные parts запрещены | Подтверждён | paymentPartsError before state mutation | unit:P20 0/-300; E2E:payment zero |
| Ошибка одного part не создаёт частичной операции | Подтверждён | useFinance validation before setState; commit status only after success | unit:P20 reject/retry; E2E:payment persisted state unchanged |
| Каждая часть списывает фактическую валюту своего счёта | Подтверждён | ledger.transactionEntries/accountBalanceFromLedger | unit:P20 three payments; E2E:payment foreign history |
| Общая история показывает полную сумму одной операции | Подтверждён | page.Transactions displayAmount | E2E:P20 history; E2E:payment general history |
| История счёта показывает part.amount и part.currency | Подтверждён | page.Transactions scopedPart/displayCurrency | E2E:P20 RUB; E2E:payment USD 1 instead of RUB 800 |
| Карточка и редактор показывают все счета, включая 3+ | Подтверждён | money.formatPaymentSummary; editor payments; scoped CSS wrapping | E2E:payment three full accounts; unit:P20 three payments |
| Большие суммы/длинные имена не создают overflow | Подтверждён | scoped CSS min-width/wrapping; MobileSheet | E2E:payment large amounts 390/393/landscape/1440; mobile-layout |
| Compact text не скрывает точные деньги/payment identities | Подтверждён | formatMoney + full payment summary; compactText only auxiliary labels | E2E:payment; mobile-layout long names; compactText unit |
| 100 RUB при 100 RUB/USD зачисляет +1 USD | Подтверждён | ExpenseCompensationForm.receivedAmount; ledger inbound | unit:P20 FX; E2E:payment two compensations |
| Actual received amount и expense equivalent хранятся отдельно | Подтверждён | Transaction.compensation; parts.amount/baseAmount | unit:P20 FX; E2E:payment fields assertion |
| Legacy reimbursement — входящее движение | Подтверждён | ledger.legacyParts; useFinance.normalizeState | unit:P20 legacy reimbursement |
| FX rate виден в редакторе | Подтверждён | TransactionEditor compensation rows | E2E:P20 history; E2E:payment 1 USD = 100 RUB |
| Исходная сумма зачёркнута; net показан отдельно | Подтверждён | expenseCompensationSummary; page gross/net; CSS strike | E2E:payment computed text-decoration + 800/500 |
| После второй/следующих компенсаций gross неизменен | Подтверждён | expenseCompensationSummary derives from original expense | unit:P20 original gross; E2E:payment 100+200, original800 |
| Текущая сумма пересчитывается, USD баланс растёт | Подтверждён | money summary; ledger incoming | E2E:payment net500, USD103; unit FX101 |
| Повторное редактирование не создаёт двойного зачисления | Подтверждён | useFinance.updateTransaction replaces by id | E2E:payment edit refund comment, exactly3 transactions/USD3 receipts |
| «Компенсировать» и «В архив» равны по размеру, touch >=44px | Подтверждён | editor footer; transaction-editor-actions CSS | E2E:payment bounding boxes |
| Используется «В архив»; primary «Сохранить изменения» на всю ширину | Подтверждён | editor actions/primary CSS | E2E:P20 exact labels; E2E:payment width |
| Root/sheet без горизонтального overflow | Подтверждён | MobileSheet / scoped CSS | mobile-layout + E2E:payment 390/393/landscape/1440 |
| Редактор/карточка прокручиваются, footer не перекрывает поля | Подтверждён | MobileSheet header/body/footer | mobile-layout editor/Подробнее; expectSheetLayout |
| Lock/inert/pointer overlay снимаются после закрытия | Подтверждён | shared ModalScrollLock / MobileSheet cleanup | E2E:payment expectOverlayReleased; оба financial-scenarios |
| Parts создают реальные ledger movements | Подтверждён | ledger.transactionEntries | unit:P20; E2E:P20 |
| Allocations только аналитика, без движений/остатков/удвоения | Подтверждён | categoryHierarchy analytical projection; ledger ignores allocations | categoryAllocations unit; category-allocations E2E; unit:P20 allocations equality |
| Валидаторы allocations и payments независимы | Подтверждён | editor allocationMatchesTotal vs paymentPartsError | category-allocations E2E; E2E:payment malformed split; code review |
| Компенсации независимы от allocations | Подтверждён | expenseCompensationSummary uses linked reimbursement | unit:P20 three/allocated; E2E:payment FX with allocations |
| Оба исходных E2E и timezone-safe date-only сохранены | Подтверждён | original P20 spec; lib/dateOnly | E2E:P20 2/2; dateOnly unit suite |

## Фактический baseline

Проверенный продуктовый head: `703bc05f3c084b5cf8354e42abb801d229188d01`; последующий documentation commit не меняет выполняемый код. Node 24.14.0, npm 11.9.0, lockfile сохранён.

| Проверка | Фактический результат |
|---|---|
| Unit | 48 файлов, 295 обнаружено, 295 passed, 0 failed, 0 skipped; runner 369.829958 ms, команда 1.312 s |
| npm ci | PASS, существующий package-lock, без обновления версий |
| git diff --check | PASS для product range и рабочего diff |
| typecheck | PASS, 0.764 s после commits |
| lint | PASS, 1.185 s после финального test commit; существующий script = tsc --noEmit, это не ESLint |
| Production build | PASS, 13.910 s; только локальная сборка, без deploy |
| Полный E2E | 14 spec-файлов, 574 cases (82 сценария × 7 проектов), 234 passed / 6 failed / 334 skipped / 0 flaky, 134.553 s |
| Targeted consolidation | 322 cases: 122 passed / 0 failed / 200 skipped, 65.733 s |
| Расширенные payment invariants | 28 cases: 16 passed / 0 failed / 12 skipped, 6.725 s команда |
| npm audit --omit=dev | exit 1, 11 пакетов (2 critical / 6 high / 3 moderate), 4.038 s |

Исходный повторный прогон `4f6376e`: 48 unit файлов, 292/292 passed; полный E2E — 518 cases, 176 passed / 44 failed / 298 skipped, 408.714 s команда. Все 44 падения повторились отдельным `--last-failed` прогоном (329.759 s). Исторические 40 не использовались как актуальный результат.

Изменение unit baseline относительно canonical: 284 → 295 (+11), файлов 43 → 48. Из исходной консолидации +8: `chatOperation.test.ts` +2, `forecastProjection.test.ts` +2, `categoryAllocations.test.ts` +1, `receiptValidation.test.ts` +1, `compactText.test.ts` +1, `iosOrientationHost.test.ts` +1. Текущая доработка добавила +3 в `multiAccountCompensation.test.ts` (5→8): validation matrix, stale/rejected commit retry, three payments/allocations/legacy reimbursement. Таким образом, отличие от 292 объяснено тремя целевыми тестами, а не предположением о прежнем прогоне.

Новые E2E: `payment-invariants.spec.ts` — 4 сценария (16 исполнений); `qa-scopes.spec.ts` — 4 сценария (4 исполнения). 56 новых cases в 7-project matrix, из них 20 executed и 36 skipped по новым целевым viewport. Старые skip-условия не расширялись. Всего 334 skipped = 298 существующих + 36 новых viewport exclusions.

### Targeted результаты по scope

| Файл/scope | Passed | Failed | Skipped |
|---|---:|---:|---:|
| `multi-account-compensation.spec.ts` | 2 | 0 | 12 |
| `payment-invariants.spec.ts` | 16 | 0 | 12 |
| `assistant-rules.spec.ts` | 7 | 0 | 35 |
| `mobile-layout.spec.ts` | 93 | 0 | 103 |
| `qa-scopes.spec.ts` | 4 | 0 | 24 |
| `category-allocations.spec.ts` | 1 | 0 | 6 |
| `device-storage.spec.ts` | 1 | 0 | 6 |
| `financial-scenarios.spec.ts` | 2 | 0 | 5 |
| `change-digest.spec.ts` | 4 | 0 | 10 |
| `mobile-ux.spec.ts` | 91 | 0 | 84 |
| `moneyok-import.spec.ts` | 2 | 0 | 5 |

Таблица использует финальный полный прогон; обязательный targeted batch запускался отдельно (122/0/200), затем дополнительный payment batch (16/0/12). `qa-scopes` включает chat correction, batch, forecast projection и real receipt handler через browser interception; compact text покрыт unit/mobile-layout/payment layout; IndexedDB migration — device-storage.

### Каждое оставшееся падение

| Файл | Сценарий | Project | Фактическая ошибка | Отдельно | Категория / действие |
|---|---|---|---|---|---|
| `financial-events.spec.ts` | Plan shows deterministic product events, notifications and review queue without overflow | iphone-390 | generated-events не найден; toBeVisible, 7 s | Да, отдельный прогон файла и исходный --last-failed | Устаревшее ожидание теста к удалённому UI; согласовать новый acceptance flow, сохранить текущий тест до решения |
| `financial-events.spec.ts` | review item can be resolved without changing ledger data | iphone-390 | review-queue summary не найден; click timeout, 30 s | Да, отдельный прогон файла и исходный --last-failed | Устаревшее ожидание теста к удалённому UI; согласовать новый acceptance flow, сохранить текущий тест до решения |
| `financial-events.spec.ts` | Plan shows deterministic product events, notifications and review queue without overflow | iphone-393 | generated-events не найден; toBeVisible, 7 s | Да, отдельный прогон файла и исходный --last-failed | Устаревшее ожидание теста к удалённому UI; согласовать новый acceptance flow, сохранить текущий тест до решения |
| `financial-events.spec.ts` | review item can be resolved without changing ledger data | iphone-393 | review-queue summary не найден; click timeout, 30 s | Да, отдельный прогон файла и исходный --last-failed | Устаревшее ожидание теста к удалённому UI; согласовать новый acceptance flow, сохранить текущий тест до решения |
| `financial-events.spec.ts` | Plan shows deterministic product events, notifications and review queue without overflow | desktop-1440 | generated-events не найден; toBeVisible, 7 s | Да, отдельный прогон файла и исходный --last-failed | Устаревшее ожидание теста к удалённому UI; согласовать новый acceptance flow, сохранить текущий тест до решения |
| `financial-events.spec.ts` | review item can be resolved without changing ledger data | desktop-1440 | review-queue summary не найден; click timeout, 30 s | Да, отдельный прогон файла и исходный --last-failed | Устаревшее ожидание теста к удалённому UI; согласовать новый acceptance flow, сохранить текущий тест до решения |

Доказательство: `5a4a992ddfbb3db2a57adbb25101a878ef426cff` (20 августа, предок PR №3) удалил mount `<UpcomingEvents>` при упрощении Plan. `ReviewQueue` и generated-events были вложены в этот компонент; текущий Plan показывает `Forecasts`. Нет ни регрессии этого mount в PR №5, ни эквивалентного нынешнего UI для resolve review item. Возвращать удалённую продуктовую поверхность или удалять тесты без отдельного решения в рамках консолидации не стали. Датированные fixtures этого старого файла также нуждаются в обновлении после выбора нового acceptance flow. Это не flaky и не ошибка production данных.

### Два исторических scroll-lock падения

`financial-scenarios.spec.ts` / «Кэш уточняет кредитный сценарий, сохраняет snapshot и не создаёт реальный кредит» — iPhone390 PASS, iPhone393 PASS. После details закрывается только child sheet, assistant parent удерживает lock; после окончательного закрытия формы — 0 overlay, нет data-scroll-locked/inert. Focus и scroll восстановлены. Старое описание «реальный UI debt» отозвано на основании повторного воспроизведения и lifecycle assertions.

### Разбор всех исходных 44 падений

| Файл | Сценарий | Project | Причина / итог |
|---|---|---|---|
| `change-digest.spec.ts` | показывает значимый digest, раскрывает группу и не повторяет прочитанное | iphone-390 | Устаревший digest card selector, теперь notification bell; PASS |
| `change-digest.spec.ts` | настройки скрывают мелкие операции и изменения выбранного счёта | iphone-390 | Устаревший digest card selector, теперь notification bell; PASS |
| `change-digest.spec.ts` | показывает значимый digest, раскрывает группу и не повторяет прочитанное | iphone-393 | Устаревший digest card selector, теперь notification bell; PASS |
| `change-digest.spec.ts` | настройки скрывают мелкие операции и изменения выбранного счёта | iphone-393 | Устаревший digest card selector, теперь notification bell; PASS |
| `financial-events.spec.ts` | Plan shows deterministic product events, notifications and review queue without overflow | iphone-390 | Удалённый legacy UI, остаётся в таблице выше |
| `financial-events.spec.ts` | review item can be resolved without changing ledger data | iphone-390 | Удалённый legacy UI, остаётся в таблице выше |
| `financial-events.spec.ts` | Plan shows deterministic product events, notifications and review queue without overflow | iphone-393 | Удалённый legacy UI, остаётся в таблице выше |
| `financial-events.spec.ts` | review item can be resolved without changing ledger data | iphone-393 | Удалённый legacy UI, остаётся в таблице выше |
| `financial-events.spec.ts` | Plan shows deterministic product events, notifications and review queue without overflow | desktop-1440 | Удалённый legacy UI, остаётся в таблице выше |
| `financial-events.spec.ts` | review item can be resolved without changing ledger data | desktop-1440 | Удалённый legacy UI, остаётся в таблице выше |
| `financial-scenarios.spec.ts` | Кэш уточняет кредитный сценарий, сохраняет snapshot и не создаёт реальный кредит | iphone-390 | Устаревшее ожидание lock при открытом parent overlay; PASS |
| `financial-scenarios.spec.ts` | Кэш уточняет кредитный сценарий, сохраняет snapshot и не создаёт реальный кредит | iphone-393 | Устаревшее ожидание lock при открытом parent overlay; PASS |
| `mobile-ux.spec.ts` | уважает reduced motion | iphone-393 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | снимает новую IA и ключевые формы | iphone-393 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | сохраняет старые URL через compatibility redirect | iphone-375 | Окружение: localhost vs 127.0.0.1 IndexedDB origin; PASS |
| `mobile-ux.spec.ts` | открывает и закрывает одноручный bottom sheet жестом | iphone-375 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | создаёт расход, доход и перевод из одного действия | iphone-375 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | не создаёт дубль при двойном нажатии | iphone-375 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | предлагает установку PWA только после первой сохранённой ценности | iphone-375 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | защищает несохранённую форму | iphone-375 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | создаёт прогноз и подтверждает ожидаемое событие | iphone-375 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | сохраняет старые URL через compatibility redirect | iphone-390 | Окружение: localhost vs 127.0.0.1 IndexedDB origin; PASS |
| `mobile-ux.spec.ts` | открывает и закрывает одноручный bottom sheet жестом | iphone-390 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | создаёт расход, доход и перевод из одного действия | iphone-390 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | не создаёт дубль при двойном нажатии | iphone-390 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | предлагает установку PWA только после первой сохранённой ценности | iphone-390 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | защищает несохранённую форму | iphone-390 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | создаёт прогноз и подтверждает ожидаемое событие | iphone-390 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | сохраняет старые URL через compatibility redirect | iphone-393 | Окружение: localhost vs 127.0.0.1 IndexedDB origin; PASS |
| `mobile-ux.spec.ts` | открывает и закрывает одноручный bottom sheet жестом | iphone-393 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | создаёт расход, доход и перевод из одного действия | iphone-393 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | не создаёт дубль при двойном нажатии | iphone-393 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | предлагает установку PWA только после первой сохранённой ценности | iphone-393 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | защищает несохранённую форму | iphone-393 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | создаёт прогноз и подтверждает ожидаемое событие | iphone-393 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | сохраняет старые URL через compatibility redirect | iphone-430 | Окружение: localhost vs 127.0.0.1 IndexedDB origin; PASS |
| `mobile-ux.spec.ts` | открывает и закрывает одноручный bottom sheet жестом | iphone-430 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | создаёт расход, доход и перевод из одного действия | iphone-430 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | не создаёт дубль при двойном нажатии | iphone-430 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | предлагает установку PWA только после первой сохранённой ценности | iphone-430 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | защищает несохранённую форму | iphone-430 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `mobile-ux.spec.ts` | создаёт прогноз и подтверждает ожидаемое событие | iphone-430 | Устаревший quick-add/forecast UI либо synthetic pointer fixture; обновлён актуальный interaction с проверкой state; PASS |
| `moneyok-import.spec.ts` | Money OK автоматически использует специальный импорт и повтор не меняет данные | iphone-393 | Snapshot deposit account не является FinancialProduct; проверены все18 accounts/balances и повторный импорт; PASS |
| `moneyok-import.spec.ts` | Money OK автоматически использует специальный импорт и повтор не меняет данные | desktop-1440 | Snapshot deposit account не является FinancialProduct; проверены все18 accounts/balances и повторный импорт; PASS |

Промежуточные диагностические прогоны сохраняются локально. Ошибки новых test selectors (amount DOM/account recent rows и неоднозначное совпадение title расхода с reimbursement) исправлены точными selectors без ослабления финансовых assertions; полный suite после этих исправлений выполнен заново. Snapshots автоматически не обновлялись.

## iOS

Xcode 26.6 (17F113). `xcodebuild -list -json`, `plutil -lint project.pbxproj` — PASS. Оба schemes `App` и `FinOKWidgets`: Simulator build `CODE_SIGNING_ALLOWED=NO` — PASS (20.520s и 4.331s). Host target и extension собраны; extension embedded в App. Bundle IDs `app.finok.mobile` / `app.finok.mobile.widgets`; обе entitlements используют `group.app.finok.mobile.widgets`. Bridge включён в PBX Sources и Main.storyboard; native transition вызывает общие web viewport events после завершения UIKit transition. Unit `iosOrientationHost` также PASS.

Первоначальный build без подготовки assets завершился ошибкой отсутствующих `public`, `config.xml`, `capacitor.config.json`. После статического export и `npm run ios:sync` оба build успешны. Статический export использовал локальный API URL, приложение не запускалось; Production не вызывался. Нативная ротация на устройстве, реальная клавиатура, signing/install, delivery виджетов и App Group runtime roundtrip не проверялись. Автоматический mobile-layout проверяет visualViewport/layout, не физическую клавиатуру iOS.

`Package.resolved` сгенерирован локально; обязательность для продукта не доказана, в PR №5 не включён. package-lock.json не изменён.

## npm audit --omit=dev

Результат: exit 1, **11 уязвимых пакетов: 2 critical, 6 high, 3 moderate**. Это число пакетов, не число advisory. Никакие audit fix/update/major/lockfile операции не выполнялись. Дерево восстановлено через npm ci по существующему lockfile. Ниже статическая оценка достижимости; отсутствие вызовов в исходниках не доказывает отсутствие уязвимого framework endpoint.

| Пакет / версия | Severity / связь | Runtime и применимость к FinOK | Исправление; breaking |
|---|---|---|---|
| `@capacitor/ios 8.4.2` | critical, direct | Реальный native runtime. Внутренний HTTP proxy присутствует даже без enabled CapacitorHttp. Для эксплуатации нужна навигация по вредоносной ссылке внутри WebView. Рендеринга user-controlled HTML/links в просмотренном UI не найдено, но библиотечная поверхность присутствует. | [GHSA-rvm3-566m-v7fv](https://github.com/advisories/GHSA-rvm3-566m-v7fv): 8.4.3; patch, без major |
| `next 15.5.21` | critical, direct | Production web server. Windows RCE неприменим к текущей macOS/Linux среде; Server Actions в source не найдены. Image optimization endpoint существует; remotePatterns/dangerouslyAllowSVG не включены, next/image не используется, публичные изображения фиксированы, route загрузки чеков не сохраняет файлы в public. Это уменьшает достижимость, но не основание считать framework безопасным. SSG/ISR cache risks требуют отдельной deployment-specific оценки. | [SVG](https://github.com/advisories/GHSA-2464-fhr4-w9xw), [AVIF](https://github.com/advisories/GHSA-2xp9-vwfh-vxw4), [Actions](https://github.com/advisories/GHSA-p3m5-59mp-jv5r): Next 15.5.28 закрывает перечисленные direct advisories; patch, major не требуется. Проверить transitive sharp после обновления. |
| `sharp 0.34.5` | high, transitive via Next | Библиотека image optimizer на сервере; FinOK не импортирует sharp и не декодирует загруженные чеки на сервере. Уязвимые libvips/libheif/librsvg остаются в dependency tree; условия image endpoint те же. | [librsvg](https://github.com/advisories/GHSA-wq5f-xc86-pv6w): 0.35.5 (также закрывает предыдущие libvips/libheif). Переход 0.34→0.35 потенциально breaking по semver 0.x; Next major не обязателен. |
| `@xmldom/xmldom 0.9.10` | high, transitive via CLI→plist | Native build/sync tooling, не импортируется web/API; обрабатывает project XML. Пользовательский XML из импортов сюда не передаётся. | [исправления 0.9.12](https://github.com/advisories/GHSA-6gmq-8vp8-gcm6); patch, major не требуется |
| `brace-expansion 5.0.8` | high, transitive via CLI→rimraf→glob→minimatch | CLI glob processing, не пользовательские API/ledger. Нет пути финансового input к brace expansion. | [5.0.12](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr) закрывает полный текущий набор; patch, без major |
| `nanoid 3.3.16` | high, transitive via Next→PostCSS | Build chain; приложение использует crypto.randomUUID, custom generator с size=0 не найден. | [3.3.18](https://github.com/advisories/GHSA-2v37-7h3g-55p8); patch, без major |
| `postcss 8.4.31` | high, transitive via Next | Сборка CSS; нет обработки пользовательского CSS/sourceMappingURL. Достижим для вредоносного build input, не обычной финансовой операции. | [8.5.23](https://github.com/advisories/GHSA-fxqj-rqcc-2cmp); minor без major, проверить pinned tree Next |
| `source-map-js 1.2.1` | high, transitive via PostCSS | Build-time source maps; API не принимает/не разбирает произвольные source maps. | [1.2.2](https://github.com/advisories/GHSA-68fv-2mgg-jv7q); patch, без major |

Три moderate пакета — `glob`, `minimatch`, `rimraf` в Capacitor CLI chain. Отдельный dependency PR обязателен перед production release; эта задача намеренно не меняет зависимости.

## Безопасность публикации

Codex Security immutable review `3fa9e1d..4f6376e`: 39 текстовых путей, все девять commits, 0 findings; scan `3f1c0a76-4ac4-4670-ac9a-b6ea4c7a68de` завершён. Это ограниченный secrets/private-data review, не исчерпывающий vulnerability audit. Новый diff повторно проверен перед push: 0 credential-pattern candidates; ручная проверка подтверждает только source, synthetic tests и документацию, без секретов/реальных финансовых записей/PNG. Синтетический placeholder key в receipt E2E существует только в тестовом node process и служит для достижения validator; malformed bytes отклоняются до model call. Фактический handler вызывается через intercepted browser transport. Реальный OCR/network provider не тестировался и не использовался.

## Воспроизведение

Чистый изолированный worktree, без .env и пользовательских storage. Node/npm и lockfile как в протоколе прогона. `npm ci --no-audit --no-fund`, затем в очищенном окружении без service credentials: `NEXT_PUBLIC_SYNC_ENABLED=false NEXT_PUBLIC_API_BASE_URL='' npm run build`; `npm run typecheck`; `npm run lint`; `npm test`; `npm run test:e2e -- --config=playwright.preflight.config.ts`. JSON reporter можно направить через `PLAYWRIGHT_JSON_OUTPUT_NAME`, test outputs через `FINOK_E2E_OUTPUT_DIR` во внешний каталог.

Preflight config отказывается запускаться при обнаружении service env/.env, использует только localhost:3315 и `reuseExistingServer:false`. Новый browser context и synthetic IndexedDB fixtures отделены от пользовательского профиля. Для iOS: `NEXT_OUTPUT=export NEXT_PUBLIC_API_BASE_URL=http://localhost:3315 npm run build`, `npm run ios:sync`, затем xcodebuild обеих schemes с generic iOS Simulator destination. Перед web E2E снова выполнить обычный `npm run build` с выключенным sync. Не публиковать generated screenshots/native assets после проверок.

## Rollback и следующий шаг

До merge — оставить PR Draft. После merge — обычный revert логических commits/merge commit в отдельной ветке, без force/reset и без преобразования пользовательских данных. Canonical и preservation остаются независимыми точками восстановления; исходный overlay и технический backup сохранены.

Рекомендуемая последовательность будущих merge: сначала PR №5 → agent/prepare-vercel, затем документационный PR №4 → agent/prepare-vercel; повторить общий baseline на объединённом head, затем PR №3 → main только по отдельному решению владельца. До production release выполнить отдельный dependency PR и пересмотр оставшихся legacy events expectations. Stage 01 в этой задаче запрещён и не начат. Сам факт merge трёх PR не заменяет приёмку baseline и устранение/формальное принятие оставшихся ограничений.

## Итоговый статус

**NOT READY** для безусловного merge всей цепочки в main и старта Stage 01: полный suite содержит 6 legacy acceptance failures, dependencies имеют 2 critical / 6 high пакетов. Исправленные financial/QA scopes проходят проверки; PR №5 остаётся Draft для review. Нужны отдельное решение по устаревшему events/review acceptance и разрешённая отдельная dependency-задача. После будущего merge PR №5/№4/№3 Stage 01 автоматически не начинается.

## Добавленные commits

- `dbed66f` — валидация split, атомарный отказ/retry, точная сумма editor, full payment labels и regression tests.
- `a734d74` — текущая навигация, overlay lifecycle, Money OK assertions и isolated preflight config.
- `3254ea4` — E2E chat correction/batch, forecast projection, receipt rejection.
- `703bc05` — ожидание стабильной позиции sheet handle; 20/20 повторов жеста.
- `20ccba4` — фактический протокол и superseding note к исторической QA-документации.

## Исключённые PNG исходного overlay

Причина для каждого: не включать автоматически старые QA screenshots/generated artifacts; оригиналы сохранены, приватность изображений не требуется предполагать. Копии остаются только в локальном backup.

| Путь | Размер, bytes | SHA-256 |
|---|---:|---|
| `artifacts/account-types-stage1-2026-08-10/iphone-393-type-change.png` | 202525 | `ffc299fd8abba3f01e5aef064916757767669b11a805917facaa22fccaffc7c1` |
| `artifacts/credit-products-stage3-2026-08-11/iphone-393-credit-card.png` | 338041 | `631b47236132fe4a6dc134d6f494c2f3b35a1a4f09cf5f69fe1098733dbacdc8` |
| `artifacts/financial-scenarios-2026-08-13/iphone-393-calculated.png` | 314011 | `625b750311cefd16755b2f048ebba4026f81d40a136abe40e04da2a4d4def180` |
| `artifacts/financial-scenarios-2026-08-13/iphone-393-details.png` | 274105 | `f68572c07b40470162ddb6c3df9591107e06f56cf1c7439355fd65b27645fc09` |
| `artifacts/mobile-regression-2026-08-10/transaction-edit-iphone-393.png` | 169297 | `3812070a78a8d871fa9b66cdfa7bca90ac416cc1a4d18587ed2b7107aea757c4` |
| `artifacts/mobile-ux/after/desktop-1440.png` | 159827 | `347e4955dd0b04a6f23832e09d9da3e521d0706bff9310158d11da8f9b151a7b` |
| `artifacts/mobile-ux/after/operations-393.png` | 196745 | `317c572bac0f02f9f93f90d760a8d5a7e004273c65c9c026393828634ee314d0` |
| `artifacts/mobile-ux/after/quick-add-393.png` | 300597 | `f3fdbac433e7d0537584a583fbf4ea03009ee872418188514e814c33f5fde2ed` |
| `artifacts/mobile-ux/after/smart-import-review-393.png` | 250421 | `b6d15318210d5b6731b5a1cb8d6a8fbc4a34c7010dc1a8c77b93d6b5b763f06e` |
| `artifacts/mobile-ux/after/today-393.png` | 420883 | `58cc4c523201ec5b03900415b970d2e8b268ad15b58fcb7e6bcb23f657bb5638` |
| `artifacts/mobile-ux/audit/after-chat-393.png` | 112936 | `fcdfec287872656c2c772de31f9ee2c8cb57aa65f0378fdaf40ba3ff7306a9a8` |
| `artifacts/mobile-ux/audit/after-chat-keyboard-393.png` | 117280 | `58fddc2a9e0acdb05105d403c6c4340ab347660a8fcdf0ab12dbe9b19d53970f` |
| `artifacts/mobile-ux/audit/after-deposit-expanded-393.png` | 171749 | `1a8b3fa5189f8ff203b89f6afbb717af2601feac6ebb5b456becf7244aabdf9c` |
| `artifacts/mobile-ux/audit/after-nav-scroll-393.png` | 204568 | `075c989414687c3ebdae58027de71a456d71b215e189653a1200604e31e39448` |
| `artifacts/operation-drafts-2026-08-21/iphone-393.png` | 245408 | `fcbc67e956c41434d13ff54520c7d3cf288ccd0dbf56e93d0d1037a801fce72f` |

Поздние test-generated screenshots также не включены в продуктовый diff, а локально сохранены в evidence/generated-screenshots.


## Архитектурный контекст Stage 00

Сохранён из проверенного локального документа 6e01041. Эти области не менялись consolidation diff, кроме явно описанной receipt validation. Vercel/production runtime в текущем прогоне не инспектировался и не изменялся. Stage 01 должен отдельно определить acceptance и server contracts; нынешняя синхронизация целого snapshot не является серверной финансовой моделью.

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


## 5. API routes и серверная граница

| Route | Метод | Назначение | Текущая защита | Основной риск |
|---|---|---|---|---|
| `/api/ai/parse` | POST | Разбор финансовой команды через OpenAI | Нет app auth/rate limit | Cost abuse, передача финансового текста неавторизованным клиентом |
| `/api/ai/receipt` | POST | OCR/анализ чека, лимит 10 MB | Нет app auth/rate limit; consolidation проверяет MIME и magic bytes | Cost abuse остаётся; проверка сигнатуры уменьшает риск spoofed upload |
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
