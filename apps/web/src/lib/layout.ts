/** The width that the table needs for all of its columns. `styles/screen.css` uses the same numbers. */
export const TABLE = 640;
/** The smallest width of the panel. */
export const PANEL = 360;
/** From this window width, the panel is next to the table. Below it, the table or the panel fills the window. */
export const SPLIT = TABLE + PANEL;

/** From this window width, the app bar shows all of its text. Below it, Copy link and Preview show only their icon. */
export const BAR_FULL = 1360;

export type PanelView = "preview" | "export" | null;

/** The width of the panel: the width that the user wants, but not more than the window leaves next to the table. */
export const panelWidth = (wanted: number, windowWidth: number) => Math.round(Math.min(Math.max(wanted, PANEL), windowWidth - TABLE));

/**
 * The panel after a press on Preview or Export. A press on the pressed button hides its view.
 * The pressed Export goes back to the preview; in one pane it goes back to the table.
 */
export function nextPanel(current: PanelView, pressed: NonNullable<PanelView>, isSplit: boolean): PanelView {
  if (current !== pressed) return pressed;
  return pressed === "export" && isSplit ? "preview" : null;
}
