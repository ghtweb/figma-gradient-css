import { GradientPaintLike, CssResult } from "./types";
import { invert, apply } from "./matrix";
import { colorToCss } from "./color";
import { expandStops } from "./stops";
import { n2 } from "./format";

export function radialToCss(paint: GradientPaintLike, w: number, h: number): CssResult {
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
  const rxE = apply(inv, 1, 0.5);
  const ryE = apply(inv, 0.5, 1);

  const cxPx = c.x * w;
  const cyPx = c.y * h;
  const rxVx = rxE.x * w - cxPx;
  const rxVy = rxE.y * h - cyPx;
  const ryVx = ryE.x * w - cxPx;
  const ryVy = ryE.y * h - cyPx;

  // Длины радиус-векторов — для детекции поворота/скоса (нормировка cosang).
  const rxLen = Math.sqrt(rxVx * rxVx + rxVy * rxVy);
  const ryLen = Math.sqrt(ryVx * ryVx + ryVy * ryVy);

  const circle = Math.abs(rxLen - ryLen) < 0.5;
  const rotDeg = (Math.atan2(rxVy, rxVx) * 180) / Math.PI;
  // 0° и 180° одинаково «по оси».
  const rotAbs = Math.min(Math.abs(rotDeg), Math.abs(Math.abs(rotDeg) - 180));
  if (!circle && rotAbs > 0.5) {
    warnings.push(
      "эллипс повёрнут ~" + n2(rotAbs) + "°: CSS radial-gradient не выразит поворот, приближено"
    );
  }
  // Скос: оси должны быть перпендикулярны.
  const dot = rxVx * ryVx + rxVy * ryVy;
  const cosang = rxLen > 0 && ryLen > 0 ? dot / (rxLen * ryLen) : 0;
  if (Math.abs(cosang) > 0.01) {
    warnings.push("оси эллипса не перпендикулярны (скос): приближено");
  }

  // Размеры для CSS — габариты эллипса по осям экрана (проекция обоих радиус-векторов).
  // Для axis-aligned совпадает с длинами осей; для повёрнутого даёт реальный
  // горизонтальный/вертикальный охват, а не длину скошенной оси.
  const rxExtent = Math.sqrt(rxVx * rxVx + ryVx * ryVx);
  const ryExtent = Math.sqrt(rxVy * rxVy + ryVy * ryVy);
  const sizeX = w > 0 ? (rxExtent / w) * 100 : 0;
  const sizeY = h > 0 ? (ryExtent / h) * 100 : 0;
  const posX = w > 0 ? (cxPx / w) * 100 : 0;
  const posY = h > 0 ? (cyPx / h) * 100 : 0;

  const stops = expandStops(paint.gradientStops)
    .map((st) => colorToCss(st.color, op) + " " + n2(st.position * 100) + "%")
    .join(", ");

  const css =
    "radial-gradient(" +
    n2(sizeX) + "% " + n2(sizeY) + "% at " + n2(posX) + "% " + n2(posY) + "%, " +
    stops + ")";
  return { css: css, warnings: warnings };
}
