import { GradientPaintLike, CssResult } from "./types";
import { linearToCss } from "./linear";
import { radialToCss } from "./radial";
import { angularToCss } from "./angular";
import { diamondToCss } from "./diamond";

export function paintToCss(paint: GradientPaintLike, w: number, h: number): CssResult {
  if (paint.type === "GRADIENT_LINEAR") {
    return linearToCss(paint, w, h);
  }
  if (paint.type === "GRADIENT_RADIAL") {
    return radialToCss(paint, w, h);
  }
  if (paint.type === "GRADIENT_ANGULAR") {
    return angularToCss(paint, w, h);
  }
  if (paint.type === "GRADIENT_DIAMOND") {
    return diamondToCss(paint, w, h);
  }
  return { css: "", warnings: ["неизвестный тип градиента: " + paint.type] };
}
