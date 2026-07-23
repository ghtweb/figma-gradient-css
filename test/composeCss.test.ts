import { describe, it, expect } from "vitest";
import { buildComposedCss } from "../src/gradient/composeCss";

function grad(c0: [number, number, number], c1: [number, number, number]) {
  return {
    type: "GRADIENT_LINEAR" as const,
    gradientStops: [
      { color: { r: c0[0], g: c0[1], b: c0[2], a: 1 }, position: 0 },
      { color: { r: c1[0], g: c1[1], b: c1[2], a: 1 }, position: 1 },
    ],
    gradientTransform: [[0, 1, 0], [-1, 0, 1]] as any,
  };
}
const D3916E: [number, number, number] = [211 / 255, 145 / 255, 110 / 255];
const _282F40: [number, number, number] = [40 / 255, 47 / 255, 64 / 255];
const _653D33: [number, number, number] = [101 / 255, 61 / 255, 51 / 255];
const _1B1E2B: [number, number, number] = [27 / 255, 30 / 255, 43 / 255];
function sc(t: [number, number, number]) {
  return { r: t[0], g: t[1], b: t[2] };
}

describe("buildComposedCss", () => {
  it("двухслойная карточка (stroke-full + bg) → один combined-стиль", () => {
    // Порядок рендера: сначала внешний слой-рамка, затем внутренний фон.
    const layers = [
      {
        nodeType: "INSTANCE",
        width: 216,
        height: 266,
        cornerRadius: 20,
        strokeWeight: 1,
        fills: [
          { type: "SOLID" as const, color: sc(_1B1E2B), visible: false },
          grad(D3916E, _282F40),
        ],
        strokes: [grad(D3916E, _282F40)],
      },
      {
        nodeType: "INSTANCE",
        width: 214,
        height: 264,
        cornerRadius: 19,
        strokeWeight: 1,
        fills: [
          { type: "SOLID" as const, color: sc(_1B1E2B) },
          grad(_653D33, _1B1E2B),
        ],
        strokes: [grad(D3916E, _282F40)],
      },
    ];
    const r = buildComposedCss(layers);
    expect(r.warnings).toEqual([]);
    expect(r.block).toContain("box-sizing: border-box;");
    expect(r.block).toContain("border: 1px solid transparent;"); // gradient border от крупнейшего слоя
    expect(r.block.indexOf("border-radius")).toBe(-1); // скругление задаёт элемент
    expect(r.block).toContain(" padding-box");
    expect(r.block).toContain(" border-box");
    expect(r.block).toContain("background-size: 100% 100%;");
    // верхний слой (bg-градиент) первым в background
    const bgStart = r.block.indexOf("background:");
    expect(r.block.indexOf(" border-box", bgStart)).toBeGreaterThan(r.block.lastIndexOf(" padding-box"));
  });

  it("солид-обводка крупнейшего слоя → обычный border", () => {
    const layers = [
      {
        nodeType: "FRAME",
        width: 100,
        height: 100,
        cornerRadius: 8,
        strokeWeight: 2,
        fills: [grad(_653D33, _1B1E2B)],
        strokes: [{ type: "SOLID" as const, color: { r: 1, g: 0, b: 0 } }],
      },
    ];
    const r = buildComposedCss(layers);
    expect(r.block).toContain("border: 2px solid #FF0000;");
    expect(r.block.indexOf("border-radius")).toBe(-1);
  });

  it("нет слоёв → пустой блок", () => {
    const r = buildComposedCss([]);
    expect(r.block).toBe("");
  });
});
