import { describe, it, expect } from "vitest";
import { invert, apply } from "../src/gradient/matrix";

describe("matrix", () => {
  it("apply тождественной матрицы возвращает точку", () => {
    const id = [[1, 0, 0], [0, 1, 0]] as const;
    const p = apply(id as any, 0.3, 0.7);
    expect(p.x).toBeCloseTo(0.3, 10);
    expect(p.y).toBeCloseTo(0.7, 10);
  });

  it("invert(invert(m)) == m", () => {
    const m = [[-0.734908, 0, 1.234908], [0, -0.5, 1]] as any;
    const back = invert(invert(m));
    expect(back[0][0]).toBeCloseTo(m[0][0], 6);
    expect(back[1][1]).toBeCloseTo(m[1][1], 6);
    expect(back[0][2]).toBeCloseTo(m[0][2], 6);
    expect(back[1][2]).toBeCloseTo(m[1][2], 6);
  });

  it("invert корректно решает apply(inv, apply(m,p)) == p", () => {
    const m = [[0, 1, 0], [-1, 0, 1]] as any;
    const inv = invert(m);
    const g = apply(m, 0.25, 0.6);
    const back = apply(inv, g.x, g.y);
    expect(back.x).toBeCloseTo(0.25, 10);
    expect(back.y).toBeCloseTo(0.6, 10);
  });

  it("invert бросает на вырожденной (det=0)", () => {
    expect(() => invert([[1, 2, 0], [2, 4, 0]] as any)).toThrow();
  });
});
