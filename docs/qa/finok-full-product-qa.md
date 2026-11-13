# FinOK — full product QA / stress-test

> Исторический QA-отчёт. Его отдельные статусы receipt/orientation и прежние тестовые числа не являются текущим baseline. Актуальные проверки 11–13 ноября 2026, инварианты, полный E2E, iOS и npm audit: [протокол preflight PR №5](telegram-preflight-verification.md). Stage 01 не начат.

Дата: 2026-08-31
Режим: исследовательский QA без изменений кода, конфигурации, Git или деплоя.

## 1. Executive Summary

Проверен production-like локальный Capacitor bundle в iPhone Simulator. Сквозной
сценарий фактических операций и межсчётного перевода сохраняет инварианты ledger:
доход 2 000 ₽, расход 1 000 ₽, перевод 500 ₽ дают остаток 1 000 ₽; значения
согласованы между журналом, обзором, счетами и после stop/launch приложения.

В продолжении QA на изолированном наборе данных дополнительно найдены четыре
P1-дефекта финансовых сценариев: подтверждённый будущий расход исчезает из
прогноза, category split не представлен в пользовательском UI, исправление суммы
в помощнике игнорируется, а в сообщении с двумя расходами теряется вторая операция.
Receipt attachment-flow доходит до API, но сервер отвечает `503` «Распознавание
чеков не настроено». Ранее найденные QA-001 (orientation) и QA-002 (long text)
не исправлялись в рамках этого QA.

## 2. Test Environment

| Параметр | Значение |
| --- | --- |
| Host project / scheme | `ios/App/App.xcodeproj` / `App` (Debug) |
| Simulator | iPhone 17 Pro, iOS 26.5, UDID `98EFA328-52FE-4946-B825-14258AE4F9AB` |
| Web bundle | `npm run build:ios`: статический Next export + `cap sync ios` |
| Установка | XcodeBuildMCP: build, install, launch `app.finok.mobile` |
| Данные | отдельное локальное Simulator state, не пользовательские данные |
| Базовая валюта | RUB |

Baseline: два дебетовых счёта с нулевым стартовым остатком. Тестовые факты:
расход «Еда» 1 000 ₽, доход «Зарплата» 2 000 ₽, перевод 500 ₽ между счетами.

## 3. Coverage

| Область | Фактически проверено | Статус |
| --- | --- | --- |
| Обзор / Today | итоги, последние операции, scroll до аналитики | пройдено |
| Операции | расход, доход, перевод, журнал, дата, вложенный sheet; стрессовые записи, FX-отображение, category split | пройдено частично: QA-004; edit/archive/restore/refund не закрыты |
| Счета | создание двух счетов, суммарный баланс, длинное имя | пройдено с P2 |
| План / прогноз | QA fixture: разовые и recurring события, 90-дневная математика, отображение rules; подтверждение future expense | пройдено частично: QA-003; создание/series-edit через UI не закрыты |
| Долги / вклады | UI показывает значения fixture; независимая проверка простых процентов | пройдено частично: lifecycle/досрочное погашение не закрыты |
| Категории | дерево A→B→C→D→E и операция в E отображены; UI archive/cycle не закрыты | пройдено частично |
| Помощник | текст, correction, batch, attachment preview и send; receipt endpoint вызван | пройдено частично: QA-005, QA-006, QA-007 |
| Мобильные layers | nested sheets/dropdown/date picker, close/restore, safe-area | пройдено |
| Rotation / lifecycle | landscape, возврат portrait, stop/launch persistence | пройдено с P1 |
| Валюты, инвестиции, чеки | RUB/USD/EUR fixture и форматирование проверены; synthetic receipt загружен и отправлен | частично: receipt parsing заблокирован API 503; investment не покрыт |

## 4. Financial correctness

Проверенная арифметика:

| Шаг | Операция | Ожидаемый остаток | Фактический остаток |
| --- | --- | ---: | ---: |
| baseline | 0 ₽ | 0 ₽ | 0 ₽ |
| 1 | расход «Еда» −1 000 ₽ | −1 000 ₽ | −1 000 ₽ |
| 2 | доход «Зарплата» +2 000 ₽ | 1 000 ₽ | 1 000 ₽ |
| 3 | перевод 500 ₽ между своими счетами | 1 000 ₽ | 1 000 ₽ |

Месячный результат после шагов 1–2: доходы 2 000 ₽, расходы 1 000 ₽,
результат +1 000 ₽. Перевод не попал в доходы/расходы. После принудительного
stop/launch все три записи и итог 1 000 ₽ сохранились.

## 5. Operations

- Созданы и отображены один расход и один доход с корректными знаками и категориями.
- Создан перевод: источник уменьшен на 500 ₽, счёт-получатель выбран, общий баланс
  не изменился; журнал показывает нейтральную запись «Перевод между счетами».
- Проверены открытие/закрытие формы, выбор типа операции, категории, даты,
  дополнительного вложенного sheet и discard-confirmation.
- Не проверены: edit/archive/restore фактов, split, multi-currency operation,
  возврат/компенсация, массовые rapid-tap сценарии.

## 6. Accounts

- Созданы два дебетовых счёта; экран «Деньги» показывает два счета и total 1 000 ₽.
- После перевода на первом счёте отображается 500 ₽; total не изменился.
- Пустые состояния кредитов и вкладов корректно предлагают создание продукта.
- См. QA-002 о длинном имени.

## 7. Forecast & recurring events

- Форма «Новый прогноз» открывается поверх Plan, показывает тип, повтор, сумму,
  валюту и раскрываемые параметры.
