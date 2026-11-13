import assert from "node:assert/strict";
import test from "node:test";
import { isSupportedReceiptImage } from "../src/lib/receiptValidation";

test("receipt upload rejects a spoofed MIME type and accepts image signatures", () => {
  assert.equal(isSupportedReceiptImage("image/png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), true);
  assert.equal(isSupportedReceiptImage("image/png", new TextEncoder().encode("not an image")), false);
  assert.equal(isSupportedReceiptImage("image/webp", new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])), true);
});
