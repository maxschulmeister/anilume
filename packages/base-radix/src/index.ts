import * as radix from "@radix-ui/colors";

const grays = ["gray", "mauve", "slate", "sage", "olive", "sand"] as const;

// prettier-ignore
const colors = [
  "tomato", "red", "ruby", "crimson", "pink", "plum", "purple", "violet", "iris", "indigo",
  "blue", "cyan", "teal", "jade", "green", "grass", "brown", "orange", "sky", "mint",
  "lime", "yellow", "amber",
] as const;

type Name = (typeof grays)[number] | (typeof colors)[number];

function scale(name: Name, kind: "color" | "gray") {
  return {
    name,
    kind,
    light: Object.values(radix[`${name}P3`]),
    dark: Object.values(radix[`${name}DarkP3`]),
  };
}

/** The official Radix Colors 3.0 scales, as P3 values. */
export const radixBase = {
  name: "radix",
  // Step 9 is the solid step. Step 10, its hover step, follows its lightness.
  solid: { step: 8, follow: [9] },
  background: { light: "#ffffff", dark: "#111111" },
  scales: [
    ...colors.map((name) => scale(name, "color")),
    ...grays.map((name) => scale(name, "gray")),
  ],
};
