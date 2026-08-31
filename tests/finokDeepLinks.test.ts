import test from "node:test";
import assert from "node:assert/strict";
import { parseFinOKDeepLink } from "../src/lib/finokDeepLinks";

test("parses supported native widget routes", () => {
  assert.deepEqual(parseFinOKDeepLink("finok://operations?date=today"), { kind: "operationsToday" });
  assert.deepEqual(parseFinOKDeepLink("finok://operation/tx%201"), { kind: "operation", id: "tx 1" });
  assert.deepEqual(parseFinOKDeepLink("finok://accounts"), { kind: "accounts" });
  assert.deepEqual(parseFinOKDeepLink("finok://account/card"), { kind: "account", id: "card" });
  assert.equal(parseFinOKDeepLink("https://money-ok-clone.vercel.app"), undefined);
});
