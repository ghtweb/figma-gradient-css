import { Matrix } from "./types";

export interface Point {
  x: number;
  y: number;
}

// Инверсия аффинной 2x3 (подразумеваемая нижняя строка [0,0,1]).
export function invert(m: Matrix): Matrix {
  const a = m[0][0];
  const b = m[0][1];
  const c = m[0][2];
  const d = m[1][0];
  const e = m[1][1];
  const f = m[1][2];
  const det = a * e - b * d;
  if (det === 0) {
    throw new Error("degenerate gradientTransform (det=0)");
  }
  const ia = e / det;
  const ib = -b / det;
  const id = -d / det;
  const ie = a / det;
  // Перенос обратного: -Minv * t.
  const ic = -(ia * c + ib * f);
  const iff = -(id * c + ie * f);
  return [[ia, ib, ic], [id, ie, iff]];
}

export function apply(m: Matrix, x: number, y: number): Point {
  return {
    x: m[0][0] * x + m[0][1] * y + m[0][2],
    y: m[1][0] * x + m[1][1] * y + m[1][2],
  };
}
