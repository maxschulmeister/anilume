import { expect, test } from "vitest";
import { radixBase } from "../src/index.ts";

test("has the 23 color scales and the 6 gray scales", () => {
  const kinds = radixBase.scales.map((scale) => scale.kind);
  expect(kinds.filter((kind) => kind === "color")).toHaveLength(23);
  expect(kinds.filter((kind) => kind === "gray")).toHaveLength(6);
});

test("each scale has 12 steps in light and dark", () => {
  for (const scale of radixBase.scales) {
    expect(scale.light).toHaveLength(12);
    expect(scale.dark).toHaveLength(12);
  }
});

test("steps are the official P3 values in order", () => {
  const blue = radixBase.scales.find((scale) => scale.name === "blue");
  expect(blue?.light[8]).toBe("color(display-p3 0.247 0.556 0.969)");
  expect(blue?.dark[0]).toBe("color(display-p3 0.057 0.081 0.122)");
});
