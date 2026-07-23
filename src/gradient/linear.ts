import { GradientPaintLike, CssResult } from "./types";
import { invert, apply } from "./matrix";
import { colorToCss } from "./color";
import { expandStops } from "./stops";
import { n2 } from "./format";

export function linearToCss(paint: GradientPaintLike, w: number, h: number): CssResult {
  const warnings: string[] = [];
  const op = typeof paint.opacity === "number" ? paint.opacity : 1;

  let inv;
  try {
    inv = invert(paint.gradientTransform);
  } catch (e) {
    warnings.push("вырожденная трансформа градиента — CSS приблизителен");
    const fallback = paint.gradientStops
      .map((st) => colorToCss(st.color, op) + " " + n2(st.position * 100) + "%")
      .join(", ");
    return { css: "linear-gradient(90deg, " + fallback + ")", warnings: warnings };
  }

  const s = apply(inv, 0, 0.5);
  const e = apply(inv, 1, 0.5);
  const sx = s.x * w;
  const sy = s.y * h;
  const ex = e.x * w;
  const ey = e.y * h;
  const dx = ex - sx;
  const dy = ey - sy;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len === 0) {
    warnings.push("нулевой вектор градиента (вырожденная нода/трансформа)");
  }

  // CSS-угол: 0deg вверх, по часовой.
  let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  deg = ((deg % 360) + 360) % 360;

  // Единичный вектор направления совпадает с (sin θ, -cos θ) CSS-линии.
  const ux = len === 0 ? 0 : dx / len;
  const uy = len === 0 ? 1 : dy / len;
  const rad = (deg * Math.PI) / 180;
  const lineLen = Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad));
  const cx = w / 2;
  const cy = h / 2;
  const ox = cx - (lineLen / 2) * ux;
  const oy = cy - (lineLen / 2) * uy;

  const stops = expandStops(paint.gradientStops).map((st) => {
    const px = sx + st.position * dx;
    const py = sy + st.position * dy;
    const f = lineLen === 0 ? st.position : ((px - ox) * ux + (py - oy) * uy) / lineLen;
    return colorToCss(st.color, op) + " " + n2(f * 100) + "%";
  });

  return { css: "linear-gradient(" + n2(deg) + "deg, " + stops.join(", ") + ")", warnings: warnings };
}
