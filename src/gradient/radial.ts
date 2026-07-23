import { GradientPaintLike, CssResult } from "./types";
import { radialSvgUrl } from "./svg";

// Radial рендерим как inline SVG: gradientTransform сохраняет поворот и скос
// эллипса точно (CSS radial-gradient так не умеет).
export function radialToCss(paint: GradientPaintLike, _w: number, _h: number): CssResult {
  const op = typeof paint.opacity === "number" ? paint.opacity : 1;
  try {
    return { css: radialSvgUrl(paint, op), warnings: [] };
  } catch (e) {
    return { css: "", warnings: ["вырожденная трансформа градиента — см. Figma raw"] };
  }
}
