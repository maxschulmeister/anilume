# Design: a simple web app

This document is the design of the web app. It replaces the first design, which showed the engine config as a form.

## The problem with the first design

- The left column is the config, field by field, in the words of the engine: palette, rule, spread, ladder, category, main point, limit, override, strict mode.
- Each section has a paragraph that explains it. The interface explains; it does not show.
- The result is in four tabs. The color scales, which the user came for, are in the second tab as a table of numbers.
- All controls have the same weight. The brand color is one of seven closed rows, below a block of presets.
- One thing has two places: a preset button changes a palette row that is somewhere else.

## The user and the job

The user is a designer. The designer knows: a brand color, hex values, light and dark mode, "accessible contrast", and color scales such as those of Radix or Tailwind. The designer does not know the engine.

The job, in this order:

1. Give a brand color.
2. See a complete color system.
3. Judge it in a real interface.
4. Adjust a small number of things.
5. Take the code.

A first-time user must be able to do each step without a text that explains it.

## Principles

1. **The colors are the interface.** Each color shows as its scale. The user changes a color where the color is. There is no second list of the same colors.
2. **One screen.** No tabs for the result. Your colors are on the left, the preview is on the right.
3. **Show, do not explain.** The main screen has no description paragraphs. A control has a short label and a result that changes at once. If a control needs a sentence, give it a better name or a better form. Help text is permitted only in the advanced parts, and then one line.
4. **The words of a designer.** See the vocabulary below.
5. **Simple first.** Three levels:
   - Always visible: brand color, gray style, status style, number of chart colors, light or dark, export.
   - One click: the details of a color, the details of a step, the settings.
   - Advanced, closed by default: rules, the steps editor, contrast targets for each group.
6. **A problem shows where it is,** with one button that corrects it.

## Vocabulary

| Engine | App |
|---|---|
| palette | color |
| the solid step, the input color | the color (the hex value of the row) |
| step | step (as in `--brand-9`) |
| `neutral.pure`, `tinted`, `harmonic` | Gray: Pure, Tinted, Harmonic |
| `semantics.classic`, `withoutRedGreen` | Status: Classic, Color-blind safe |
| `categorical(n)`, the palette `series` | Charts, with a count |
| fix, relate, spread | Exact, Follow, Auto |
| hue, chroma, lightness | the same words, in Advanced only |
| `adjust` | Adjust for contrast |
| override | a step that you set by hand: "Edit this step", "Reset step" |
| `contexts` | Background (light, dark) |
| category | group of steps: "group" (in the steps editor only) |
| ladder, main point | not on the main screen. In the steps editor: "position", "main step" |
| limit | contrast target |
| diagnostic `contrast` | Low contrast |
| diagnostic `adjusted` | Adjusted for contrast (a note, not a problem) |
| diagnostic `order` | Step order |
| diagnostic `distance` | Colors too similar |
| `distance.deficiencies` | Check for color blindness |
| `distance.minimum` | Minimum difference (in the steps editor) |
| `strict` | Fail on low contrast (in the steps editor) |

These words must not be on the main screen: ladder, spread, relate, rule, category, limit, override, strict, CIEDE2000, solid step, chroma, preset, palette.