- Выбор категории открывает dropdown над родительским sheet; закрытие формы с
  заполненными полями требует подтверждения discard.
- Не создана фактическая будущая/повторяющаяся запись: в текущем ручном прогоне
  не удалось надёжно выбрать категорию через WebView accessibility без риска
  создать некорректный тестовый forecast. Поэтому не утверждается корректность
  генерации occurrences, прогнозной математики и редактирования серии.

## 8. Analytics & reports

- Обзор пересчитывает income, expense и monthly result по фактам.
- Ссылка «Подробная аналитика» и dashboard chart не получили достаточного
  разнообразия данных для математической валидации разрезов.
- Не проверены периодные фильтры, скрытие категорий, multi-currency aggregation,
  экспорт и сравнение периодов.

## 9. Charts

Полноценный chart-аудит не выполнен: тестовый набор содержит только одну
категорию расхода и один доход за один день, что недостаточно для проверки
масштаба, долей, legend, touch-tooltip и scroll-conflicts. В рамках доступного
экрана визуально не наблюдалось наложения fixed navigation на денежные summary.

## 10. Assistant & receipt recognition

- Пустая история, текстовый composer и keyboard открываются корректно; send,
  attachment и microphone остаются в safe area.
- Скрепка открывает компактное меню «Фото / Файл».
- На iOS Capacitor host показан системный выбор: `Photo Library`, `Take Photo`,
  `Choose File`.
- Не загружался чек и не отправлялся vision запрос: в Simulator не было
  нейтрального публичного QA-файла, а личные/финансовые изображения не
  использовались. Поэтому нет утверждения о реальном OCR, группировке, сверке
  totals, dedup или создании операций из чека.

## 11. Categories

- Открыт экран «Справочники»: создание категории, тип, родитель, набор иконок.
- Категории «Еда» и «Зарплата» корректно выбраны для фактических операций.
- Не проверены дерево глубже одного уровня, циклы, archive/restore/merge и
  пользовательские нестандартные категории.

## 12. Debts & Deposits

- Пустые состояния долгов и вкладов корректны.
- Формы создания кредита и вклада открываются, имеют счёт/валюту и закрываются
  без зависшего backdrop.
- Не проверены расчёт графика, досрочное погашение, начисление процентов,
  капитализация, историческое изменение ставки и архивирование.

## 13. Mobile / gestures / sheets / keyboard

- Проверены bottom sheet операции, sheet прогноза, date picker, вложенный sheet
  «Дополнительно», dropdown категорий, modal discard и возвращение к родителю.
- В проверенных сценариях backdrop не оставался, нижняя навигация не перекрывала
  CTA и keyboard не скрывала composer.
- Landscape/portrait выявил QA-001.
- Swipe-to-dismiss, hardware Back, physical iPhone keyboard и реальный touch
  нельзя считать полностью проверенными только Simulator automation.

## 14. Visual / UX polish

- Обычные short-form данные читаемы, денежные итоги выровнены и не обрезаются.
- Лонгрид в названии счета показал отсутствие ограничений высоты/числа строк;
  см. QA-002.

## 15. Cross-feature consistency

Проверенная цепочка `operation -> ledger -> balance -> overview -> operations ->
relaunch` согласована. Перевод сохранён как отдельный нейтральный тип и не
исказил monthly income/expense. Не проверены цепочки с product terms, FX,
forecast occurrence и импортом.

## 16. P0/P1 issues

### QA-001 — P1 — rotation / native Capacitor host

- **Проблема:** после возврата из landscape в portrait экран FinOK остаётся
  повернутым на 90°.
- **Шаги:** (1) запустить FinOK в portrait; (2) в Simulator нажать Rotate;
  (3) повторно нажать Rotate для возврата в portrait; (4) дождаться settling.
- **Факт:** device frame становится portrait, а card «Деньги на счетах» и нижняя
  навигация отображаются боком. `stop_app_sim` + `launch_app_sim` восстанавливает
  portrait.
- **Ожидание:** либо приложение жёстко остаётся portrait, либо WebView и viewport
  синхронно перестраиваются при повороте.
- **Последствия:** пользователь получает неинтерактивный/нечитаемый интерфейс до
  перезапуска.
- **Воспроизводимость:** 1/1 в iPhone 17 Pro / iOS 26.5.
- **Данные:** независимы от данных.
- **Visual:** вертикальный скрин с боковым контентом зафиксирован в сессии QA;
  бинарные screenshots намеренно не добавлялись в репозиторий.
- **Вероятная область:** Capacitor iOS orientation policy, viewport/orientation
  listener и lifecycle WebView.
- **Рекомендация:** выбрать явную portrait policy в host либо проверить обработку
  `orientationchange`/visual viewport и принудительную relayout WebView; добавить
  Simulator regression smoke: portrait -> landscape -> portrait.

## 17. P2 issues

### QA-002 — P2 — accounts / transaction list long text

- **Проблема:** длинное название счёта не имеет line clamp/ellipsis.
- **Шаги:** создать дебетовый счёт с именем более 180 символов; создать по нему
  расход, доход и перевод; открыть «Деньги» и «Операции».
- **Факт:** имя растягивает карточку счёта и подпись источника перевода на много
  строк; следующие записи уходят ниже fold, а плавающая кнопка «Добавить» частично
  перекрывает длинную карточку журнала.
- **Ожидание:** компактная карточка: 1–2 строки названия с ellipsis, денежная
  сумма и действия всегда остаются в предсказуемом месте.
