import { describe, it, expect } from "vitest";
import { linearToCss } from "../src/gradient/linear";
import { radialToCss } from "../src/gradient/radial";

function stops(pairs: Array<[string, number]>) {
  return pairs.map(([hex, p]) => {
    const n = parseInt(hex.slice(1), 16);
    return { color: { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: 1 }, position: p };
  });
}

// Реальные трансформы из Luck-Rewards. SVG-вывод точный, поэтому проверяем
// структуру (linear/radial, endpoints/matrix, цвета) и отсутствие warnings.
describe("golden linear (SVG)", () => {
  it("L1 vertical", () => {
    const r = linearToCss(
      { type: "GRADIENT_LINEAR", gradientStops: stops([["#1EDB73", 0], ["#D4FFE7", 1]]), gradientTransform: [[0, 1, 0], [-1, 0, 1]] as any },
      16, 16
    );
    const dec = decodeURIComponent(r.css);
    expect(dec).toContain("<linearGradient");
    expect(dec).toContain("x1='0.5'");
    expect(dec).toContain("x2='0.5'");
    expect(r.warnings).toEqual([]);
  });

  it("L10 stroke badge линейный", () => {
    const r = linearToCss(
      { type: "GRADIENT_LINEAR", gradientStops: stops([["#005B93", 0], ["#009AF9", 1]]), gradientTransform: [[0, -1, 1], [13.270408, 0, -6.135204]] as any },
      61, 24
    );
    const dec = decodeURIComponent(r.css);
    expect(dec.startsWith('url("data:image/svg+xml,')).toBe(true);
    expect(dec).toContain("<linearGradient");
    expect(r.warnings).toEqual([]);
  });
});

describe("golden radial (SVG)", () => {
  it("R2 axis-aligned → без warnings", () => {
    const r = radialToCss(
      {
        type: "GRADIENT_RADIAL",
        opacity: 0.5,
        gradientStops: [
          { color: { r: 232 / 255, g: 223 / 255, b: 116 / 255, a: 1 }, position: 0 },
          { color: { r: 28 / 255, g: 33 / 255, b: 49 / 255, a: 0 }, position: 1 },
        ],
        gradientTransform: [[-0.734908, 0, 1.234908], [0, -0.5, 1]] as any,
      },
      570, 116
    );
    expect(r.warnings).toEqual([]);
    expect(decodeURIComponent(r.css)).toContain("<radialGradient");
  });

  it("R1 glow (повёрнут+скошен) → SVG точный, без warnings", () => {
    const r = radialToCss(
      {
        type: "GRADIENT_RADIAL",
        gradientStops: [
          { color: { r: 0.11764706, g: 0.85882354, b: 0.4509804, a: 1 }, position: 0 },
          { color: { r: 0.10196079, g: 0.11764706, b: 0.18431373, a: 0 }, position: 1 },
        ],
        gradientTransform: [[-0.804153, -0.148524, 1.451821], [0.44858, -0.332922, 0.38482]] as any,
      },
      296, 54
    );
    expect(r.warnings).toEqual([]);
    expect(decodeURIComponent(r.css)).toContain("gradientTransform='matrix(");
  });
});
