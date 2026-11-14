import { expect, test } from "vitest";
import { parseHex, typedHex } from "../src/lib/hex.ts";

test("a hex value is read with or without # and in 3 or 6 digits", () => {
  expect(parseHex("#0F766E")).toBe("#0f766e");
  expect(parseHex("0f766e")).toBe("#0f766e");
  expect(parseHex(" #abc ")).toBe("#aabbcc");
});

test("a text that is not a hex value gives undefined", () => {
  for (const text of ["", "#", "#12345", "#1234567", "red", "oklch(0.5 0.1 200)", "#ggg"]) expect(parseHex(text)).toBeUndefined();
});

test("while the user types, only a full 6-digit value counts", () => {
  // "#0b0" is a bright green, but it is only a part of "#0b0d10".
  expect(typedHex("#0b0")).toBeUndefined();
  expect(typedHex("0B0D10")).toBe("#0b0d10");
  expect(typedHex("#0b0d1")).toBeUndefined();
});