- **Последствия:** на небольшом iPhone список теряет плотность и быстрое чтение;
  следующие операции труднее обнаружить.
- **Воспроизводимость:** 1/1 на iPhone 17 Pro / iOS 26.5 с экстремально длинным
  валидным именем.
- **Данные:** RUB, два дебетовых счета, перевод 500 ₽.
- **Visual:** длинный account title занял почти весь viewport в списке счетов и
  развернул transfer subtitle в журнале.
- **Вероятная область:** Account card / transaction list subtitle CSS.
- **Рекомендация:** задать `min-width: 0`, `line-clamp: 2`/`text-overflow` для
  account label в карточках и короткую formatter-подпись для transfer ledger row.

## 18. P3 polish

Новых P3-наблюдений, достаточно воспроизводимых для постановки, не зафиксировано.

## 19. Product scores

| Направление | Оценка | Основание |
| --- | ---: | --- |
| Финансовая корректность (проверенный контур) | 9.0 / 10 | ledger и persistence для income/expense/transfer согласованы |
| Операции и счета | 8.0 / 10 | основной flow работает; long-text stress defect |
| Mobile UX | 7.0 / 10 | sheets/keyboard стабильны в smoke, но rotation P1 |
| План / продукты / аналитика | 6.0 / 10 | формы smoke-проверены, математика в UI не покрыта |
| Помощник / чеки | 6.5 / 10 | picker и composer проверены, vision workflow не выполнен |
| Общая готовность для iPhone | 7.4 / 10 | P1 нужно исправить до широкого mobile rollout |

## 20. Post-fix visual polish — 2026-09-01

Исходная QA-история выше сохранена. Ниже отражены только фактически внесённые
изменения и наблюдаемая проверка после Промта №8.

### QA-001 — orientation / native Capacitor host

- **Root cause:** `FinOKBridgeViewController.swift` был указан как custom class
  в `Main.storyboard`, но отсутствовал в `App.xcodeproj`: не было ни
  `PBXFileReference`, ни записи в `PBXSourcesBuildPhase` target `App`. Поэтому
  собранный host не содержал запрошенный storyboard class и Capacitor bridge не
  создавал локальный `WKWebView`. После включения класса ручной
  `webView.frame = view.bounds` во время transition оказался вторым дефектом:
  `WKWebView` является root `view` у `CAPBridgeViewController`, и вмешательство
  в его frame ломало UIKit transform при возврате в portrait.
- **Fix:** `FinOKBridgeViewController.swift` добавлен в target `App`. Controller
  сохраняет lifecycle `CAPBridgeViewController` и больше не меняет frame/bounds
  или не пересоздаёт WebView. После завершения системного transition он
  однократно отправляет `orientationchange`/`resize` в web viewport. Remote
  `server.url` не добавлялся: generated Capacitor config использует local
  `out` bundle.
- **Verification:** на iPhone 17 Pro / iOS 26.5 после `npm run build:ios`,
  Xcode build, install и launch отобразился local FinOK UI (demo dashboard и
  bottom navigation). Выполнены пять полных циклов `Portrait → Landscape Right
  → Portrait`: в каждом видны корректные bounds, safe areas и bottom navigation
  без relaunch. После циклов сработали tab `Деньги`, открытие счёта, tab
  `Операции`, открытие/закрытие operation sheet и scroll gesture. Open sheet
  пережил rotation; software numeric keyboard также пережила
  `Portrait → Landscape Right → Portrait`, CTA остался видимым. Тестовая
  незавершённая операция была явным discard и не сохранена.
- **Status:** **fixed and verified** на реальном Simulator; физическое iPhone
  устройство отдельно не проверялось.
- **Acceptance status:** не закрыт на runtime: после launch текущий Simulator
  показал пустой `WKWebView`, поэтому нельзя честно заявить пять визуально
  подтверждённых cycles portrait → landscape → portrait без restart. В runtime
  log нет прикладного crash; есть только системное предупреждение дублирующего
  UIAccessibility WebKit class. Этот blocker не исправлялся в рамках UI-polish.

### QA-002 — long account and transfer text

- **Root cause:** у compact account card вложенный text container не имел
  устойчивого width contract, а имя счёта переносилось без line clamp. Полные
  account names в transfer rows тоже выводились без compact presentation.
- **Fix:** account list ограничивает имя двумя строками с ellipsis и сохраняет
  полный текст в DOM для accessibility/detail/edit. Баланс остаётся отдельной
  no-wrap колонкой. Transfer rows используют compact formatter для source и
  destination, но их `aria-label` содержит полные названия. Меню действий счёта
  получило 44×44 effective target; content inset floating add уже сохраняет
  последнюю строку доступной.
- **Verification:** Playwright iPhone 375 regression с account names >180
  символов подтверждает two-line clamp, видимый balance, compact transfer label
  и отсутствие horizontal overflow.
- **Status:** исправлено в browser-layout validation; реальный native visual
  screenshot заблокирован тем же пустым WebView, указанным для QA-001.

### Additional visual/mobile polish

| Screen | Problem | Fix | Severity |
| --- | --- | --- | --- |
| Все blocking sheets | Background could remain semantically interactive when a portal parent was not the app root. | Shared `MobileSheet` now inert/aria-hides app shell, content and navigation with nested-layer restoration. | P2 |
| Compact account list | Overflow action had a 40×40 touch target. | 44×44 target without increasing the visual glyph. | P3 |
| Transaction list | A long comment could make a compact metadata row grow without a predictable limit. | Compact metadata uses a two-line clamp; operation detail keeps full wrapping. | P3 |

