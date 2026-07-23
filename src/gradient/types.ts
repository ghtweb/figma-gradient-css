export type Matrix = [[number, number, number], [number, number, number]];

export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export type GradientKind =
  | "GRADIENT_LINEAR"
  | "GRADIENT_RADIAL"
  | "GRADIENT_ANGULAR"
  | "GRADIENT_DIAMOND";

export interface GradientStopLike {
  color: RGBA;
  position: number;
}

export interface GradientPaintLike {
  type: GradientKind;
  gradientStops: GradientStopLike[];
  gradientTransform: Matrix;
  opacity?: number;
  visible?: boolean;
}

export interface CssResult {
  css: string;
  warnings: string[];
}

export interface SolidPaintLike {
  type: "SOLID";
  color: { r: number; g: number; b: number };
  opacity?: number;
  visible?: boolean;
}

export type PaintLike = GradientPaintLike | SolidPaintLike | { type: string; visible?: boolean };

export interface NodeInput {
  nodeType: string;
  width: number;
  height: number;
  fills: PaintLike[] | "MIXED";
  strokes: PaintLike[];
  strokeWeight?: number | "MIXED";
  cornerRadius?: number | "MIXED";
  strokeAlign?: string;
}

export interface BuildResult {
  hasGradient: boolean;
  cssBlock: string;
  // Самостоятельная градиентная рамка (mask): прозрачный центр, скругление.
  strokeStandalone: string;
  // Совмещённый fill+border через padding-box/border-box (когда есть градиент-обводка).
  combinedBlock: string;
  warnings: string[];
}
