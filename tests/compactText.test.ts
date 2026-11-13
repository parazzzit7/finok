import assert from "node:assert/strict";
import test from "node:test";
import { compactText } from "../src/lib/compactText";

test("compact account labels preserve a readable prefix and ellipsis", () => {
  assert.equal(compactText("  Основная   зарплатная карта для ежедневных расходов  ", 22), "Основная зарплатная ка…");
  assert.equal(compactText("Накопительный", 22), "Накопительный");
});
