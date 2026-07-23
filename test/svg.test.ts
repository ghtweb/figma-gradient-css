import { describe, it, expect } from "vitest";
import { linearSvgUrl, radialSvgUrl } from "../src/gradient/svg";

const green = { r: 0.11764706, g: 0.85882354, b: 0.4509804, a: 1 };
const white = { r: 1, g: 1, b: 1, a: 1 };
const clearDark = { r: 0.10196079, g: 0.11764706, b: 0.18431373, a: 0 };

describe("linearSvgUrl", () => {
  it("objectBoundingBox + endpoints из inverse-transform", () => {
    const url = linearSvgUrl(
      {
        type: "GRADIENT_LINEAR",
        gradientStops: [{ color: green, position: 0 }, { color: white, position: 1 }],
        gradientTransform: [[0, 1, 0], [-1, 0, 1]] as any,
      },
      1
    );
    const dec = decodeURIComponent(url);
    expect(dec.startsWith('url("data:image/svg+xml,<svg')).toBe(true);
    expect(dec).toContain("<linearGradient");
    expect(dec).toContain("gradientUnits='objectBoundingBox'");
    expect(dec).toContain("x1='0.5'");
    expect(dec).toContain("y1='0'");
    expect(dec).toContain("x2='0.5'");
    expect(dec).toContain("y2='1'");
    expect(dec).toContain("stop-color='rgb(30,219,115)'");
    expect(dec).toContain("fill='url(#g)'");
  });
});

describe("radialSvgUrl", () => {
  it("gradientTransform matrix + прозрачный конец", () => {
    const url = radialSvgUrl(
      {
        type: "GRADIENT_RADIAL",
        gradientStops: [{ color: green, position: 0 }, { color: clearDark, position: 1 }],
        gradientTransform: [[-0.804153, -0.148524, 1.451821], [0.44858, -0.332922, 0.38482]] as any,
      },
      1
    );
    const dec = decodeURIComponent(url);
    expect(dec).toContain("<radialGradient");
    expect(dec).toContain("gradientUnits='objectBoundingBox'");
    expect(dec).toContain("cx='0'");
    expect(dec).toContain("r='1'");
    expect(dec).toContain("gradientTransform='matrix(");
    expect(dec).toContain("stop-color='rgb(30,219,115)'");
    expect(dec).toContain("stop-opacity='0'");
  });

  it("paint.opacity умножается в stop-opacity", () => {
    const url = radialSvgUrl(
      {
        type: "GRADIENT_RADIAL",
        opacity: 0.5,
        gradientStops: [{ color: white, position: 0 }, { color: green, position: 1 }],
        gradientTransform: [[1, 0, 0], [0, 1, 0]] as any,
      },
      0.5
    );
    const dec = decodeURIComponent(url);
    expect(dec).toContain("stop-opacity='0.5'");
  });
});
