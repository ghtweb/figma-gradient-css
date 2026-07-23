import { GradientPaintLike, CssResult } from "./types";
import { linearSvgUrl } from "./svg";

// Linear рендерим как inline SVG (objectBoundingBox) — точно повторяет Figma
// на любом соотношении сторон.
export function linearToCss(paint: GradientPaintLike, _w: number, _h: number): CssResult {
  const op = typeof paint.opacity === "number" ? paint.opacity : 1;
  try {
    return { css: linearSvgUrl(paint, op), warnings: [] };
  } catch (e) {
    return { css: "", warnings: ["вырожденная трансформа градиента — см. Figma raw"] };
  }
}
