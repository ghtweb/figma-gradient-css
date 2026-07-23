import { describe, it, expect } from "vitest";
import { colorToCss, solidToCss } from "../src/gradient/color";
import { n2, radiusValue } from "../src/gradient/format";

describe("format n2", () => {
  it("режет хвостовые нули", () => {
    expect(n2(180)).toBe("180");
    expect(n2(68.036)).toBe("68.04");
    expect(n2(50.0)).toBe("50");
    expect(n2(-0.001)).toBe("0");
  });
});

describe("radiusValue", () => {
  it("пилюля (радиус >= половины меньшей стороны) → 999px", () => {
    expect(radiusValue(12, 37, 18)).toBe("999px"); // 12 >= 9
    expect(radiusValue(24, 209, 48)).toBe("999px"); // 24 >= 24
  });
  it("обычный радиус → точный px", () => {
    expect(radiusValue(8, 209, 48)).toBe("8px");
    expect(radiusValue(20, 216, 266)).toBe("20px");
    expect(radiusValue(12, 296, 54)).toBe("12px");
  });
});

describe("colorToCss", () => {
  it("непрозрачный → hex uppercase", () => {
    expect(colorToCss({ r: 0.11764706, g: 0.85882354, b: 0.4509804, a: 1 }, 1)).toBe("#1EDB73");
  });

  it("alpha<1 → rgba", () => {
    expect(colorToCss({ r: 0.10196079, g: 0.11764706, b: 0.18431373, a: 0 }, 1)).toBe("rgba(26, 30, 47, 0)");
  });

  it("умножает alpha на paint.opacity", () => {
    expect(colorToCss({ r: 1, g: 1, b: 1, a: 1 }, 0.7)).toBe("rgba(255, 255, 255, 0.7)");
  });

  it("solidToCss: непрозрачный солид", () => {
    expect(solidToCss({ r: 0.10196079, g: 0.11764706, b: 0.18431373 }, 1)).toBe("#1A1E2F");
  });
});