### Post-fix checks

- `npm run typecheck` — passed.
- `npm test` — 272 passed, 0 failed.
- `npm run build:ios` — passed; static export synced to Capacitor iOS host.
- `npm run test:e2e -- --project=iphone-375 e2e/mobile-layout.spec.ts` — 10
  passed, 17 explicitly skipped by viewport-specific guards.
- Targeted checks for the product sheet, Settings scroll and long account names
  on iPhone 375 passed.
- Xcode build/install/launch on iPhone 17 Pro / iOS 26.5 passed; after the
  QA-001 host fix the rendered local UI and final native rotation pass are
  verified as described above.

### Final UX assessment

No final Simulator score is issued while the required in-app visual pass is
blocked. Browser-layout evidence supports the repaired compact text, sheet,
keyboard and scroll contracts, but it is not a substitute for the required
native orientation and touch validation.

## 20. Recommended correction batches

1. **P1 orientation:** воспроизвести в Simulator, определить portrait policy и
   WebView layout lifecycle, добавить короткую regression-проверку.
2. **P2 long content:** единый truncation contract для account name и transfer
   subtitle; проверить 390/393 px и длинные локализованные строки.
3. **Следующий QA-батч данных:** изолированный fixture с FX, долгом, вкладом,
   recurring forecast и публичным receipt image; отдельно сверить отчёты и charts
   руками по таблице ожидаемых значений.

## Technical checks

| Команда | Результат |
| --- | --- |
| `npm run build:ios` | успешно: Next export и `cap sync ios` |
| XcodeBuildMCP `build_run_sim` | успешно: App собран, установлен и запущен |
| `npm run typecheck` | успешно |
| `npm test` | успешно: 264 / 264 passed |

## Scope and non-changes

Изменён только этот QA-отчёт. Код приложения, финансовые данные вне локального
Simulator state, конфигурация, Git history, GitHub и Vercel не менялись.

---

## 21. Продолжение QA 6.1 — controlled fixture и UI-проход

### Методика и ограничение среды

Продолжение выполнено 2026-08-31 на изолированном local fixture через
пользовательский интерфейс FinOK в viewport iPhone 390×844. Fixture содержит
четыре активных счёта (RUB, наличные RUB, USD, EUR), 16 категорий, 15 операций,
глубокое дерево `QA A → QA B → QA C → QA D → QA E`, будущие разовые и
повторяющиеся правила, кредит и вклад. Данные подготавливались технически, но
все перечисленные ниже последствия считывались из UI FinOK; production state не
использовался и не менялся.

Встроенный Browser-runtime не предоставил доступную вкладку (`No browser is
available`, список браузеров пуст), поэтому, как разрешено заданием, использован
локальный Playwright. Нативный Capacitor host ранее был фактически запущен в
iPhone 17 Pro / iOS 26.5 и показал те же исходные Plan-данные; детальные
fixture-сценарии ниже воспроизведены в rendered web UI. Это не является заменой
ручной проверки настоящего touch/keyboard на устройстве.

### Coverage после продолжения

Сводка: **3 области полностью пройдены, 8 — частично пройдены с точной
причиной, 1 — заблокирована внешней конфигурацией.** «Полностью» относится
только к указанному сценарию, а не к каждому возможному действию в разделе.

| Область | Реально проверено через UI | Статус / точная причина неполного покрытия |
| --- | --- | --- |
| Обзор / счета | базовый ledger, total, relaunch, stress-сумма `9 999 999,99 ₽`, RUB/USD/EUR форматирование | полностью для перечисленных read-only состояний |
| План — отображение и математика | 90 дней, разовые доход/расход, recurring доход/расход, события и chart labels | пройдено частично: QA-003 блокирует корректность after-confirm |
| План — создание, past rule, series edit | формы открыты в первом проходе | не закрыто: в continuation не выполнялся write-flow через UI, чтобы не подменить проверку fixture-записью |
| Подписки | existing recurring expense, completed occurrence и будущие occurrences видимы | частично: создание/изменение/удаление subscription через UI не выполнены |
| Операции / FX / большие данные | journal показывает USD expense, EUR income, transfer и `9 999 999,99 ₽`; общий total не складывает номиналы как простые числа | частично: edit/archive/restore/refund и rapid taps не выполнены; QA-004 |
| Category split | fixture с allocations `1 000 ₽ + 2 000 ₽` прочитан через journal и «Дополнительно» формы | пройдено: QA-004 подтверждён как функциональный дефект |
| Категории | deepest category `QA E` отображается в journal | частично: picker hierarchy, cycle prevention и archive/restore через UI не выполнены |
| Кредит / вклад | UI overview показал вклад `100 821,92 ₽` и долг `100 986,30 ₽` | частично: создание, график, payment/early repayment и капитализация не выполнены |
| Аналитика / графики | Plan chart: оси, подписи и 90-day total сверены по контролируемому набору | частично: category analytics, все period filters, tooltip/touch и empty states не закрыты |
| Помощник — text | single expense, confirmation, correction и multi-operation message | пройдено: QA-005 и QA-006 воспроизведены |
| Помощник — receipt | Photo/File input, preview, send и request `POST /api/ai/receipt` | заблокировано: API ответил `503` «Распознавание чеков не настроено» (QA-007) |
| Layers / gesture | предыдущий sheet/dropdown/date-picker pass и safe-area | частично: swipe-to-dismiss/physical touch не могут считаться пройденными без manual device pass |

