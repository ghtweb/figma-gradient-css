import { GradientPaintLike, GradientStopLike } from "./types";
import { invert, apply } from "./matrix";
import { expandStops } from "./stops";

// Число для SVG-атрибута: до 5 знаков, без хвостовых нулей, -0 → 0.
function nf(x: number): string {
  const r = Math.round(x * 100000) / 100000;
  return String(r === 0 ? 0 : r);
}

function ch(x: number): number {
  const v = Math.round(x * 255);
  if (v < 0) {
    return 0;
  }
  if (v > 255) {
    return 255;
  }
  return v;
}

function stopEls(stops: GradientStopLike[], op: number): string {
  return expandStops(stops)
    .map(function (s) {
      const alpha = (typeof s.color.a === "number" ? s.color.a : 1) * op;
      const off = Math.round(s.position * 10000) / 10000;
      let el =
        "<stop offset='" + off + "' stop-color='rgb(" + ch(s.color.r) + "," + ch(s.color.g) + "," + ch(s.color.b) + ")'";
      if (alpha < 0.999) {
        el += " stop-opacity='" + Math.round(alpha * 1000) / 1000 + "'";
      }
      return el + "/>";
    })
    .join("");
}

// Минимальное кодирование под data-URI внутри url("..."): SVG на одинарных
// кавычках, поэтому кодируем только то, что ломает URI/CSS. `#` обязателен —
// иначе `url(#g)` воспримется как фрагмент data-URI, а не ссылка внутри SVG.
function enc(s: string): string {
  return s
    .split("%").join("%25")
    .split("<").join("%3C")
    .split(">").join("%3E")
    .split("#").join("%23")
    .split('"').join("'")
    .split(" ").join("%20");
}

function wrap(def: string): string {
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' preserveAspectRatio='none' viewBox='0 0 1 1'>" +
    "<defs>" + def + "</defs><rect width='1' height='1' fill='url(#g)'/></svg>";
  return 'url("data:image/svg+xml,' + enc(svg) + '")';
}

// objectBoundingBox → нормализованное 0..1 пространство ноды, как у Figma;
// неквадратный бокс растягивает так же, как Figma. Хендлы берём в этом же
// пространстве (без пикселей), поэтому вывод resolution-independent.
export function linearSvgUrl(paint: GradientPaintLike, op: number): string {
  const inv = invert(paint.gradientTransform);
  const s = apply(inv, 0, 0.5);
  const e = apply(inv, 1, 0.5);
  const def =
    "<linearGradient id='g' gradientUnits='objectBoundingBox' x1='" + nf(s.x) + "' y1='" + nf(s.y) +
    "' x2='" + nf(e.x) + "' y2='" + nf(e.y) + "'>" + stopEls(paint.gradientStops, op) + "</linearGradient>";
  return wrap(def);
}

export function radialSvgUrl(paint: GradientPaintLike, op: number): string {
  const inv = invert(paint.gradientTransform);
  const c = apply(inv, 0.5, 0.5);
  const rx = apply(inv, 1, 0.5);
  const ry = apply(inv, 0.5, 1);
  // Единичный круг (cx=cy=0, r=1) → эллипс Figma: столбцы матрицы = радиус-векторы,
  // перенос = центр. Поворот и скос сохраняются точно.
  const m =
    "matrix(" + nf(rx.x - c.x) + "," + nf(rx.y - c.y) + "," + nf(ry.x - c.x) + "," + nf(ry.y - c.y) +
    "," + nf(c.x) + "," + nf(c.y) + ")";
  const def =
    "<radialGradient id='g' gradientUnits='objectBoundingBox' cx='0' cy='0' r='1' gradientTransform='" + m + "'>" +
    stopEls(paint.gradientStops, op) + "</radialGradient>";
  return wrap(def);
}
