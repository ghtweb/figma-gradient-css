import { describe, it, expect } from "vitest";
import { buildNodeCss } from "../src/gradient/nodeToCss";

const radialGlow = {
  type: "GRADIENT_RADIAL" as const,
  gradientStops: [
    { color: { r: 0.11764706, g: 0.85882354, b: 0.4509804, a: 1 }, position: 0 },
    { color: { r: 0.10196079, g: 0.11764706, b: 0.18431373, a: 0 }, position: 1 },
  ],
  gradientTransform: [[-0.804153, -0.148524, 1.451821], [0.44858, -0.332922, 0.38482]] as any,
};
const solidBase = {
  type: "SOLID" as const,
  color: { r: 0.10196079, g: 0.11764706, b: 0.18431373 },
};

describe("buildNodeCss", () => {
  it("стек [solid, radial] → background: radial, #1A1E2F (реверс + трейлинг цвет)", () => {
    const node = {
      nodeType: "FRAME",
      width: 296,
      height: 54,
      fills: [solidBase, radialGlow],
      strokes: [],
    };
    const r = buildNodeCss(node);
    expect(r.hasGradient).toBe(true);
    expect(r.cssBlock.startsWith('background: url("data:image/svg+xml,')).toBe(true);
    expect(r.cssBlock).toContain(", #1a1e2f;");
    expect(r.warnings).toEqual([]); // SVG-radial без приближения
  });

  it("TEXT-нода → добавляет background-clip:text", () => {
    const node = {
      nodeType: "TEXT",
      width: 75,
      height: 24,
      fills: [
        {
          type: "GRADIENT_LINEAR" as const,
          gradientStops: [
            { color: { r: 1, g: 1, b: 1, a: 1 }, position: 0 },
            { color: { r: 0, g: 0.357, b: 0.576, a: 1 }, position: 1 },
          ],
          gradientTransform: [[1, 0, 0], [0, 1, 0]] as any,
        },
      ],
      strokes: [],
    };
    const r = buildNodeCss(node);
    expect(r.cssBlock).toContain("background-clip: text;");
    expect(r.cssBlock).toContain("color: transparent;");
  });

  it("MIXED fills → warning, без CSS", () => {
    const node = { nodeType: "TEXT", width: 10, height: 10, fills: "MIXED" as const, strokes: [] };
    const r = buildNodeCss(node);
    expect(r.hasGradient).toBe(false);
    expect(r.cssBlock).toBe("");
    expect(r.warnings.some((w) => w.indexOf("разная") >= 0)).toBe(true);
  });

  it("вырожденный размер (w=0) → hasGradient true, CSS не считаем, warning", () => {
    const node = { nodeType: "FRAME", width: 0, height: 14.4, fills: [radialGlow], strokes: [] };
    const r = buildNodeCss(node);
    expect(r.hasGradient).toBe(true);
    expect(r.cssBlock).toBe("");
    expect(r.warnings.some((w) => w.indexOf("вырожденн") >= 0)).toBe(true);
  });

  it("градиент-обводка → strokeBlock, отдельно от fills", () => {
    const node = {
      nodeType: "COMPONENT",
      width: 61,
      height: 24,
      fills: [],
      strokes: [
        {
          type: "GRADIENT_LINEAR" as const,
          gradientStops: [
            { color: { r: 0, g: 0.357, b: 0.576, a: 1 }, position: 0 },
            { color: { r: 0, g: 0.604, b: 0.976, a: 1 }, position: 1 },
          ],
          gradientTransform: [[0, -1, 1], [13.270408, 0, -6.135204]] as any,
        },
      ],
    };
    const r = buildNodeCss(node);
    expect(r.hasGradient).toBe(true);
    expect(r.cssBlock).toBe("");
    expect(r.strokeStandalone).toContain('url("data:image/svg+xml,');
    expect(r.strokeStandalone).toContain("mask-composite: exclude;");
    expect(r.strokeStandalone).toContain("border: 1px solid transparent;");
  });

  it("невидимые заливки пропускаются", () => {
    const node = {
      nodeType: "FRAME",
      width: 100,
      height: 100,
      fills: [{ type: "GRADIENT_LINEAR", visible: false } as any, solidBase],
      strokes: [],
    };
    const r = buildNodeCss(node);
    expect(r.hasGradient).toBe(false);
  });

  it("пустой css-слой градиента отбрасывается", () => {
    const unknownGradient = {
      type: "GRADIENT_FOO" as any,
      gradientStops: [
        { color: { r: 1, g: 1, b: 1, a: 1 }, position: 0 },
        { color: { r: 0, g: 0, b: 0, a: 1 }, position: 1 },
      ],
      gradientTransform: [[1, 0, 0], [0, 1, 0]] as any,
    };
    const node = {
      nodeType: "FRAME",
      width: 100,
      height: 100,
      fills: [unknownGradient as any],
      strokes: [],
    };
    const r = buildNodeCss(node);
    expect(r.hasGradient).toBe(true);
    expect(r.cssBlock.indexOf("background: ,")).toBe(-1);
    expect(r.cssBlock.indexOf(", ,")).toBe(-1);
    expect(r.warnings.some((w) => w.indexOf("неизвестный тип") >= 0)).toBe(true);
  });

  it("SOLID в середине стека → linear-gradient(c,c)", () => {
    const bottomSolid = {
      type: "SOLID" as const,
      color: { r: 0.10196079, g: 0.11764706, b: 0.18431373 },
    };
    const midSolid = {
      type: "SOLID" as const,
      color: { r: 1, g: 1, b: 1 },
    };
    const topGradient = {
      type: "GRADIENT_LINEAR" as const,
      gradientStops: [
        { color: { r: 1, g: 1, b: 1, a: 1 }, position: 0 },
        { color: { r: 0, g: 0.357, b: 0.576, a: 1 }, position: 1 },
      ],
      gradientTransform: [[1, 0, 0], [0, 1, 0]] as any,
    };
    // Figma-порядок: index 0 — нижний слой, поэтому bottomSolid идёт первым.
    const node = {
      nodeType: "FRAME",
      width: 100,
      height: 100,
      fills: [bottomSolid, midSolid, topGradient],
      strokes: [],
    };
    const r = buildNodeCss(node);
    expect(r.cssBlock.startsWith('background: url("data:image/svg+xml,')).toBe(true); // верхний градиент первым (SVG)
    expect(r.cssBlock).toContain("linear-gradient(#ffffff, #ffffff)");
    expect(r.cssBlock).toContain(", #1a1e2f;");
  });

  const strokeRadial = {
    type: "GRADIENT_RADIAL" as const,
    gradientStops: [
      { color: { r: 0.11764706, g: 0.85882354, b: 0.4509804, a: 1 }, position: 0 },
      { color: { r: 0.15686275, g: 0.18431373, b: 0.25098041, a: 0.4 }, position: 1 },
    ],
    gradientTransform: [[-1.246299, -0.111564, 1.734713], [-0.080943, -0.072192, 0.612664]] as any,
  };

  it("combined: fill+border → padding-box/border-box, box-sizing, border-radius", () => {
    const node = {
      nodeType: "FRAME",
      width: 296,
      height: 54,
      fills: [solidBase, radialGlow],
      strokes: [strokeRadial],
      strokeWeight: 2,
      cornerRadius: 12,
      strokeAlign: "INSIDE",
    };
    const r = buildNodeCss(node);
    expect(r.combinedBlock).toContain("box-sizing: border-box;");
    expect(r.combinedBlock).toContain("border: 2px solid transparent;");
    expect(r.combinedBlock.indexOf("border-radius")).toBe(-1); // скругление задаёт элемент
    expect(r.combinedBlock).toContain(" padding-box");
    // обводка (border-box) идёт последним слоем — после всех padding-box.
    const bgStart = r.combinedBlock.indexOf("background:");
    const lastPad = r.combinedBlock.lastIndexOf(" padding-box");
    const borderBox = r.combinedBlock.indexOf(" border-box", bgStart);
    expect(borderBox).toBeGreaterThan(lastPad);
    // fill остаётся доступен отдельным блоком.
    expect(r.cssBlock.startsWith('background: url("data:image/svg+xml,')).toBe(true);
  });

  it("combined: strokeAlign OUTSIDE → warning", () => {
    const node = {
      nodeType: "FRAME",
      width: 296,
      height: 54,
      fills: [solidBase],
      strokes: [strokeRadial],
      strokeWeight: 2,
      strokeAlign: "OUTSIDE",
    };
    const r = buildNodeCss(node);
    expect(r.combinedBlock).toContain("border: 2px solid transparent;");
    expect(r.warnings.some((w) => w.indexOf("strokeAlign") >= 0)).toBe(true);
  });

  it("solid-обводка (без градиент-обводки) → border в CSS-блоке (без border-radius)", () => {
    const node = {
      nodeType: "FRAME",
      width: 209,
      height: 48,
      cornerRadius: 8,
      strokeWeight: 1,
      fills: [
        {
          type: "GRADIENT_LINEAR" as const,
          gradientStops: [
            { color: { r: 0.06, g: 0.71, b: 0.575, a: 1 }, position: 0 },
            { color: { r: 0.027, g: 0.31, b: 0.25, a: 1 }, position: 1 },
          ],
          gradientTransform: [[0, 1, 0], [-25, 0, 13]] as any,
        },
      ],
      strokes: [{ type: "SOLID" as const, color: { r: 0.2, g: 0.9, b: 0.6 } }],
    };
    const r = buildNodeCss(node);
    expect(r.hasGradient).toBe(true);
    expect(r.cssBlock).toContain("border: 1px solid #");
    expect(r.cssBlock.indexOf("border-radius")).toBe(-1); // скругление задаёт элемент
    expect(r.cssBlock).toContain("box-sizing: border-box;");
    expect(r.combinedBlock).toBe("");
  });

  it("чистый fill-градиент (без обводки) → без border-radius", () => {
    const node = {
      nodeType: "FRAME",
      width: 200,
      height: 100,
      cornerRadius: 16,
      fills: [
        {
          type: "GRADIENT_LINEAR" as const,
          gradientStops: [
            { color: { r: 1, g: 0.8, b: 0, a: 1 }, position: 0 },
            { color: { r: 0.97, g: 0.6, b: 0, a: 1 }, position: 1 },
          ],
          gradientTransform: [[1, 0, 0], [0, 1, 0]] as any,
        },
      ],
      strokes: [],
    };
    const r = buildNodeCss(node);
    expect(r.cssBlock.indexOf("border-radius")).toBe(-1);
    expect(r.cssBlock.startsWith('background: url("data:image/svg+xml,')).toBe(true);
  });
});