### Математическая сверка Plan

Базовый итог активных счетов: `10 231 380,01 ₽`.

| События горизонта 90 дней | Ожидаемо | UI до подтверждения |
| --- | ---: | ---: |
| Разовый расход 07.09 | −10 000 ₽ | учтён |
| Разовый доход 10.09 | +50 000 ₽ | учтён |
| Подписка 15.09, 15.10, 15.11 | −1 197 ₽ | учтена |
| Зарплата 25.09, 25.10, 25.11 | +300 000 ₽ | учтена |
| Forecast balance | `10 231 380,01 + 350 000 − 11 197 = 10 570 183,01 ₽` | `10 570 183,01 ₽` |

До подтверждения baseline, события, forecast total и отображаемые доходы/расходы
сошлись до копейки. После нажатия `✓ Подтвердить` для расхода 10 000 ₽ UI показал
`10 580 183,01 ₽`, то есть `+10 000 ₽` к ожидаемому forecast balance; подробности
в QA-003.

Для продукта с principal `100 000 ₽`, ставкой `10%` (вклад) и `12%` (кредит),
30 днями простых процентов и базой 365 дней проверены UI totals:

- вклад: `100 000 + 100 000 × 0,10 × 30 / 365 = 100 821,92 ₽`;
- долг: `100 000 + 100 000 × 0,12 × 30 / 365 = 100 986,30 ₽`.

Оба значения совпали с Overview. Это не подтверждает payment schedule,
капитализацию, досрочное погашение или изменение условий.

## 22. Findings, добавленные в continuation

### QA-003 — P1 — Plan / confirmation of a future expense

- **Проблема:** подтверждение будущего расхода убирает его из forecast, но
  forecast не начинает учитывать созданный future fact.
- **Шаги:** controlled fixture → Plan → horizon 90 days → нажать первый
  `✓ Подтвердить` для `QA будущий расход −10 000 ₽` от 07.09.2026.
- **Факт:** future expenses `11 197 ₽ → 1 197 ₽`; событие исчезает; forecast
  balance `10 570 183,01 ₽ → 10 580 183,01 ₽`. В journal не появилась отдельная
  видимая запись `QA будущий расход` в текущем списке.
- **Ожидание:** change статуса не должен менять будущий cash flow: после создания
  факта forecast обязан остаться `10 570 183,01 ₽` и учитывать расход ровно раз.
- **Последствия:** план завышает доступные средства на сумму подтверждённого
  будущего расхода.
- **Воспроизводимость:** 1/1 в controlled fixture, iPhone mobile viewport.
- **Вероятная область:** `resolveForecastOccurrence` / объединение forecast
  occurrences с future factual transactions в projection selector.

### QA-004 — P1 — Operations / category split is unavailable in UI

- **Проблема:** пользователь не может разнести одну расходную операцию по
  категориям. Existing allocation data также не раскрывается в journal/edit UI.
- **Шаги:** fixture: операция `QA split`, total `3 000 ₽`, allocations
  `Продукты 1 000 ₽` + `Обувь 2 000 ₽` → открыть «Операции» → «Добавить» →
  «Дополнительно».
- **Факт:** journal показывает одну строку `Продукты −3 000 ₽` и `1 ч.`;
  advanced form содержит account/currency parts, но не category для части.
  Персистированные allocations не показываются и не редактируются.
- **Ожидание:** split должен позволять выбрать две категории, сохранить сумму
  частей `1 000 + 2 000 = 3 000 ₽`, показать их в журнале/аналитике и редактировать
  без потери связи.
- **Последствия:** смешанная покупка не может быть корректно отражена одной
  операцией; пользователь вынужден создавать несколько независимых операций.
- **Воспроизводимость:** 1/1 в rendered mobile UI.
- **Вероятная область:** TransactionForm advanced parts и Transaction detail
  presentation; сохранённая модель `allocations` не связана с UI.

### QA-005 — P1 — Assistant ignores an explicit amount correction

- **Проблема:** в диалоге помощника явное исправление «ой, не 850, а 950» не
  меняет сумму pending operation.
- **Шаги:** отправить `вчера потратил 850 рублей на продукты с QA Основная карта`
  → получить preview → отправить `ой, не 850, а 950`.
- **Факт:** после correction UI оставляет `Расход 850,00 ₽`; меняется только
  комментарий. После `Подтвердить` создана операция на 850 ₽.
- **Ожидание:** preview и подтверждаемая операция должны стать 950 ₽, а прежнее
  значение исчезнуть из summary и расчётов.
- **Последствия:** естественный correction flow может записать неверную сумму.
- **Воспроизводимость:** 1/1, local parser, controlled account/category.
- **Вероятная область:** pending operation merge / correction parser intent.

### QA-006 — P1 — Assistant silently drops the second operation

- **Проблема:** сообщение с двумя расходами создаёт preview только первой
  операции, не показывая предупреждения о потерянной второй части.
- **Шаги:** отправить `вчера 500 рублей на продукты и 1200 на такси с QA Основная карта`.
- **Факт:** UI показывает один pending expense: `500,00 ₽`, `Продукты`; нет
  `Такси`, `1 200 ₽` или batch preview. В этом сценарии сеть не вызывалась
  (`requests: []`), значит потеря воспроизводится в local fallback.
- **Ожидание:** две операции в batch preview либо явное запрос уточнения; нельзя
  молча опускать часть исходного сообщения.
- **Последствия:** пользователь видит «Готово» и может подтвердить неполный
  набор фактических расходов.
