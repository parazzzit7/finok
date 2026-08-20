# FinOK — правила для coding-agent

1. До изменений изучи только затронутую область, назови фактическую причину и краткий план. Не переходи к следующему этапу самостоятельно.
2. Не меняй и не удаляй пользовательские финансовые данные молча. Сохраняй ID, валюты, стороны перевода, комиссии и импортные ссылки. Черновики и сценарии не влияют на ledger.
3. Не создавай вторую реализацию scroll lock, temporal resolver, event generator, ledger-расчёта или rule engine. Производные данные пересчитываются из первичных; generated entities имеют стабильный idempotency key.
4. Mobile overlay строится через `MobileSheet`: header / `minmax(0, 1fr)` body / footer. Один вертикальный scroll-container, body lock с возвратом scrollY, `100dvh`, safe area, общий visualViewport hook, `min-width: 0`, touch target не менее 44 px, focus trap и возврат фокуса.
5. После изменений используй только команды из `package.json`: typecheck/lint, релевантные tests/E2E и build. Не заявляй о незапущенных проверках или реальной iOS-клавиатуре, если её тестировал только Playwright.