## Layout (1024 px and wider)

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ Color                  ✓ No issues   ↶ ↷   ☀/☾   ⚙   Copy link   [ Export ]          │
├─────────────────────────────────────┬────────────────────────────────────────────────┤
│  Backgrounds Components  Borders  Solid Text     ← legend, one line                  │
│                                     │                                                │
│ Colors                       + Add  │                                                │
│ brand                 [■ #3D63DD] ⌄ │                                                │
│ ▇▇▇▇▇▇▇▇▇▇▇▇                        │                                                │
│                                     │            The example interface               │
│ Gray       [Pure|Tinted|Harmonic]   │            in the mode of the switch,          │
│ neutral           Follows brand   ⌄ │            on the page background              │
│ ▇▇▇▇▇▇▇▇▇▇▇▇                        │            of the user                         │
│                                     │                                                │
│ Status  [Classic|Color-blind safe]  │                                                │
│ negative                   Auto   ⌄ │                                                │
│ ▇▇▇▇▇▇▇▇▇▇▇▇                        │                                                │
│ warning … positive … info …         │                                                │
│                                     │                                                │
│ Charts                    [− 5 +]   │                                                │
│ series                     Auto   ⌄ │                                                │
│ ▇ ▇ ▇ ▇ ▇                           │                                                │
└─────────────────────────────────────┴────────────────────────────────────────────────┘
```

- **Header,** one line: the name; the status; undo and redo; the mode switch; the settings; "Copy link"; "Export" as the one primary button of the screen.
- **Left column, "your colors":** a fixed width (about 30rem). It scrolls by itself.
- **Right column, the preview:** the remaining width. It scrolls by itself. It has no heading and no description.

### The legend

At the top of the left column, in line with the swatches below it: the name of each group of steps above the steps of that group (Backgrounds, Components, Borders, Solid, Text), and below the names the step numbers (1 to 12). It comes from the shared shape, so a custom group shows its own name. This is the only place that teaches what the steps are for. A name never wraps and never breaks with a hyphen: at each width from 320 px it fits, also when the column gets a scroll bar.

### Groups of colors

The left column has four groups. Each group has a heading, and on the same line the one control of the group.

| Group | Which colors | Control on the heading line |
|---|---|---|
| Colors | each color that is not in a group below. The brand color is the first | "Add" (a new color) |
| Gray | each gray | Pure, Tinted, Harmonic |
| Status | the colors with the names negative, warning, positive and info (and the other names that the roles know) | Classic, Color-blind safe |
| Charts | each color with a count | a stepper for the count, 0 to 12. 0 removes the chart colors |

- A control shows a selection only when the config is equal to that choice. If not, no option is selected.
- A control changes the colors that its group shows, with the names that they have. It does not add a second gray because the first gray has a different name.
- Each option of the Gray and Status controls has a tooltip of some words that says what it does.
- A row stays in its group while its color picker is open.
- An empty group shows its heading and one button: "Add gray", "Add status colors", "Add chart colors".
- The grouping is a pure function of the config and the result, with tests.

### A color row

- Line 1: the name. On the right: the color control, then a button that opens the details.
- Line 2: the strip. One swatch for each step, in one bar. Each swatch is a button.
- The color control is a small swatch with a value. For an exact color, the value is the hex value. For other colors it says "Auto" or "Follows brand", with a tooltip that says how the app selects the color. A click opens a color picker with a hex field. The hex field has the focus with its text selected, so that a user can type or paste a value at once. A value applies when it has 6 digits (3 digits apply when the user leaves the field: "#0b0" can be the start of "#0b0d10"). A selection there makes the color exact.
- A strip is one stop for the Tab key. The arrow keys move between its swatches.
- A color with a count shows one strip with the main color of each member (for example 5 swatches for 5 chart colors), not one row for each member.

### A swatch

- Pointer above it, or focus: the step number and the hex value, and what its mark means ("has an issue", "set by hand").
- A click opens a small panel:
  - The name and step, and what the step is for: "brand 9 · Solid".
  - The hex value with a copy button. The OKLCH value with a copy button.
  - The contrast against the background: the WCAG ratio and the APCA value.
  - If the step has a problem or a note: one sentence and its fix button.
  - "Edit this step": a color field. It sets the step by hand for the mode on the screen. A step that is set by hand has a mark on its swatch and a "Reset step" button.
- A step with a problem has a mark on its swatch. "Colors too similar" has no step: its mark is on the main swatch of each of the two colors.

### The details of a color

The details open below the strip, in the row. Top to bottom:

1. Name.
2. Advanced (closed): hue, chroma and lightness, each with Exact, Follow or Auto and its values; "Adjust for contrast" (a switch, with one line of help); the steps that are set by hand; the option to use the shared steps again.
3. Remove color. If another color follows this one, the button is disabled and one line says which color.

### The mode switch

One switch for light and dark. It sets three things together: the strips, the preview, and the app itself. The surround must be equal to the mode of the colors that the user judges. The first value comes from the system. The choice is kept. It replaces the menu with System, Light and Dark.

### The status and the problems

- The header shows "No issues" with a check mark, or "2 issues" in the warning color. The count is the number of items in the list.
- A click opens a list. Each item has a short title in the words of the vocabulary, the place (color, step, mode), the message, and its fix button.
- "Colors too similar" is one item for all pairs. It lists the pairs ("brand and accent are hard to tell apart.", without the numbers of the difference) and has one fix button for each different fix.
- Notes ("Adjusted for contrast") are not problems. They are in the same list in a closed part, with a count. A note says what the app changed and why. It has no button: a note is information, and its engine fix (a lower contrast target) is not what a user wants after the selection of a target.
- A fix waits while the engine calculates, as now.

### The settings

A small panel from the settings button in the header. The button has the text "Settings" when the header has space (1024 px and wider):

1. **Background:** a color for light and a color for dark.
2. **Text contrast:** AA (4.5) or AAA (7). It sets the contrast target of the text group against the background. If the config has a different target, no option is selected. If there is no group with the name "text", this control is not shown.
3. **Check for color blindness:** a switch.
4. **Customize steps:** opens the steps editor.
5. **Start over:** sets the default colors. Undo gives the colors back.

### The steps editor (advanced)

A dialog. It has the editor of the first design: one lane for each group, with its range and its main step; the details of the selected group (name, start, main step, end, number of steps, contrast targets); "Add group". It also has "Minimum difference" and "Fail on low contrast". One line of help at the top, not more.

### Export

The "Export" button opens a dialog: the format (CSS, Tailwind, shadcn/ui, JSON), the code, "Copy" and "Download". Each format has one line that says where the code goes. The shadcn/ui format has a closed part "Roles" with the selection of the colors for each role.

### The preview

The example interface of the first design, one time, in the mode of the switch, on the background of the user. Remove the text above it. The chart shows each chart color.

### Narrow screens (below 1024 px)

One column. A switch at the top selects "Colors" or "Preview". The header keeps the name, the status, the mode switch and "Export". Undo, redo, the settings and "Copy link" go into one menu if there is no space.

### Loading

On the first load, the strips show as empty placeholders. There is no text such as "Calculating". During a new calculation the last result stays, and the header shows the small activity mark.

## What goes away

- The tabs Preview, Scales, Warnings and Export, and the `tab` parameter of the link (an old link with it must still open).
- The table of scales. The strips and the swatch panel replace it.
- The presets section. The group controls replace it.
- The preview in light and dark side by side.
- Each description paragraph on the main screen.
- The menu with System, Light and Dark.

## What must stay as it is

- The link (`c` and `r`), undo and redo for the config and the roles, the Web Worker, the fixes, the roles of the shadcn/ui export, the steps set by hand, the editing of groups, the app theme made by the engine.
- The logic in `src/lib` and its tests. Add to it; do not write it again.
- Keyboard use, labels for each control, WCAG AA for text in both modes, a visible focus indicator, and no horizontal page scroll from 320 px.

## Acceptance

A reviewer checks these in a browser at 1440 px, 1024 px and 390 px, in light and dark.

1. Without a scroll at 1440 × 900, the first screen shows the brand color control, each color strip, the preview and "Export".
2. The main screen has no description paragraph and none of the forbidden words of the vocabulary.
3. Each task takes three actions or less from the main screen:
   1. Set the brand color to `#0f766e`.
   2. Make the gray pure.
   3. Make the status colors safe for color blindness.
   4. Get 8 chart colors.
   5. Add a second color.
   6. Copy the hex value of brand step 9.
   7. See the dark mode.
   8. Change the dark background.
   9. Set one step by hand, and reset it.
   10. Find a problem and correct it (for example, set step 11 of the brand color by hand to a light color: the header shows "1 issue", and its fix is "Reset step 11"). A brand color with low contrast and "Text contrast" AAA gives no problem: the app adjusts the steps and shows notes.
   11. Copy the Tailwind code.
4. A change shows in the strips and in the preview without a page change.
5. `bun run test`, `bun run typecheck` and the build pass. The browser shows no errors.