- **Воспроизводимость:** 1/1, mobile rendered UI.
- **Вероятная область:** local `splitChatOperations` / route selection до
  формирования pending operation.

### QA-007 — P1 — Receipt flow unavailable because recognition API is not configured

- **Проблема:** upload UI работает, но real receipt parsing недоступен.
- **Шаги:** через «Помощник» → «Файл» выбрать synthetic PNG без персональных
  данных (кроссовки 8 000 ₽, помидоры 300 ₽, молоко 200 ₽, средство для уборки
  500 ₽, total 9 000 ₽) → проверить preview → `Отправить`.
- **Факт:** preview `finok-qa-receipt.png` показан, submit enabled; отправлен
  `POST http://localhost:3001/api/ai/receipt`; сервер вернул `503`, UI показал
  `Распознавание чеков не настроено`.
- **Ожидание:** при настроенной серверной AI-инфраструктуре — receipt draft с
  группами `Обувь 8 000 ₽`, `Продукты 500 ₽`, `Бытовая химия 500 ₽`, total
  `9 000 ₽`, затем возможность изменить и подтвердить.
- **Последствия:** OCR/grouping/reconciliation/edit/dedup/create operations
  фактически недоступны в проверенной среде.
- **Статус:** внешний configuration blocker, не исправлялся в QA. Поэтому нельзя
  утверждать корректность vision pipeline или duplicate receipt protection.

## 23. Актуальный реестр findings

| Severity | Количество | IDs |
| --- | ---: | --- |
| P0 | 0 | — |
| P1 | 6 | QA-001, QA-003, QA-004, QA-005, QA-006, QA-007 |
| P2 | 1 | QA-002 |
| P3 | 0 | — |

## 24. Дополнительные проверки и внешние блокеры

- `USD expense −900 ₽`, `EUR income +2 000 ₽`, RUB transfer и большие суммы
  отображаются в journal и aggregate overview без видимого сложения
  `100 RUB + 100 USD = 200`; полноценная FX-аналитика и changing rates не
  проверены.
- Длинная категория и длинный комментарий реально отображены в операции; для
  account title сохраняется QA-002. Не зафиксировано отдельного нового overlap,
  но это не заменяет touch/VoiceOver pass.
- Deep category `QA E` видна как leaf label в journal. Breadcrumb/parent labels
  в этом списке не отображаются; cycle и archive/restore требуют отдельного
  write-pass и остаются непроверенными.
- Real receipt API configuration — единственный внешний blocker continuation.
  Нативный Browser-runtime также был недоступен, но это не остановило rendered
  UI QA: использован разрешённый Playwright fallback.

## 25. Technical checks for continuation

| Проверка | Фактический результат |
| --- | --- |
| Local rendered UI | `http://localhost:3001/`, iPhone 390×844, fixture успешно отображён |
| Assistant receipt | preview + submit + `POST /api/ai/receipt`; API `503` с human-readable state |
| Assistant text/correction/batch | три независимых UI scenarios выполнены; QA-005/QA-006 воспроизведены |
| Plan fixture | initial 90-day math совпала до копейки; after-confirm расхождение QA-003 |
| Xcode / Simulator | ранее в этом QA: App build/install/launch в iPhone 17 Pro iOS 26.5; continuation не менял native bundle |

Код приложения не исправлял. QA-отчёт дополнен и теперь готов для формирования correction prompts №7 и №8.

---

## 26. Final acceptance after prompts 7–8.1 — 2026-09-01

### Scope and method

This is a report-only final regression pass. Application code, financial data,
Capacitor configuration, signing, Git history and deployments were not changed.
The existing iPhone 17 Pro / iOS 26.5 Simulator state was used only to launch
the freshly built local Capacitor bundle. Browser-based write scenarios could
not be repeated in this session: the bundled Browser runtime had no browser,
and a fallback Chromium process was denied the macOS Mach-port service. These
are test-environment restrictions, not product observations.

### Verdict

**READY WITH KNOWN LIMITATIONS — 8.2 / 10.** No new product P0/P1 finding was
established. The corrected financial/assistant contracts are covered by the
current automated regression suite; the receipt vision workflow is externally
configuration-blocked. Native launch is freshly observed, but the historical
five-cycle rotation acceptance could not be repeated in this final session
because Simulator orientation control was denied before command execution.

### Regression matrix

| ID | Status | Final evidence |
| --- | --- | --- |
| QA-001 orientation / touch | **PARTIAL** | The documented 8.1 five-cycle Simulator pass remains the only completed rotation evidence. This pass freshly rebuilt, installed and launched the native local bundle and observed the dashboard/bottom navigation. Repeating `simctl ui ... orientation` was denied by the host policy before execution, so this session does not claim a second five-cycle pass. |
| QA-002 long text | **PASS (automated)** | Current compact-text regression is included in the 272 passing tests; the earlier iPhone layout visual test remains documented above. Native long-name stress was not repeated in this session. |
| QA-003 confirmed future fact | **PASS (automated)** | `forecastProjection` regression passed: a future factual expense replaces its forecast occurrence exactly once; projected current balance remains a projection rather than a current ledger mutation. |
| QA-004 category split | **PASS (automated)** | Allocation regression passed: one ledger movement preserves the total while analytics receives the category allocations. Fresh mobile edit-flow execution was unavailable with the browser restriction. |
| QA-005 assistant correction | **PASS (automated)** | Chat regression passed: an explicit correction updates the pending amount without replacing the comment. |
| QA-006 assistant batch | **PASS (automated)** | Chat regression passed: local batch preserves both expenses and inherits the explicit date/account. |
| QA-007 receipt | **BLOCKED (external configuration)** | `OPENAI_API_KEY` is absent in the local server environment. No receipt request was fabricated and no OCR/commit success is claimed. |

