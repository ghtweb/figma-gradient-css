import { describe, it, expect } from "vitest";
import { angularToCss } from "../src/gradient/angular";
import { diamondToCss } from "../src/gradient/diamond";

const stops2 = [
  { color: { r: 1, g: 0, b: 0, a: 1 }, position: 0 },
  { color: { r: 0, g: 0, b: 1, a: 1 }, position: 1 },
];

describe("angularToCss", () => {
  it("даёт conic-gradient с from и at", () => {
    const paint = {
      type: "GRADIENT_ANGULAR" as const,
      gradientStops: stops2,
      gradientTransform: [[1, 0, 0], [0, 1, 0]] as any,
    };
    const r = angularToCss(paint, 100, 100);
    expect(r.css.startsWith("conic-gradient(from ")).toBe(true);
    expect(r.css).toContain(" at 50% 50%");
    expect(r.css).toContain("#FF0000 0%");
    expect(r.css).toContain("#0000FF 100%");
  });
});

describe("diamondToCss", () => {
  it("приближает radial и добавляет warning", () => {
    const paint = {
      type: "GRADIENT_DIAMOND" as const,
      gradientStops: stops2,
      gradientTransform: [[1, 0, 0], [0, 1, 0]] as any,
    };
    const r = diamondToCss(paint, 100, 100);
    expect(r.css.startsWith('url("data:image/svg+xml,')).toBe(true);
    expect(r.warnings.some((w) => w.indexOf("diamond") >= 0)).toBe(true);
  });
});
