import { describe, it, expect } from "vitest";
import { linearToCss } from "../src/gradient/linear";

function hexToRgba(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: 1 };
}
const stops2 = (c0: string, c1: string) => [
  { color: hexToRgba(c0), position: 0 },
  { color: hexToRgba(c1), position: 1 },
];

describe("linearToCss (SVG)", () => {
  it("вертикаль [[0,1,0],[-1,0,1]] → endpoints (0.5,0)→(0.5,1)", () => {
    const r = linearToCss(
      {
        type: "GRADIENT_LINEAR",
        gradientStops: stops2("#1EDB73", "#D4FFE7"),
        gradientTransform: [[0, 1, 0], [-1, 0, 1]] as any,
      },
      16,
      16
    );
    expect(r.warnings).toEqual([]);
    const dec = decodeURIComponent(r.css);
    expect(dec).toContain("<linearGradient");
    expect(dec).toContain("x1='0.5'");
    expect(dec).toContain("y1='0'");
    expect(dec).toContain("x2='0.5'");
    expect(dec).toContain("y2='1'");
    expect(dec).toContain("stop-color='rgb(30,219,115)'");
  });

  it("identity → горизонталь (0,0.5)→(1,0.5)", () => {
    const r = linearToCss(
      {
        type: "GRADIENT_LINEAR",
        gradientStops: stops2("#FFFFFF", "#005B93"),
        gradientTransform: [[1, 0, 0], [0, 1, 0]] as any,
      },
      75,
      24
    );
    const dec = decodeURIComponent(r.css);
    expect(dec).toContain("x1='0'");
    expect(dec).toContain("y1='0.5'");
    expect(dec).toContain("x2='1'");
    expect(dec).toContain("y2='0.5'");
  });

  it("вырожденная трансформа (det=0) → warning, css пустой", () => {
    const r = linearToCss(
      {
        type: "GRADIENT_LINEAR",
        gradientStops: stops2("#000000", "#FFFFFF"),
        gradientTransform: [[0, 0, 0.5], [0, 0, 0.5]] as any,
      },
      10,
      10
    );
    expect(r.warnings.length).toBeGreaterThan(0);
    expect(r.css).toBe("");
  });
});
