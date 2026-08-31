# Нативные виджеты FinOK для iPhone

В репозитории есть WidgetKit extension `FinOKWidgets` с двумя `.systemSmall` виджетами:

- `FinOK — Сегодня` — до трёх последних фактических расходов за текущий локальный день;
- `FinOK — Счета` — до трёх активных счетов, которые можно независимо выбрать для каждого экземпляра виджета.

Это именно iOS WidgetKit, а не PWA-ярлык. Обычная web/PWA-версия продолжает работать без нативного API: bridge проверяет платформу и остаётся no-op вне Capacitor iOS host.

## Архитектура и граница данных

`src/lib/iosWidgetSnapshot.ts` строит минимальный snapshot из существующих источников истины FinOK:

- фактическая операция определяется существующим `isEffectiveOperation`;
- баланс берётся из `buildLedgerEntries` + `accountBalanceFromLedger`;
- кредитные счета используют ту же presentation-модель задолженности, что список счетов;
- планы, черновики, доходы, переводы, полное состояние, начальные балансы, названия операций и комментарии не экспортируются.

Формат snapshot version 1:

```text
version
generatedAt
localDate
todayExpenses[]: id, categoryName, categoryIcon, categoryColor, amount, currency
accounts[]: id, name, icon, displayBalance, currency, sortOrder, active
```

React hook откладывает запись на 800 мс и отменяет устаревшую запись при следующем изменении state. Нативный `FinOKWidgetBridgePlugin` проверяет Codable/version, атомарно заменяет `finok-widget-snapshot.json` в App Group и только после успешной записи вызывает `WidgetCenter.reloadTimelines` для обоих kind.

Widget Extension не рассчитывает ledger и не определяет, является ли операция фактической. Он только читает и форматирует готовый snapshot. Повреждённый файл или неизвестная версия дают безопасное пустое состояние. Timeline обновляется после локальной записи, примерно раз в час как неагрессивный fallback для закрытого приложения и обязательно не позже следующей локальной полуночи; вчерашние расходы после смены дня не показываются.

## TestFlight и удалённое обновление

`npm run build:ios` создаёт статический Capacitor bundle и копирует его в `ios/App/App/public`; production host больше не зависит от постоянного `server.url`. API остаётся на HTTPS `https://money-ok-clone.vercel.app`; native origin получает только точечно разрешённый CORS для `capacitor://localhost`.

При открытом FinOK изменение ledger записывает snapshot в App Group и вызывает targeted reload обоих timeline. Для закрытого приложения extension по timeline получает тот же компактный server snapshot, используя opaque per-installation bearer credential. Raw sync code не хранится в App Group и не отправляется extension при последующих запросах. Последний валидный snapshot остаётся на месте при сетевой ошибке.

Схему из `supabase/schema.sql` нужно применить до включения remote snapshot. Для WidgetKit push подготовлены device/token endpoint и APNs sender; extension уже имеет `aps-environment`. WidgetKit `WidgetPushHandler` доступен только начиная с iOS 26. При нынешнем iOS 17 deployment target он не может быть одновременно подключён к той же WidgetConfiguration без отказа от поддержки iOS 17–25, поэтому на этих версиях используется timeline fallback. Перед включением push на iOS 26 понадобятся Apple Push Notifications capability для extension и Vercel secrets `APPLE_APNS_KEY_ID`, `APPLE_DEVELOPER_TEAM_ID`, `APPLE_APNS_PRIVATE_KEY`.

## Xcode и signing

Откройте `ios/App/App.xcodeproj` в полном Xcode и выберите свою Apple Developer Team для targets `App` и `FinOKWidgets`. Team ID в репозитории намеренно не зашит.

Для обоих targets должна быть доступна capability App Groups с одним идентификатором:

```text
group.app.finok.mobile.widgets
```

Файлы entitlements уже подключены:

- `App/App.entitlements`;
- `FinOKWidgets/FinOKWidgets.entitlements`.

Bundle IDs:

```text
host:      app.finok.mobile
extension: app.finok.mobile.widgets
```

Если эти identifiers заняты в вашей Apple Developer учётной записи, поменяйте bundle IDs и App Group согласованно в project settings, обоих entitlements и `Shared/FinOKWidgetShared.swift`.

Extension имеет deployment target iOS 17, потому что configurable widget использует `AppIntentConfiguration`, а фон — `containerBackground(for: .widget)`.

## Сборка и запуск

1. Выполните `npm install` и `npm run build:ios`.
2. Откройте Xcode через `npm run ios:open`.
3. Назначьте Team обоим targets и убедитесь, что App Group создан в Developer Portal.
4. Соберите scheme `App` на iPhone или simulator с iOS 17+.
5. Один раз откройте FinOK, дождитесь загрузки финансового state и изменения/синхронизации snapshot.
6. На Home Screen удерживайте пустое место, нажмите `+`, найдите FinOK и добавьте оба варианта.
7. Для `FinOK — Счета` удерживайте виджет → «Изменить виджет» и задайте Счёт 1/2/3. Порядок этих полей сохраняется; дубли, архивные и удалённые счета безопасно пропускаются. Пока ни один счёт не выбран, виджет показывает empty state.

Snapshot хранится в App Group и остаётся доступен виджетам офлайн, после закрытия host app и перезагрузки устройства. До первого успешного открытия native host виджеты корректно показывают empty state.

## Deep links

Host регистрирует scheme `finok` и маршрутизирует:

- `finok://operations?date=today` → фактические операции за сегодня;
- `finok://operation/{id}` → редактор операции;
- `finok://accounts` → Деньги → Счета;
- `finok://account/{id}` → карточка конкретного счёта.

Виджет «Сегодня» использует надёжный общий fallback на список операций за сегодня. Строки счетов имеют индивидуальные links, а весь виджет — fallback на список счетов.

## Проверка перед релизом

- `npm run typecheck`;
- `npm test`;
- `npm run build`;
- `npm run build:ios`;
- Xcode build host target и Widget Extension для Debug и Release без signing errors;
- Xcode previews: 3 строки, пустое состояние, длинные названия, большие/отрицательные/валютные суммы;
- gallery показывает два варианта FinOK и только `.systemSmall`;
- два экземпляра «Счета» сохраняют независимые конфигурации;
- архивирование выбранного счёта не показывает устаревший баланс;
- расход, редактирование, отмена, импорт и cloud sync обновляют snapshot без reload на каждый React render;
- смена локального дня очищает «Сегодня», даже если host app не запускался;
- tap/deep link открывает нужный экран;
- airplane mode, принудительное закрытие host app и reboot сохраняют последний корректный snapshot;
- стандартный и tinted режимы, privacy redaction, светлый/тёмный Home Screen не ухудшают читаемость.

Реальную iOS-клавиатуру, Widget Gallery, signing/App Group provisioning, tinted rendering и поведение после reboot нужно подтверждать на устройстве или в полном Xcode: web-тесты и Command Line Tools этого не эмулируют.
