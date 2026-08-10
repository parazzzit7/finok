# Аудит mobile overlay FinOK

## Инвентаризация

- Общие sheets: `BottomSheet` использовали quick add, фильтры операций/прогноза/активов, настройки Обзора, вопросы импорта и форма продукта.
- Legacy modal: формы счёта, операции, прогноза, покупки/продажи/котировки актива, события кредита/вклада, сверка счёта и детали операции.
- Отдельный overlay: инструкция установки iPhone.
- Fixed UI: mobile navigation, quick-add accessory, assistant screen и install banner.
- Sticky UI: вкладки денег/плана/счетов, controls Обзора, onboarding/import CTA, subscription footer, legacy modal headers и save docks.
- Popover/dropdown: меню счёта, меню ожидаемого события, native `select` в формах и фильтрах.
- Accordion: `details` в формах операции/продукта, настройках, импорте, категориях и review queue.
- Горизонтальные ряды: recent choices, active filter chips, overview chips/sections, tabs и asset filters.
- Viewport: глобальный `VisualViewportMetrics`, локальные listeners старого `BottomSheet`, CSS-переменные viewport и несколько независимых `100dvh` layout.

## Корневые причины

1. `BottomSheet` и `.modal-backdrop > .modal` имели разные scroll lock, focus, viewport и safe-area модели.
2. Legacy modal прокручивался целиком; sticky header/footer находились внутри того же scroll-контейнера и перекрывали поля.
3. Viewport listeners были продублированы, реагировали на каждое `resize/scroll` и меняли геометрию приложения и overlay несогласованно.
4. Scroll lock не имел reference count, поэтому вложенный overlay мог преждевременно разблокировать фон.
5. Горизонтальные chip-ряды создавались локальными CSS-исключениями без единого ограничения ширины.

## Единый путь

`MobileSheet` задаёт grid `header / minmax(0,1fr) body / footer`; только `SheetBody` прокручивается. `ModalScrollLock` reference-counted, сохраняет `scrollY`; `useVisualViewport` объединяет viewport events через animation frame; `useScrollIntoView` держит focus внутри видимого body; `ScrollableChipRow` изолирует допустимую горизонтальную прокрутку. `BottomSheet` сохранён как совместимый адаптер к новой реализации.

На новую форму напрямую переведены создание/редактирование операций, создание счёта, прогноз и события кредита/вклада. Все прежние пользователи `BottomSheet` автоматически работают через `MobileSheet`.

## Оставшаяся миграция

Legacy-разметка пока остаётся у покупки, продажи и котировок актива, сверки счёта, деталей операции и install guide. Их поведение ограничено существующими mobile CSS, но для полного удаления второй архитектуры их следует перевести на `MobileSheet` отдельным этапом без изменения финансовой логики.
