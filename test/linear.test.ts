import { describe, it, expect } from "vitest";
import { linearToCss } from "../src/gradient/linear";

const stops2 = (c0: string, c1: string) => [
  { color: hexToRgba(c0), position: 0 },
  { color: hexToRgba(c1), position: 1 },
];

function hexToRgba(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: 1 };
}

describe("linearToCss", () => {
  it("вертикаль [[0,1,0],[-1,0,1]] → 180deg (L1)", () => {
    const paint = {
      type: "GRADIENT_LINEAR" as const,
      gradientStops: stops2("#1EDB73", "#D4FFE7"),
      gradientTransform: [[0, 1, 0], [-1, 0, 1]] as any,
    };
    const r = linearToCss(paint, 16, 16);
    expect(r.css).toBe("linear-gradient(180deg, #1EDB73 0%, #D4FFE7 100%)");
    expect(r.warnings).toEqual([]);
  });

  it("горизонталь-identity → 90deg (L2)", () => {
    const paint = {
      type: "GRADIENT_LINEAR" as const,
      gradientStops: stops2("#FFFFFF", "#005B93"),
      gradientTransform: [[1, 0, 0], [0, 1, 0]] as any,
    };
    const r = linearToCss(paint, 75, 24);
    expect(r.css).toBe("linear-gradient(90deg, #FFFFFF 0%, #005B93 100%)");
  });

  it("нулевой вектор (вырожденная трансформа) → warning, без падения", () => {
    const paint = {
      type: "GRADIENT_LINEAR" as const,
      gradientStops: stops2("#000000", "#FFFFFF"),
      gradientTransform: [[0, 0, 0.5], [0, 0, 0.5]] as any,
    };
    // трансформа с det=0 — invert бросит; проверяем что linearToCss ловит и предупреждает
    const r = linearToCss(paint, 10, 10);
    expect(r.warnings.length).toBeGreaterThan(0);
  });
});
