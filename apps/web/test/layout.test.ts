import { expect, test } from "vitest";
import { nextPanel, panelWidth, SPLIT } from "../src/lib/layout.ts";

test("the panel is next to the table only when both fit", () => {
  expect(SPLIT).toBe(1000);
});

test("the panel shows the wanted width, but leaves 640 px for the table", () => {
  expect(panelWidth(560, 1440)).toBe(560);
  expect(panelWidth(560, 1100)).toBe(460);
  expect(panelWidth(560, 1000)).toBe(360);
  expect(panelWidth(900, 1440)).toBe(800);
});

test("the panel is 360 px or wider, and the width is a whole number", () => {
  expect(panelWidth(200, 1440)).toBe(360);
  expect(panelWidth(480.6, 1440)).toBe(481);
});

test("a press on Preview shows or hides the preview", () => {
  expect(nextPanel("preview", "preview", true)).toBeNull();
  expect(nextPanel(null, "preview", true)).toBe("preview");
  expect(nextPanel("export", "preview", true)).toBe("preview");
  expect(nextPanel("preview", "preview", false)).toBeNull();
});

test("a press on the pressed Export goes back to the preview, or to the table in one pane", () => {
  expect(nextPanel("preview", "export", true)).toBe("export");
  expect(nextPanel(null, "export", false)).toBe("export");
  expect(nextPanel("export", "export", true)).toBe("preview");
  expect(nextPanel("export", "export", false)).toBeNull();
});
