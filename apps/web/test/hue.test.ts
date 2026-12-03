import { describe, expect, test } from "vitest";
import { hueAt, keyStep, MAX_WITHIN, MIN_WIDTH, MIN_WITHIN, moveRange, partsOf, resizeRange, resizeWithin, widthOf, withinRange, wrapHue } from "../src/lib/hue.ts";

// The math of the hue strip: the hue circle from 0° to 360°, left to right.

describe("position and degrees", () => {
  test("a position on the strip gives whole degrees from 0 to 359; past an end it stays at the end", () => {
    expect(hueAt(0, 360)).toBe(0);
    expect(hueAt(90, 360)).toBe(90);
    expect(hueAt(100.4, 200)).toBe(181);
    expect(hueAt(-20, 360)).toBe(0);
    expect(hueAt(400, 360)).toBe(359);
    expect(hueAt(359.8, 360)).toBe(359);
    expect(hueAt(359.4, 360)).toBe(359);
  });

  test("a hue wraps at 0 and 360", () => {
    expect(wrapHue(370)).toBe(10);
    expect(wrapHue(-1)).toBe(359);
    expect(wrapHue(360)).toBe(0);
    expect(wrapHue(267)).toBe(267);
  });

  test("the arrow keys: 1°, with Shift 10°; other keys do nothing", () => {
    expect(keyStep("ArrowRight", false)).toBe(1);
    expect(keyStep("ArrowUp", true)).toBe(10);
    expect(keyStep("ArrowLeft", false)).toBe(-1);
    expect(keyStep("ArrowDown", true)).toBe(-10);
    expect(keyStep("Enter", false)).toBeUndefined();
  });
});

describe("hue ranges", () => {
  test("a range that wraps past 360 has two parts on the strip", () => {
    expect(partsOf([30, 90])).toEqual([[30, 90]]);
    expect(partsOf([350, 40])).toEqual([[350, 360], [0, 40]]);
    expect(partsOf([330, 0])).toEqual([[330, 360]]);
  });

  test("the width of a range, also past 360", () => {
    expect(widthOf([30, 90])).toBe(60);
    expect(widthOf([350, 40])).toBe(50);
    expect(widthOf([0, 360])).toBe(360);
  });

  test("moving a normal range clamps at 0° and 360° instead of wrapping", () => {
    expect(moveRange([30, 90], 20)).toEqual([50, 110]);
    expect(moveRange([330, 350], 20)).toEqual([340, 360]);
    expect(moveRange([0, 30], -10)).toEqual([0, 30]);
    expect(moveRange([20, 50], -30)).toEqual([0, 30]);
    expect(moveRange([320, 350], 10)).toEqual([330, 360]);
    // The full circle has nowhere to go.
    expect(moveRange([0, 360], 30)).toEqual([0, 360]);
    // An existing wrapped range can still slide out of the wrap into [0, 360].
    expect(moveRange([350, 40], 20)).toEqual([10, 60]);
  });

  test("resizing a normal range keeps the other end and clamps at 0° and 360°", () => {
    expect(resizeRange([30, 90], "to", 10)).toEqual([30, 100]);
    expect(resizeRange([30, 90], "from", -40)).toEqual([0, 90]);
    expect(resizeRange([300, 350], "to", 30)).toEqual([300, 360]);
    // An existing wrapped range can unwrap when dragged across 0/360.
    expect(resizeRange([350, 40], "to", -40)).toEqual([350, 360]);
    expect(resizeRange([350, 40], "from", 20)).toEqual([10, 40]);
  });

  test(`a range keeps a width of ${MIN_WIDTH}° or more, and leaves ${MIN_WIDTH}° of the circle free`, () => {
    expect(resizeRange([30, 90], "to", -100)).toEqual([30, 35]);
    expect(resizeRange([30, 90], "from", 100)).toEqual([85, 90]);
    expect(resizeRange([0, 90], "to", 400)).toEqual([0, 355]);
    expect(resizeRange([90, 360], "from", -400)).toEqual([5, 360]);
    // Narrow hand-edited ranges near an edge never produce negative or >360 bounds.
    expect(resizeRange([0, 3], "from", -5)).toEqual([0, 3]);
    expect(resizeRange([357, 360], "to", 5)).toEqual([357, 360]);
  });

  test("withinRange covers ±within around a hue, handling 0 and 180 boundaries cleanly", () => {
    expect(withinRange(200, 25)).toEqual([175, 225]);
    expect(withinRange(10, 25)).toEqual([345, 35]);
    expect(withinRange(350, 10)).toEqual([340, 360]);
    expect(withinRange(0, 0)).toEqual([0, 0]);
    expect(withinRange(90, 0)).toEqual([90, 90]);
    expect(withinRange(90, 180)).toEqual([0, 360]);
  });

  test(`resizeWithin adjusts symmetric distance and clamps to [${MIN_WITHIN}, ${MAX_WITHIN}]`, () => {
    expect(resizeWithin(20, "to", 10)).toBe(30);
    expect(resizeWithin(20, "from", -10)).toBe(30);
    expect(resizeWithin(20, "from", 50)).toBe(MIN_WITHIN);
    expect(resizeWithin(170, "to", 50)).toBe(MAX_WITHIN);
  });
});

