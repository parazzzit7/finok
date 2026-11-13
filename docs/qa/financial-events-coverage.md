# Financial events acceptance after Plan simplification

Branch: agent/pre-telegram-baseline-hardening; starting SHA ee76b16124f752591582f39760511e61833f2d86.

Commit 5a4a992 (Streamline categories and forecast recovery) explicitly removed
`<UpcomingEvents>` from PlanWorkspace while retaining Forecasts and introducing
separate forecast rules/events views. This is an intentional navigation change,
not a missing mount introduced by consolidation. The obsolete component remains
in source but has no call site. Its nested ReviewQueue and old in-app notifications
panel are also unreachable. They are not restored for testing.

Current acceptance:

- Today → notification bell → generated loan-payment reminder. The live change
  digest calls generateFinancialEvents; generated payment reminders must be unique.
- Plan → Forecast → Planned events → Show all lists forecast occurrences with the
  correct account/amount. Reload must not duplicate occurrences or create ledger
  operations. This is not a claim that every generated product event is rendered
  in the forecast list: that list is based on forecasts, not the old unified feed.
- There is no accessible standalone review queue or resolve button. Review-required
  digest entries are notifications, not a replacement resolve UI. Scenario B is
  therefore a domain integration test, not a fabricated browser interaction.

Removed browser expectations: old generated-events/review-queue/in-app-notifications
selectors in scenario A; scenario B's unavailable review resolve interaction. A is
rewritten for the live paths above; B is replaced by financialEvents.test.ts coverage
of resolveReviewItems, the same operation used by useFinance.resolveReviewQueue.

The existing deterministic event generation, deduplication, linked-payment completion,
notifications, review/import tests remain. The new test verifies resolution metadata,
unchanged transactions, ledger entries, account balances and regenerated event state;
a second resolution cannot change the resolution timestamp or apply anything again.
No financial implementation changes or new skip rules are introduced.

Validation uses the existing installed lockfile dependencies and an isolated local
dev server with sync disabled; Browser plugin not available, existing Playwright used.
Only targeted financialEvents/changeDigest tests, financial-events E2E (390/393/1440),
typecheck, lint and diff check are run. No full suite or production/native build.

Results: targeted financialEvents + changeDigest node tests 14 passed, 0 failed,
0 skipped (45.129 ms runner); financial-events E2E 3 passed, 0 failed, 0 skipped
on iphone-390, iphone-393, desktop-1440 (7.634 s command); typecheck PASS;
lint PASS (the existing tsc --noEmit script); git diff --check PASS.

Compilation for targeted node tests uses the existing test script's tsc options
with only tests/financialEvents.test.ts and tests/changeDigest.test.ts as entries;
node --test runs only those two compiled files. No full unit suite is executed.
