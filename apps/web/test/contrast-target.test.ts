import { describe, expect, test } from "vitest";
import { convertTarget, keyValue, levelOf, positionOf, valueAt, valueText } from "../src/lib/contrast-target.ts";

// The contrast target of a category as a slider with levels: WCAG on a log scale from 1 to 10, APCA linear from 0 to 100.

describe("value and position", () => {
  test("WCAG: the position is ln v / ln 10, so the levels are not crowded at the left", () => {
    expect(positionOf("wcag", 1)).toBe(0);
    expect(positionOf("wcag", 10)).toBe(1);
    expect(positionOf("wcag", 3)).toBeCloseTo(0.4771, 4);
    expect(positionOf("wcag", 4.5)).toBeCloseTo(0.6532, 4);
    expect(positionOf("wcag", 7)).toBeCloseTo(0.8451, 4);
  });

  test("APCA: the position is linear from 0 to 100", () => {
    expect(positionOf("apca", 0)).toBe(0);
    expect(positionOf("apca", 60)).toBe(0.6);
    expect(positionOf("apca", 100)).toBe(1);
  });

  test("a value out of the track stays at its end", () => {
    expect(positionOf("wcag", 21)).toBe(1);
    expect(positionOf("wcag", 0.5)).toBe(0);
    expect(positionOf("wcag", 0)).toBe(0);
    expect(positionOf("apca", 108)).toBe(1);
  });

  test("a position gives a value in steps: WCAG 0.1, APCA 1", () => {
    expect(valueAt("wcag", 0.4)).toBe(2.5);
    expect(valueAt("wcag", 0.72)).toBe(5.2);
    expect(valueAt("apca", 0.333)).toBe(33);
    expect(valueAt("apca", 0.876)).toBe(88);
  });

  test("a position past an end gives the end of the track", () => {
    expect(valueAt("wcag", -0.2)).toBe(1);
    expect(valueAt("wcag", 1.3)).toBe(10);
    expect(valueAt("apca", -1)).toBe(0);
    expect(valueAt("apca", 2)).toBe(100);
  });

  test("near a mark (less than 2.5 % of the width), the value snaps to the level", () => {
    // AA 4.5 is at 0.6532.
    expect(valueAt("wcag", 0.64)).toBe(4.5);
    expect(valueAt("wcag", 0.67)).toBe(4.5);
    expect(valueAt("wcag", 0.625)).toBe(4.2);
    // Content 60 is at 0.6.
    expect(valueAt("apca", 0.62)).toBe(60);
    expect(valueAt("apca", 0.58)).toBe(60);
    expect(valueAt("apca", 0.63)).toBe(63);
    // Large 3 is at 0.4771.
    expect(valueAt("wcag", 0.46)).toBe(3);
  });
});

describe("a change of the model", () => {
  test("the value keeps its place between the levels", () => {
    expect(convertTarget(4.5, "wcag", "apca")).toBe(60);
    expect(convertTarget(7, "wcag", "apca")).toBe(75);
    expect(convertTarget(3, "wcag", "apca")).toBe(45);
    expect(convertTarget(60, "apca", "wcag")).toBe(4.5);
    expect(convertTarget(45, "apca", "wcag")).toBe(3);
    // 3.75 is half the way from 3 to 4.5: half the way from 45 to 60 is 52.5, and a half step goes up.
    expect(convertTarget(3.75, "wcag", "apca")).toBe(53);
    // 5.2 is 0.28 of the way from 4.5 to 7: 60 + 0.28 × 15 = 64.2.
    expect(convertTarget(5.2, "wcag", "apca")).toBe(64);
    // 50 is 1/3 of the way from 45 to 60: 3 + 0.5 = 3.5.
    expect(convertTarget(50, "apca", "wcag")).toBe(3.5);
    expect(convertTarget(1, "wcag", "apca")).toBe(0);
    expect(convertTarget(100, "apca", "wcag")).toBe(10);
  });

  test("a value out of the track goes to the end of the other track", () => {
    expect(convertTarget(21, "wcag", "apca")).toBe(100);
    expect(convertTarget(108, "apca", "wcag")).toBe(10);
    expect(convertTarget(0.5, "wcag", "apca")).toBe(0);
  });

  test("the same model keeps the value", () => {
    expect(convertTarget(21, "wcag", "wcag")).toBe(21);
    expect(convertTarget(4.55, "wcag", "wcag")).toBe(4.55);
  });
});

