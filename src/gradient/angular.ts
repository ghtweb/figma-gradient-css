import { GradientPaintLike, CssResult } from "./types";
import { invert, apply } from "./matrix";
import { colorToCss } from "./color";
import { expandStops } from "./stops";
import { n2 } from "./format";

export function angularToCss(paint: GradientPaintLike, w: number, h: number): CssResult {
  const warnings: string[] = [];
  const op = typeof paint.opacity === "number" ? paint.opacity : 1;

  let inv;
  try {
    inv = invert(paint.gradientTransform);
  } catch (e) {
    warnings.push("вырожденная трансформа градиента — см. Figma raw");
    return { css: "", warnings: warnings };
  }

  const c = apply(inv, 0.5, 0.5);
  const ref = apply(inv, 1, 0.5);
  const axC = apply(inv, 0.5, 1);

  // Направление стартового угла (позиция 0).
  const vx = (ref.x - c.x) * w;
  const vy = (ref.y - c.y) * h;
  let from = (Math.atan2(vx, -vy) * 180) / Math.PI;
  from = ((from % 360) + 360) % 360;

  // Эллиптичность: conic всегда круговой развёрткой — предупреждаем, если оси разной длины.
  const lenX = Math.sqrt(vx * vx + vy * vy);
  const ax = (axC.x - c.x) * w;
  const ay = (axC.y - c.y) * h;
  const lenY = Math.sqrt(ax * ax + ay * ay);
  if (lenX > 0 && lenY > 0 && Math.abs(lenX - lenY) / Math.max(lenX, lenY) > 0.05) {
    warnings.push("conic-gradient не передаёт эллиптичность/масштаб развёртки: приближено");
  }

  // SVG не умеет conic, поэтому здесь только CSS conic-приближение (не точное на поворот/скос).
  warnings.push("angular: SVG не поддерживает conic — CSS conic-приближение");

  const posX = c.x * 100;
  const posY = c.y * 100;
  const stops = expandStops(paint.gradientStops)
    .map((st) => colorToCss(st.color, op) + " " + n2(st.position * 100) + "%")
    .join(", ");

  const css =
    "conic-gradient(from " + n2(from) + "deg at " + n2(posX) + "% " + n2(posY) + "%, " + stops + ")";
  return { css: css, warnings: warnings };
}
