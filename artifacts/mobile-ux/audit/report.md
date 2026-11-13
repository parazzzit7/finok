# Mobile UX audit — FinOK

Дата: 2026-08-02
Целевые размеры: iPhone 390×844, iPhone 393×852, iPhone landscape 844×390, desktop 1440×1000.

## Итог

- Нижняя навигация проходит повторные циклы scroll down → tap всех пяти кнопок → scroll up → tap → scroll down → tap.
- `elementFromPoint()` в центре каждой кнопки возвращает саму кнопку или её SVG-потомка с ожидаемой кнопкой в `closest("button")`.
- Форма вклада/кредита разделена на неподвижные header, scrollable body и footer.
- Фон блокируется, фоновые элементы получают `inert` и `aria-hidden`, scroll восстанавливается после закрытия.
- `document.scrollWidth === document.clientWidth`, `sheet.scrollWidth === sheet.clientWidth`, `body.scrollWidth === body.clientWidth`.
- Горизонтальный swipe не меняет `x` sheet и оставляет `scrollLeft === 0`.
- Chat занимает весь visual viewport, nav скрыта без резервирования места, composer прилегает к нижнему краю.

## Корневые причины

### Нижняя навигация

Во время воспроизведения на 393 px `document.elementFromPoint()` над кнопкой «Сегодня» возвращал `NEXTJS-PORTAL` с кнопкой `Open Next.js Dev Tools`. Индикатор появлялся после ленивой компиляции разделов и перекрывал нижнюю левую hit-area. Старый E2E скрывал `nextjs-portal`, поэтому дефект не обнаруживался.

Дополнительно нижний padding контента был заменён уменьшением высоты scroll-контейнера. Это усложняло расчёты при изменении visual viewport. Теперь контент занимает visual viewport и имеет реальный нижний padding `nav + safe area`, а nav остаётся отдельным fixed-слоем.

### Bottom sheet

`ProductForm` использовал общий `.modal`: header, поля и footer находились в одном `overflow-y:auto` контейнере. По правилам CSS это вычисляло `overflow-x:auto`; sticky footer использовал отрицательные margin. На iOS такая конструкция становилась двунаправленным scroller и допускала горизонтальный rubber-band. Body lock существовал только как мобильное CSS-следствие `:has()`, а не как жизненный цикл диалога.

### Chat

- `.chat-panel` имел `margin: 0 -12px`, но ширина оставалась 393 px: фактический диапазон был `x=-12…381`, справа оставалась полоса.
- Высота панели вычитала фиксированные 88 px и nav/safe-area; composer завершался на `y=747` при viewport 852, оставляя 105 px пустоты.
- Общий mobile-стиль задавал `.settings-screen-head { box-sizing: content-box }`; header с width 393 px и padding 24 px создавал scroll width 417 px.

## Реализация

- `VisualViewportMetrics` публикует height, width, offsetTop и offsetLeft.
- Bottom sheet позиционируется внутри visual viewport, блокирует body с сохранением scrollY и восстанавливает его при закрытии.
- Фокус остаётся в диалоге; активное поле прокручивается только внутри body и корректируется относительно видимых границ body.
- Background siblings получают `inert` и `aria-hidden` на время открытия.
- Header/footer имеют `flex:none`; body — `flex:1`, `min-height:0`, единственный `overflow-y:auto`.
- Форма использует короткие названия «Вклад», «Кредит», «Счёт списания», «Дата начала».
- Chat реализован как mobile flex-column: header, flex history, composer.
- Убрано глобальное desktop-маскирование `overflow-x:hidden`; переполнение проверяется на конкретных контейнерах.

## Проверки

- Unit: 157 passed.
- TypeScript: passed.
- Production build: passed.
- Новый layout E2E: 13 passed, 7 context skips.
- Существующий iPhone 393 regression suite: 23 passed, 1 desktop-only skip.
- Отдельно проверены 390 px, 393 px, landscape и desktop 1440 px.
- Production smoke на `https://money-ok-clone.vercel.app`: все пять nav hit-target совпали после scroll; document/sheet/body = 393/393 px; footer = 852 px; chat = 393×852 px; composer bottom = 852 px.

Production deployment: `dpl_2Th3x3gLjAUdntpKQBZZUsZEpydL`, commit `7cad154`.

## Скриншоты 393 px

| Экран | До | После |
|---|---|---|
| Nav после scroll | ![До](before-nav-scroll-393.png) | ![После](after-nav-scroll-393.png) |
| Вклад, дополнительные параметры | ![До](before-deposit-expanded-393.png) | ![После](after-deposit-expanded-393.png) |
| Chat | ![До](before-chat-393.png) | ![После](after-chat-393.png) |

## Подтверждение acceptance criteria

- Нижняя nav кликабельна после прокрутки: да.
- Фон sheet не прокручивается: да.
- Горизонтального движения sheet нет: да.
- Вклад/кредит помещаются в visual viewport; footer остаётся доступен: да.
- Chat занимает всю ширину и высоту: да.
- Composer следует за simulated visual viewport 520 px и остаётся у нижнего края: да.
