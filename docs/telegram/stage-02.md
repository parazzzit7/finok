# Stage 02 — Lavi Telegram Mini App

Ветка основана на main `73ac7df4f6970ecb76e23fb539da40a3a66e07cb`. Кнопка /start использует `web_app.url` с маршрутом `/telegram`. Официальный SDK сообщает тему и viewport, приложение вызывает ready/expand и обрабатывает отсутствие Telegram. Клиент отправляет только raw initData на сервер и не обращается к IndexedDB или финансовой базе.

`POST /api/telegram/mini-app/session` ограничивает тело 8192 байтами и принимает text/plain. HMAC-SHA-256 следует алгоритму Telegram, с `WebAppData`, проверкой подписи через timingSafeEqual, уникальными параметрами, положительным user id и сроком auth_date 10 минут. Это ограничивает окно replay десятью минутами; повторное использование внутри этого окна остаётся возможным. Возвращаются только ok, telegramUserId, languageCode и linked. Привязка читается server-side из отдельного ingestion store. Финансовые записи и пользовательские данные БД не изменяются.

Service worker пропускает навигацию `/telegram` без кэширования и fallback на корень, чтобы отдельный экран не перезаписал кэш FinOK. Фактически установленные старые версии service worker обновляются браузером в обычном режиме.

## Проверки

- `npm run test:telegram` — 27 passed, включая регрессию /start, проверку подписи, срока, размеров тела и отсутствия доступа к основной базе с mock transport.
- `npm test` — 323 passed, 0 failed, 0 skipped.
- `npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check` — PASS.
- Targeted Playwright с временной конфигурацией и локальным production server — 4 passed на iphone-393 и desktop-1440. Проверены отсутствие SDK и интерфейс с синтетическим SDK/ответом. Реальные Telegram, iOS и сервисы БД не использовались.

## Ограничения и rollback

Реальное открытие внутри Telegram на iPhone и связи с ingestion DB через Preview требуют отдельной проверки в разрешённой среде. Проверка `linked` показывает наличие будущей ссылки `finok_user_id`, она не открывает финансовые данные. Отправка действительных команд в Telegram и изменение webhook в этом этапе не выполнялись.

Rollback — revert commits ветки до merge. Если код впоследствии выпущен, откатить deployment на предыдущий проверенный релиз. Миграций и изменений баз нет.
