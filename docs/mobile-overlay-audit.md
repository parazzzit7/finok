# FinOK mobile overlay audit

Дата аудита: 2026-08-10. Целевые размеры: 375×667, 390×844, 393×852, 430×932, 844×390, desktop 1280 и 1440.

## Найденные реализации

- Общий overlay: `MobileSheet`, `SheetHeader`, `SheetBody`, `SheetFooter`, `ModalScrollLock`, `useVisualViewport`, `useScrollIntoView`, `ScrollableChipRow`, `MobileFormSection`.
- Совместимый публичный wrapper: `BottomSheet` (делегирует в `MobileSheet`, второй layout не создаёт).
- Формы: `AccountForm`, `TransactionForm`, `ForecastForm`, `ProductForm`, `ProductEventForm`, `PortfolioPurchaseForm`, `PortfolioSaleForm`, `PortfolioPriceForm`, `ReconciliationForm`.
- Просмотр и быстрые действия: `TransactionDetails`, `QuickAddSheet`, фильтры операций, прогноза и активов, `OverviewMobileControls`.
- Импорт и установка: выбор типа счёта в `SmartImportWizard`, `IPhoneInstallGuide`.
- Полноэкранные mobile views, которые не являются модальными формами: `AccountDetail`, `AssetDetail`, `SubscriptionDetail`, разделы настроек, чат. Они имеют один собственный root-scroller или grid `minmax(0,1fr)` для сообщений.
- Popover/dropdown: нативные `select`/`input[type=date]`; локальные меню счёта, ожидаемого события и import-actions. Меню ограничены контейнером, а на mobile раскладываются в grid.
- Accordion: дополнительные параметры форм, типы счетов, настройки операций, import review, управление счётом, история и ручной импорт.
- Горизонтальные списки: recent categories/accounts через `ScrollableChipRow`; overview mode/chips — явно локальные horizontal scrollers.

## Корневые причины

1. Покупка, продажа, котировки, сверка и детали операции использовали legacy `.modal-backdrop > .modal`. Вся `.modal` была scroll-контейнером, а header и CTA — `sticky` внутри него. Это создавало второй scroll, меняло доступную высоту при клавиатуре и перекрывало поля.
2. `.modal-save-dock`, `.forecast-save-bar` и старые overview sheets применяли отрицательные margins и sticky footer относительно прокручиваемого modal. Ширина footer зависела от padding/margin, а не от sheet layout.
3. Старые overview/install overlays и modal имели отдельные backdrop/layout/scroll-lock соглашения. Вложенные overlay могли освобождать body раньше времени.
4. Общие flex/grid descendants формы не везде имели `min-width:0` и `max-width:100%`; длинные заголовки, select/options, badges и form grids могли задавать intrinsic width родителю.
5. Recent categories/accounts были объединены в один крупный блок. Chips имели собственную ширину по содержимому без гарантированного ограничения родителя.
6. `TransactionForm` считала заполненную редактируемую операцию изменённой сразу после открытия. Закрытие неизменённой формы запускало confirm и оставляло переход overlay незавершённым.
7. Drag handle наследовал правило круглой кнопки header и визуально пересекал длинный заголовок.
8. Тестовая матрица не включала 375×667 и desktop 1280; несколько assertions содержали константу высоты iPhone 393 и не находили ошибки на 430/landscape.

`100vw` в активных overlay не найден. Таблица аналитики с `min-width:600px` оставлена как намеренный локальный horizontal scroller внутри `.insight-wide`; она не расширяет document или sheet. Глобальный `overflow-x` не используется как единственное исправление: ширина ограничена на уровне sheet, grid/flex children, controls и конкретных chip rows.

## Единая модель после миграции

- Sheet: `header / minmax(0,1fr) body / footer`; только `SheetBody` прокручивается по вертикали.
- Footer является строкой grid sheet, не fixed/sticky, не использует viewport width и учитывает safe area.
- Высота/позиция layer берётся из общих CSS variables `visualViewport`; listeners `resize`, `scroll`, window resize и orientationchange удаляются при последнем unsubscribe.
- Scroll lock хранит `scrollY`, фиксирует body, блокирует backdrop touchmove, разрешает touch внутри активного `SheetBody` и использует reference count для вложенных overlay.
- Focus trap, `aria-modal`, `inert` background и возврат focus принадлежат `MobileSheet`; после закрытия E2E проверяет отсутствие overlay, `inert` и scroll lock.
- Accordion меняет только высоту содержимого; общий listener прокручивает summary внутри `SheetBody` лишь когда он вне видимой области.
- Recent categories/accounts находятся рядом со своими полями и прокручиваются только внутри `ScrollableChipRow`; selected state передаётся через `aria-pressed`.

## Автоматические проверки

`e2e/mobileAssertions.ts` проверяет document/sheet/body width, единственный layout-scroller, видимость активного поля и footer, `elementFromPoint` для CTA, восстановление `scrollY`, снятие `inert` и scroll lock. `mobile-layout.spec.ts` покрывает viewport/keyboard simulation, nested overlays, focus, accordion, chips, transaction details/edit, chat и desktop layout. Реальная клавиатура Safari, VoiceOver и нативные iOS pickers требуют проверки на устройстве: Chromium эмулирует viewport contract, но не саму iOS-клавиатуру.
