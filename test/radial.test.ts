import { describe, it, expect } from "vitest";
import { radialToCss } from "../src/gradient/radial";

describe("radialToCss (SVG)", () => {
  it("axis-aligned эллипс → SVG radial, без warnings", () => {
    const paint = {
      type: "GRADIENT_RADIAL" as const,
      opacity: 0.5,
      gradientStops: [
        { color: { r: 232 / 255, g: 223 / 255, b: 116 / 255, a: 1 }, position: 0 },
        { color: { r: 28 / 255, g: 33 / 255, b: 49 / 255, a: 0 }, position: 1 },
      ],
      gradientTransform: [[-0.734908, 0, 1.234908], [0, -0.5, 1]] as any,
    };
    const r = radialToCss(paint, 570, 116);
    expect(r.warnings).toEqual([]);
    const dec = decodeURIComponent(r.css);
    expect(dec).toContain("<radialGradient");
    expect(dec).toContain("gradientTransform='matrix(");
    expect(dec).toContain("stop-color='rgb(232,223,116)'");
    expect(dec).toContain("stop-opacity='0.5'");
  });

  it("повёрнутый+скошенный эллипс → SVG точный, без warnings", () => {
    const paint = {
      type: "GRADIENT_RADIAL" as const,
      gradientStops: [
        { color: { r: 0.11764706, g: 0.85882354, b: 0.4509804, a: 1 }, position: 0 },
        { color: { r: 0.10196079, g: 0.11764706, b: 0.18431373, a: 0 }, position: 1 },
      ],
      gradientTransform: [[-0.804153, -0.148524, 1.451821], [0.44858, -0.332922, 0.38482]] as any,
    };
    const r = radialToCss(paint, 296, 54);
    // SVG сохраняет поворот/скос точно — предупреждения не нужны.
    expect(r.warnings).toEqual([]);
    const dec = decodeURIComponent(r.css);
    expect(dec).toContain("<radialGradient");
    expect(dec).toContain("gradientTransform='matrix(");
  });
});
