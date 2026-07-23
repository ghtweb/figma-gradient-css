import { describe, it, expect } from "vitest";
import { expandStops } from "../src/gradient/stops";

describe("expandStops", () => {
  it("постоянная alpha → не добавляет стопы", () => {
    const s = [
      { color: { r: 0, g: 0, b: 0, a: 1 }, position: 0 },
      { color: { r: 1, g: 1, b: 1, a: 1 }, position: 1 },
    ];
    expect(expandStops(s).length).toBe(2);
  });

  it("постоянный цвет, меняется только alpha → не добавляет стопы", () => {
    const s = [
      { color: { r: 1, g: 0, b: 0, a: 1 }, position: 0 },
      { color: { r: 1, g: 0, b: 0, a: 0 }, position: 1 },
    ];
    expect(expandStops(s).length).toBe(2);
  });

  it("меняются И цвет, И alpha → промежуточные стопы по прямой", () => {
    const s = [
      { color: { r: 0, g: 0, b: 1, a: 1 }, position: 0 },
      { color: { r: 1, g: 0, b: 0, a: 0 }, position: 1 },
    ];
    const out = expandStops(s);
    expect(out.length).toBeGreaterThan(2);
    const mid = out.find((x) => Math.abs(x.position - 0.5) < 1e-9);
    expect(mid).toBeTruthy();
    if (mid) {
      expect(mid.color.r).toBeCloseTo(0.5, 6);
      expect(mid.color.b).toBeCloseTo(0.5, 6);
      expect(mid.color.a).toBeCloseTo(0.5, 6);
    }
  });

  it("первый и последний стопы сохраняются", () => {
    const s = [
      { color: { r: 0, g: 0, b: 1, a: 1 }, position: 0 },
      { color: { r: 1, g: 0, b: 0, a: 0 }, position: 1 },
    ];
    const out = expandStops(s);
    expect(out[0].position).toBe(0);
    expect(out[out.length - 1].position).toBe(1);
  });
});
