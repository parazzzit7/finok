# Stage 04.1 — визуальная и UX-полировка Lavi

Основа: main b592a4d4313fc23913999221bef924ef0fdcc76d. Ветка agent/telegram-stage-04-ui-polish, новый изолированный worktree. Причина: Mini App наследовал часть общей визуальной системы FinOK; широкая шапка и неструктурированные controls ослабляли иерархию.

Инвариант: авторизация, API payloads, mutation IDs, версии, направления переводов, суммы, валюты, история и серверные расчёты остаются прежними. Меняется только представление /telegram и его targeted mocks/tests. API, financeClient, SQL, migrations и зависимости не меняются.

Оболочка и navigation ограничены 552 px на desktop, на телефоне занимают доступную ширину с safe-area padding. Компактная шапка Lavi и точка подключения заменили крупный статус. О раздельном хранении можно прочитать в раскрываемом разделе Счета. Добавлены balance/onboarding и полноценные empty states, Lucide icons (существующая dependency), короткие operation rows с суммами справа и обеими сторонами перевода. Формы имеют единые поля/радиусы/spacing, крупную сумму, sticky Save, native confirmations, существующие focus/BackButton/Esc. Новый overlay или scroll lock не создаётся.

В аналитике CSS bars показывают долю категории только внутри её type+currency. BigInt используется исключительно для визуального процента от уже рассчитанного сервером итога; JSON money, ledger и totals не пересчитываются. Theme variables сохранены; дополнительно SDK colorScheme (или background fallback) выбирает native control color-scheme. Акцент текстовых действий смешивается с цветом текста для контраста в light/dark. Нет новых изображений/шрифтов/зависимостей.

Проверки:
- npm run test:telegram — 29 passed.
- npm test — 403 passed, 0 failed/skipped.
- npm run typecheck, npm run lint, npm run build — PASS.
- npm run test:e2e -- e2e/lavi-finance.spec.ts e2e/telegram-mini-app.spec.ts --project=iphone-393 --project=desktop-1440 — 6 passed; light/dark flow, onboarding/account/expense/income/transfer, history/delete, conflict, analytics, outside SDK regression.
- Добавлены assertions: 4 nav icons, targets >=44 px, overflow, ограничение nav width 552 px. Прежний cap 480 обновлён согласно новому продуктовому требованию 520–560; финансовые assertions сохранены.
- Form smoke: decimal inputMode, focus comment, viewport 500 px, активное поле не перекрыто (elementFromPoint), Save видим; исходный viewport восстановлен. Это не эмуляция реальной клавиатуры iOS.
- git diff --check — PASS.

Screenshots вне Git: /private/tmp/lavi-polish-empty-*, /private/tmp/lavi-home-*, /private/tmp/lavi-polish-Расход-*, /private/tmp/lavi-polish-history-*, /private/tmp/lavi-polish-accounts-*, /private/tmp/lavi-*-dark.png. Визуально проверены пустая/заполненная главная, expense form, history, accounts и analytics, light/dark на iPhone и desktop. Browser plugin отсутствует; использован существующий Playwright. Нет framework runtime errors; dev server выдаёт существующее предупреждение о будущем allowedDevOrigins.

Self-review: проверены три риска — изменение финансовых действий (старые acceptance assertions сохранены), скрытые суммы/overflow (точные тексты сумм и обе parts сохранены, scrollWidth/clientWidth), перекрытие navigation/полей (z-index, focus и reduced-viewport smoke). Полный общий E2E/iOS не запускались.

Ограничения: native date/select dialogs и реальная клавиатура/Telegram WebView требуют проверки на устройстве. Preview не является live DB acceptance: тесты используют synthetic mocks. Production, обе Supabase, webhook/BotFather и Vercel variables не изменялись, migrations не применялись. Rollback — revert двух commits или предыдущий deployment при отдельном разрешении release; данные/схема не затрагиваются. Следующий этап не начинается, PR остаётся Draft.
