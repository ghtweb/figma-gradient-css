import { RGBA } from "./types";

function chan(x: number): number {
  const v = Math.round(x * 255);
  if (v < 0) {
    return 0;
  }
  if (v > 255) {
    return 255;
  }
  return v;
}

function hex2(v: number): string {
  const s = v.toString(16).toUpperCase();
  return s.length < 2 ? "0" + s : s;
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

// alpha = alpha стопа * opacity всей заливки. >=0.999 считаем непрозрачным.
export function colorToCss(color: RGBA, paintOpacity: number): string {
  const stopA = typeof color.a === "number" ? color.a : 1;
  const alpha = stopA * paintOpacity;
  const r = chan(color.r);
  const g = chan(color.g);
  const b = chan(color.b);
  if (alpha >= 0.999) {
    return "#" + hex2(r) + hex2(g) + hex2(b);
  }
  return "rgba(" + r + ", " + g + ", " + b + ", " + round2(alpha) + ")";
}

// SOLID-заливка: цвет без alpha, прозрачность в paint.opacity.
export function solidToCss(
  color: { r: number; g: number; b: number },
  opacity: number
): string {
  return colorToCss({ r: color.r, g: color.g, b: color.b, a: 1 }, opacity);
}