describe("keys", () => {
  test("an arrow key changes the value by one step", () => {
    expect(keyValue("wcag", 4.5, "ArrowRight", false)).toBe(4.6);
    expect(keyValue("wcag", 4.5, "ArrowUp", false)).toBe(4.6);
    expect(keyValue("wcag", 4.5, "ArrowLeft", false)).toBe(4.4);
    expect(keyValue("wcag", 4.5, "ArrowDown", false)).toBe(4.4);
    expect(keyValue("apca", 60, "ArrowRight", false)).toBe(61);
    // A typed value between two steps goes to the next step.
    expect(keyValue("wcag", 4.55, "ArrowRight", false)).toBe(4.6);
    expect(keyValue("wcag", 4.55, "ArrowLeft", false)).toBe(4.5);
  });

  test("Shift with an arrow key, and Page Up or Page Down, go to the next level or to the end of the track", () => {
    expect(keyValue("wcag", 4.5, "ArrowRight", true)).toBe(7);
    expect(keyValue("wcag", 5.2, "PageUp", false)).toBe(7);
    expect(keyValue("wcag", 5.2, "PageDown", false)).toBe(4.5);
    expect(keyValue("wcag", 4.5, "ArrowLeft", true)).toBe(3);
    expect(keyValue("wcag", 7, "PageUp", false)).toBe(10);
    expect(keyValue("wcag", 2, "PageDown", false)).toBe(1);
    expect(keyValue("apca", 50, "ArrowUp", true)).toBe(60);
    expect(keyValue("apca", 80, "ArrowDown", true)).toBe(75);
  });

  test("Home and End go to the ends of the track", () => {
    expect(keyValue("wcag", 4.5, "Home", false)).toBe(1);
    expect(keyValue("wcag", 4.5, "End", false)).toBe(10);
    expect(keyValue("apca", 60, "Home", false)).toBe(0);
    expect(keyValue("apca", 60, "End", false)).toBe(100);
  });

  test("the keys stay on the track, and a value out of the track does not go farther out", () => {
    expect(keyValue("wcag", 10, "ArrowRight", false)).toBe(10);
    expect(keyValue("wcag", 1, "ArrowLeft", false)).toBe(1);
    expect(keyValue("wcag", 21, "ArrowRight", false)).toBe(21);
    expect(keyValue("wcag", 21, "PageUp", false)).toBe(21);
    expect(keyValue("wcag", 21, "ArrowLeft", false)).toBe(10);
    expect(keyValue("wcag", 0.5, "ArrowLeft", false)).toBe(0.5);
    expect(keyValue("wcag", 0.5, "ArrowRight", false)).toBe(1);
  });

  test("other keys do nothing", () => {
    expect(keyValue("wcag", 4.5, "Enter", false)).toBeUndefined();
    expect(keyValue("wcag", 4.5, "a", true)).toBeUndefined();
  });
});

describe("levels and text", () => {
  test("the level of a value is the level that equals it", () => {
    expect(levelOf("wcag", 4.5)?.name).toBe("AA");
    expect(levelOf("wcag", 3)?.name).toBe("Large");
    expect(levelOf("apca", 75)?.name).toBe("Body");
    expect(levelOf("wcag", 4.55)).toBeUndefined();
    expect(levelOf("wcag", 4.4)).toBeUndefined();
    expect(levelOf("apca", 45.5)).toBeUndefined();
  });

  test("the text for a screen reader gives the value and its place between the levels", () => {
    expect(valueText("wcag", 4.5)).toBe("4.5, AA");
    expect(valueText("wcag", 5.2)).toBe("5.2, between AA and AAA");
    expect(valueText("wcag", 2)).toBe("2, below Large");
    expect(valueText("wcag", 21)).toBe("21, above AAA");
    expect(valueText("apca", 60)).toBe("60, Content");
    expect(valueText("apca", 52)).toBe("52, between Large and Content");
    expect(valueText("apca", 0)).toBe("0, below Large");
  });
});