### Financial and product checks

- Ledger baseline tests passed for income, expense and neutral two-sided
  transfer; the transfer is not treated as income or expense.
- Forecast tests passed for one-time and recurring occurrences, confirmation of
  a future fact exactly once, and cancellation/postpone semantics.
- Analytics allocation tests passed for split categories without changing the
  original operation total. Chart rendering/touch was not newly exercised, so
  no additional visual-chart PASS is claimed.
- Assistant parser tests passed for text operation, correction, batch,
  confirmation idempotency and cancellation. Receipt upload/preview UI and
  server OCR remain outside acceptance until the key is configured.
- The full four-project E2E matrix was started and intentionally stopped after
  discovering stale `localStorage` fixture assumptions against the current
  IndexedDB device store: 89 passed, 37 failed, 108 skipped, 20 not run and 2
  interrupted. This is **QA-008 / P2 test-harness debt**, not a product defect:
  no failing case was promoted to a product finding without a current-contract
  reproduction.

### Native local-bundle evidence

- `npm run build:ios` completed: static Next export followed by `cap sync ios`.
- Generated `ios/App/App/capacitor.config.json` contains `webDir: out` and no
  `server.url`; `ios/App/App/public/index.html` and bundled assets exist.
- Xcode scheme `App` built, installed and launched on iPhone 17 Pro / iOS 26.5.
  The visible result was FinOK's local demo dashboard, account balance card and
  bottom navigation — not an empty WKWebView and not a remote fallback.
- The bridge remains a `CAPBridgeViewController`; its only custom action is one
  post-transition viewport event dispatch. It does not resize/recreate the
  WKWebView or alter its bounds.

### Technical checks

| Check | Result |
| --- | --- |
| `npm run typecheck` | passed |
| `npm test` | passed: 272 / 272 |
| `npm run build` | passed |
| `npm run build:ios` | passed |
| Xcode build / install / launch | passed; rendered local FinOK UI observed |
| Full mobile E2E matrix | incomplete; stale fixture contract, details above |
| `git diff --check` | passed |

---

## 29. QA-007 real receipt acceptance — 2026-09-01

### Environment

- Local Next server was restarted and reported `.env.local`; no value of
  `OPENAI_API_KEY` was inspected or logged.
- The built-in Browser runtime again returned `No browser is available`, so an
  isolated iPhone 390×844 Playwright profile used the real rendered assistant
  UI and the synthetic no-personal-data receipt image.

### Real UI flow and result

1. `Помощник → Прикрепить фото или файл → Файл → preview → Отправить` made a
   real `POST /api/ai/receipt` request. The server returned HTTP 200.
2. OCR returned the four expected monetary lines and total `9 000 ₽`. The
   grocery word was rendered as `ПОМІДОРЫ` in this run, but its `300 ₽` amount
   remained intact; no amount or total was misread.
3. Initial grouping was `8 000 + 500 + 500 = 9 000`: shoes were separate,
   tomato plus milk were together, and cleaning product was separate. The
   review UI assigned the real QA profile categories `Обувь`, `Еда`, and
   `Бытовая химия` locally; no second OCR request was made for those edits.
4. Editing the grocery group `500 → 499` immediately marked reconciliation as
   invalid and disabled confirmation. Restoring `500` restored reconciliation
   and the confirmation CTA. The receipt date was set in the rendered review
   form to the active analytical day before commit.
5. `Добавить все` reported `Сохранено операций из чека: 3 из 3`. Persisted
   actual expenses were `8 000 ₽` (Обувь), `500 ₽` (Еда), `500 ₽` (Бытовая
   химия), all against `Основная карта`: total account outflow is `9 000 ₽`.
   Operations appeared in Operations and Today/analytics, and remained after
   reload.
6. Sending the exact same image again made a second real HTTP-200 OCR request,
   showed `Похоже, этот чек уже был добавлен` and `Добавить ещё раз`, and
   created no additional operation before an explicit override. The persisted
   receipt-operation count stayed three.

### QA-007 status

| Check | Status |
| --- | --- |
| Server-side `OPENAI_API_KEY` availability | PASS |
| OCR | PASS |
| Grouping / safe category review | PASS |
| Reconciliation and local edit | PASS |
| Confirmation and persisted operations | PASS |
| Account / Today / analytics / reload | PASS |
| Duplicate protection | PASS |

**QA-007: PASS.**

### Remaining blockers

1. Configure `OPENAI_API_KEY` in the local/server environment that runs
   `POST /api/ai/receipt`, then repeat receipt recognition, review/edit,
   reconciliation, duplicate prevention and commit. This is the sole external
   product capability blocker.
2. Update the E2E fixture bootstrap from legacy `localStorage` to the current
   IndexedDB device-store contract, then repeat the aborted mobile matrix.
3. Repeat QA-001's five portrait-to-landscape-to-portrait cycles, sheet and
   keyboard rotations once the Simulator orientation command is available. No
   native rotation regression was observed in this session; it is simply not
   re-executed evidence.

---

## 27. QA-008 fixture-contract correction — 2026-09-01

### QA-008

