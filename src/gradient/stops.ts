import { GradientStopLike, RGBA } from "./types";

// Делений на сегмент, где расходятся straight и premultiplied интерполяции.
const SUBDIV = 6;

function sameColor(a: RGBA, b: RGBA): boolean {
  return a.r === b.r && a.g === b.g && a.b === b.b;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// Figma интерполирует градиент по прямой (straight alpha), CSS — premultiplied.
// Расхождение видно только на сегменте, где меняются И цвет, И alpha (напр.
// синий → прозрачный фиолетовый: CSS держит синий, Figma показывает фиолетовый).
// Вставляем промежуточные стопы по прямой интерполяции, чтобы premultiplied-CSS
// шёл через те же точки. На сегментах с постоянной alpha или постоянным цветом
// интерполяции совпадают — не трогаем.
export function expandStops(stops: GradientStopLike[]): GradientStopLike[] {
  if (stops.length < 2) {
    return stops.slice();
  }
  const out: GradientStopLike[] = [stops[0]];
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1];
    const b = stops[i];
    const alphaVaries = a.color.a !== b.color.a;
    const colorVaries = !sameColor(a.color, b.color);
    if (alphaVaries && colorVaries) {
      for (let s = 1; s < SUBDIV; s++) {
        const t = s / SUBDIV;
        out.push({
          position: lerp(a.position, b.position, t),
          color: {
            r: lerp(a.color.r, b.color.r, t),
            g: lerp(a.color.g, b.color.g, t),
            b: lerp(a.color.b, b.color.b, t),
            a: lerp(a.color.a, b.color.a, t),
          },
        });
      }
    }
    out.push(b);
  }
  return out;
}
