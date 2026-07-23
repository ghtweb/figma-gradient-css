import { GradientPaintLike, CssResult } from "./types";
import { radialToCss } from "./radial";

// Diamond не имеет CSS-аналога — приближаем radial и предупреждаем.
export function diamondToCss(paint: GradientPaintLike, w: number, h: number): CssResult {
  const r = radialToCss(paint, w, h);
  return {
    css: r.css,
    warnings: r.warnings.concat(["diamond-градиент приближён radial-gradient (нет CSS-аналога)"]),
  };
}
