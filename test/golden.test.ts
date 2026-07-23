import { describe, it, expect } from "vitest";
import { linearToCss } from "../src/gradient/linear";
import { radialToCss } from "../src/gradient/radial";

function stops(pairs: Array<[string, number]>) {
  return pairs.map(([hex, p]) => {
    const n = parseInt(hex.slice(1), 16);
    return { color: { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: 1 }, position: p };
  });
}

describe("golden linear", () => {
  it("L1 vertical 90° → 180deg", () => {
    const r = linearToCss(
      { type: "GRADIENT_LINEAR", gradientStops: stops([["#1EDB73", 0], ["#D4FFE7", 1]]), gradientTransform: [[0, 1, 0], [-1, 0, 1]] as any },
      16, 16
    );
    expect(r.css).toBe("linear-gradient(180deg, #1EDB73 0%, #D4FFE7 100%)");
  });

  it("L10 stroke badge линейный → без падения, валидный угол", () => {
    const r = linearToCss(
      { type: "GRADIENT_LINEAR", gradientStops: stops([["#005B93", 0], ["#009AF9", 1]]), gradientTransform: [[0, -1, 1], [13.270408, 0, -6.135204]] as any },
      61, 24
    );
    expect(r.css.startsWith("linear-gradient(")).toBe(true);
    expect(r.warnings).toEqual([]);
  });
});

describe("golden radial", () => {
  it("R2 axis-aligned → точная строка, без warning", () => {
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
    expect(
      r.css.startsWith("radial-gradient(68.04% 100% at 100% 100%, rgba(232, 223, 116, 0.5) 0%,")
    ).toBe(true);
    expect(r.css.endsWith("rgba(28, 33, 49, 0) 100%)")).toBe(true);
  });

  it("R1 glow → warning на поворот, центр 99.89% 100%", () => {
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
    expect(r.warnings.length).toBeGreaterThan(0);
    expect(r.css).toContain("at 99.89% 100%");
  });
});