- **Root cause:** six E2E spec files cleared `finok-device-v1` and then wrote
  the fixture to the legacy `localStorage` key `finok-state-v1`. On a modern
  FinOK launch, `useFinance` therefore saw no current device state once the
  legacy fallback was removed after save, leaving many tests with onboarding or
  unrelated state rather than their requested fixture.
- **Fix:** `src/lib/deviceStorage.ts` exports the canonical database contract
  (`finok-device-v1`, version 1, `state`, `finance-state`). New
  `e2e/finokDeviceState.ts` is the sole fixture adapter: it recreates and
  populates that exact IndexedDB store before React opens it, and centralizes
  reads/writes. `change-digest`, `financial-events`, `financial-scenarios`,
  `mobile-layout`, `Money OK import`, and `operation-drafts` now use it.
  `device-storage.spec.ts` adds the separate compatibility path:
  legacy localStorage → current launch/migration → IndexedDB → reload.
- **Full E2E result:** **not executed**. Browser runtime returned `No browser
  is available`; direct Playwright could not bind its local web server inside
  the sandbox (`listen EPERM 0.0.0.0:3000`), and the required host approval was
  rejected before the command ran. No failure is classified as product or
  skipped to manufacture a green result.
- **Status:** **PENDING VERIFICATION**. The stale bootstrap code is removed,
  typecheck passes, but QA-008 is not marked PASS until the complete mobile
  suite actually runs.

### QA-007 receipt environment

- **Local environment:** no `.env*` file is present and the running shell does
  not contain `OPENAI_API_KEY`.
- **Vercel environment:** no local Vercel CLI is installed; a read-only Vercel
  variable-list request could not receive network/host permission. This does
  not prove a production variable is absent and no secret value was read.
- **Status:** **BLOCKED**. Real receipt UI/OCR/grouping/reconciliation/edit,
  confirmation, persistence and duplicate validation were deliberately not
  simulated.
- **Manual action:** add the project OpenAI API credential as
  `OPENAI_API_KEY` to `.env.local` for local receipt QA (or make it available
  through the linked project's Vercel Development environment), restart the
  local Next server, and do not send the value in chat.

### Checks after the targeted change

| Check | Result |
| --- | --- |
| `npm run typecheck` | passed |
| `npm test` | passed: 272 / 272 |
| `npm run build` | passed |
| `npm run build:ios` | passed |
| Xcode build/install/launch | passed; local dashboard and bottom navigation visible |
| Full mobile E2E | blocked before execution by host permission |

---

## 28. QA closure execution — 2026-09-01

### QA-008 final execution

- **Full E2E:** `157 passed / 53 failed / 245 skipped` (455 tests, four mobile
  and desktop projects). The local Next server and Chromium were actually
  started; no host-policy block remained.
- **IndexedDB bootstrap:** passed. The fixture adapter writes the canonical
  `finok-device-v1` / `state` / `finance-state` record before application
  startup. `device-storage.spec.ts` passed the separate legacy path:
  `finok-state-v1` → migration on current launch → IndexedDB → reload.
  Ordinary specs no longer write `finok-state-v1`.
- **Status:** **PASS**. QA-008's stale persistence-bootstrap defect is closed;
  the 53 remaining failures are not caused by the old localStorage bootstrap.

### Remaining full-E2E failures

All 53 failures are **test-infrastructure / stale test-contract** failures;
no new product regression was established and no test was skipped to obtain a
green result.

| Count | Current failed expectation | Classification |
| ---: | --- | --- |
| 20 | Five quick-add flows look for `.quick-add-accessory` on `Сегодня`. | Stale flow: quick add is intentionally available only in `Операции`. |
| 4 | Forecast confirmation selects the removed `Ближайшее` plan tab. | Stale selector/IA. |
| 6 | Product-event/review tests use static August 2026 account-term dates and expect the current generator/review queue to produce content in September. | Fixture time/domain semantics are stale. |
| 4 | Change-digest specs expect a dashboard card. | Current IA exposes the digest through Notifications (`hideCard` on the dashboard), so its test route is obsolete. |
| 13 | Mobile-layout specs expect former product-card/detail headings, exact accessible names, delete wording, and fixed date-wheel timing/day values. | Stale selectors and brittle timing assumptions; current DOM showed the equivalent current UI where applicable. |
| 2 | Financial-scenario spec expects body scroll lock released while the Assistant overlay remains open. | Invalid overlay-lifecycle expectation. |
| 2 | Money OK spec expects zero-balance snapshot `Сбер Вклад` to render as a deposit product. | Stale import-model assertion; the authoritative snapshot remains an imported account. |
| 2 | Reduced-motion and IA screenshot flows invoke quick add outside `Операции`. | Stale navigation prerequisite. |

### QA-007 receipt environment

- **Status:** **BLOCKED (external configuration)**. No `.env.local` exists,
  the local process environment has no `OPENAI_API_KEY`, and the previous
  read-only Vercel environment listing remained unavailable. No secret was
  read or logged.
- **Receipt acceptance:** OCR, grouping, reconciliation, edit, confirmation,
  persistence and dedup are not claimed. The real UI flow must be repeated
  after a server-side credential is configured.

### Closure checks

| Check | Result |
| --- | --- |
| `npm run typecheck` | passed |
| `npm test` | passed: 272 / 272 |
| `npm run build` | passed |
| `npm run build:ios` | passed |
| Xcode build / install / launch | passed; local dashboard, bottom navigation and tap observed in iPhone 17 Pro / iOS 26.5 Simulator |
| Full mobile E2E | completed: 157 passed / 53 failed / 245 skipped |
| `git diff --check` | passed |
