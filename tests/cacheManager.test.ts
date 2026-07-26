import test from "node:test";
import assert from "node:assert/strict";
import { selectedCacheKeys } from "../src/lib/cacheManager";

test("selective cache cleanup never selects financial state or settings",()=>{
  const result=selectedCacheKeys(
    ["quotes","temporary","suggestions","offline"],
    ["finok-finance-state-v8","finok-sync-key-v1","finok-notification-preferences-v1","finok-quote-cache","finok-temp-upload","finok-suggestions-v1"],
    ["finok-shell-v3","unrelated-cache"]
  );
  assert.deepEqual(result.storage,["finok-quote-cache","finok-temp-upload","finok-suggestions-v1"]);
  assert.deepEqual(result.caches,["finok-shell-v3"]);
});
