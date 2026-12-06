import Color from "colorjs.io";

/** Color vision deficiencies, simulated at full severity (Machado, Oliveira and Fernandes, 2009). */
export type Deficiency = "protan" | "deutan" | "tritan";

type Matrix = readonly [readonly number[], readonly number[], readonly number[]];

/** The matrices for linear sRGB, severity 1.0. */
export const deficiencyMatrices: Readonly<Record<Deficiency, Matrix>> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

export const deficiencies = Object.keys(deficiencyMatrices) as Deficiency[];

/** How a color looks with a color vision deficiency. The input is mapped into sRGB first. */
export function simulate(color: Color, deficiency: Deficiency): Color {
  const rgb = color.to("srgb").toGamut({ method: "css" }).to("srgb-linear").coords.map((v) => v ?? 0);
  const m = deficiencyMatrices[deficiency];
  const out = m.map((row) => Math.min(1, Math.max(0, row[0]! * rgb[0]! + row[1]! * rgb[1]! + row[2]! * rgb[2]!)));
  return new Color("srgb-linear", out as [number, number, number]);
}
