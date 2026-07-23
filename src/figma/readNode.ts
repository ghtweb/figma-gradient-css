import { NodeInput, PaintLike } from "../gradient/types";

export interface RawGradient {
  source: "fill" | "stroke";
  type: string;
  gradientStops: unknown;
  gradientTransform: unknown;
}

function paintsOf(value: unknown): PaintLike[] | "MIXED" {
  if (value === figma.mixed) {
    return "MIXED";
  }
  if (!value) {
    return [];
  }
  // ReadonlyArray<Paint> структурно совместим с PaintLike[].
  return (value as unknown) as PaintLike[];
}

function numOrMixed(value: unknown): number | "MIXED" | undefined {
  if (typeof value === "number") {
    return value;
  }
  if (value === figma.mixed) {
    return "MIXED";
  }
  return undefined;
}

export function readNodeInput(node: SceneNode): NodeInput {
  const anyNode = node as unknown as {
    fills?: unknown;
    strokes?: unknown;
    width?: number;
    height?: number;
    strokeWeight?: unknown;
    cornerRadius?: unknown;
    strokeAlign?: unknown;
  };
  const strokesVal = "strokes" in anyNode ? anyNode.strokes : [];
  const strokes = strokesVal === figma.mixed || !strokesVal ? [] : ((strokesVal as unknown) as PaintLike[]);
  return {
    nodeType: node.type,
    width: typeof anyNode.width === "number" ? anyNode.width : 0,
    height: typeof anyNode.height === "number" ? anyNode.height : 0,
    fills: "fills" in anyNode ? paintsOf(anyNode.fills) : [],
    strokes: strokes,
    strokeWeight: "strokeWeight" in anyNode ? numOrMixed(anyNode.strokeWeight) : undefined,
    cornerRadius: "cornerRadius" in anyNode ? numOrMixed(anyNode.cornerRadius) : undefined,
    strokeAlign: typeof anyNode.strokeAlign === "string" ? anyNode.strokeAlign : undefined,
  };
}

// DFS pre-order (родитель перед детьми = порядок рендера сзади-вперёд).
// TEXT пропускаем (это контент, не стиль карточки), как и невидимые ноды.
// Включаем только ноды с видимой заливкой или обводкой.
export function readSubtree(node: SceneNode): NodeInput[] {
  const out: NodeInput[] = [];
  function walk(n: SceneNode): void {
    if (n.visible === false) {
      return;
    }
    if (n.type !== "TEXT") {
      const inp = readNodeInput(n);
      const hasFill = inp.fills !== "MIXED" && inp.fills.some((p) => p.visible !== false);
      const hasStroke = inp.strokes.some((p) => p.visible !== false);
      if (hasFill || hasStroke) {
        out.push(inp);
      }
    }
    const kids = (n as unknown as { children?: SceneNode[] }).children;
    if (kids !== undefined) {
      for (let i = 0; i < kids.length; i++) {
        walk(kids[i]);
      }
    }
  }
  walk(node);
  return out;
}

function collectRaw(paints: unknown, source: "fill" | "stroke"): RawGradient[] {
  const out: RawGradient[] = [];
  if (!paints || paints === figma.mixed) {
    return out;
  }
  const arr = (paints as unknown) as Array<{
    type: string;
    visible?: boolean;
    gradientStops?: unknown;
    gradientTransform?: unknown;
  }>;
  for (let i = 0; i < arr.length; i++) {
    const p = arr[i];
    if (p.visible === false) {
      continue;
    }
    if (String(p.type).indexOf("GRADIENT") === 0) {
      out.push({
        source: source,
        type: p.type,
        gradientStops: p.gradientStops,
        gradientTransform: p.gradientTransform,
      });
    }
  }
  return out;
}

export function readRawGradients(node: SceneNode): RawGradient[] {
  const anyNode = node as unknown as { fills?: unknown; strokes?: unknown };
  const fromFills = collectRaw("fills" in anyNode ? anyNode.fills : null, "fill");
  const fromStrokes = collectRaw("strokes" in anyNode ? anyNode.strokes : null, "stroke");
  return fromFills.concat(fromStrokes);
}
