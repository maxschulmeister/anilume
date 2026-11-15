import { expect, test } from "vitest";
import { parseHex } from "../src/lib/hex.ts";

test("six digits apply at once; three digits apply only at the end of the typing", () => {
  expect(parseHex("#3D63DD", false)).toBe("#3d63dd");
  expect(parseHex("3d63dd", false)).toBe("#3d63dd");
  expect(parseHex(" #0b0 ", false)).toBeUndefined();
  expect(parseHex("#0b0", true)).toBe("#00bb00");
  expect(parseHex("#0b0d1", true)).toBeUndefined();
  expect(parseHex("blue", true)).toBeUndefined();
});
