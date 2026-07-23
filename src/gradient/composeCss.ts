import { NodeInput, PaintLike, GradientPaintLike, SolidPaintLike } from "./types";
import { paintToCss } from "./paintToCss";
import { solidToCss } from "./color";
import { radiusValue } from "./format";

function isGradient(p: PaintLike): boolean {
  return String(p.type).indexOf("GRADIENT") === 0;
}

export interface ComposeResult {
  block: string;
  warnings: string[];
}

interface FillEntry {
  img: string | null; // SVG url() для градиента
  color: string | null; // цвет для солида
}

// Собирает один стиль из нескольких слоёв (поддерево ноды):
// все fills → стек background; обводка самого крупного слоя → border.
// layers — в порядке рендера (DFS pre-order, сзади-вперёд).
export function buildComposedCss(layers: NodeInput[]): ComposeResult {
  const warnings: string[] = [];

  // 1. Заливки со всех слоёв в порядке рендера.
  const fillEntries: FillEntry[] = [];
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    if (layer.fills === "MIXED") {
      warnings.push("слой " + layer.nodeType + ": mixed fills пропущены");
      continue;
    }
    const vis = layer.fills.filter((p) => p.visible !== false);
    for (let j = 0; j < vis.length; j++) {
      const p = vis[j];
      if (isGradient(p)) {
        const r = paintToCss(p as GradientPaintLike, layer.width, layer.height);
        for (let k = 0; k < r.warnings.length; k++) {
          warnings.push(r.warnings[k]);
        }
        if (r.css !== "") {
          fillEntries.push({ img: r.css, color: null });
        }
      } else if (p.type === "SOLID") {
        const sp = p as SolidPaintLike;
        const op = typeof sp.opacity === "number" ? sp.opacity : 1;
        fillEntries.push({ img: null, color: solidToCss(sp.color, op) });
      } else if (p.type === "IMAGE") {
        warnings.push("image-заливка пропущена");
      }
    }
  }
  // CSS-порядок: верхний слой первым → реверс порядка рендера.
  fillEntries.reverse();

  // 2. Border — обводка самого крупного по площади слоя.
  let borderGradient: string | null = null;
  let borderColor: string | null = null;
  let borderWidth = 1;
  let bestArea = -1;
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    const vis = layer.strokes.filter((p) => p.visible !== false && (isGradient(p) || p.type === "SOLID"));
    if (vis.length === 0) {
      continue;
    }
    const area = layer.width * layer.height;
    if (area <= bestArea) {
      continue;
    }
    const s = vis[0];
    const bw = typeof layer.strokeWeight === "number" ? layer.strokeWeight : 1;
    if (isGradient(s)) {
      const r = paintToCss(s as GradientPaintLike, layer.width, layer.height);
      if (r.css !== "") {
        for (let k = 0; k < r.warnings.length; k++) {
          warnings.push("stroke: " + r.warnings[k]);
        }
        bestArea = area;
        borderWidth = bw;
        borderGradient = r.css;
        borderColor = null;
      }
    } else {
      const sp = s as SolidPaintLike;
      const op = typeof sp.opacity === "number" ? sp.opacity : 1;
      bestArea = area;
      borderWidth = bw;
      borderColor = solidToCss(sp.color, op);
      borderGradient = null;
    }
  }
  const hasGradientBorder = borderGradient !== null;
  const hasBorder = hasGradientBorder || borderColor !== null;

  // 3. Максимальный border-radius среди слоёв (с размерами слоя — для детекта пилюли).
  let maxR = 0;
  let maxRW = 0;
  let maxRH = 0;
  for (let i = 0; i < layers.length; i++) {
    const cr = layers[i].cornerRadius;
    if (typeof cr === "number" && cr > maxR) {
      maxR = cr;
      maxRW = layers[i].width;
      maxRH = layers[i].height;
    }
  }

  // 4. Сборка background.
  const clip = hasGradientBorder ? " padding-box" : "";
  const bgLayers: string[] = [];
  let bgColor: string | null = null;
  for (let i = 0; i < fillEntries.length; i++) {
    const e = fillEntries[i];
    const isBottom = i === fillEntries.length - 1;
    if (e.img !== null) {
      bgLayers.push(e.img + clip);
    } else if (e.color !== null) {
      // Нижний солид → трейлинг background-color, но НЕ в режиме gradient-border:
      // там трейлинг-цвет залил бы кольцо границы (border-box), перекрыв рамку.
      if (isBottom && !hasGradientBorder) {
        bgColor = e.color;
      } else {
        bgLayers.push("linear-gradient(" + e.color + ", " + e.color + ")" + clip);
      }
    }
  }

  const lines: string[] = [];
  if (hasBorder) {
    lines.push("box-sizing: border-box;");
    if (hasGradientBorder) {
      lines.push("border: " + borderWidth + "px solid transparent;");
    } else {
      lines.push("border: " + borderWidth + "px solid " + borderColor + ";");
    }
  }
  // border-radius только при наличии границы — для чистого стека заливок его
  // задаёт потребитель на блоке.
  if (hasBorder && maxR > 0) {
    lines.push("border-radius: " + radiusValue(maxR, maxRW, maxRH) + ";");
  }

  const allBg: string[] = bgLayers.slice();
  if (hasGradientBorder) {
    allBg.push(borderGradient + " border-box");
  }
  if (bgColor !== null) {
    allBg.push(bgColor);
  }
  if (allBg.length > 0) {
    lines.push("background:\n  " + allBg.join(",\n  ") + ";");
    lines.push("background-repeat: no-repeat;");
    lines.push("background-size: 100% 100%;");
  }

  return { block: lines.join("\n"), warnings: warnings };
}
