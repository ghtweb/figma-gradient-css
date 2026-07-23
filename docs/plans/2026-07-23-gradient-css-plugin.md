# Gradient CSS (Figma Dev Mode) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Плагин Figma Dev Mode (codegen), который читает сырьё заливки ноды (`gradientStops` + `gradientTransform`) и выдаёт корректный CSS-градиент прямо в панели Inspect, плюс блок с сырым представлением для ИИ.

**Architecture:** Ядро — чистые функции без зависимостей от Figma (`src/gradient/*`), вход = plain-объекты, выход = строки CSS + предупреждения. Тонкий слой `src/figma/*` + `src/code.ts` читает ноду и регистрирует codegen-хендлер. Сборка esbuild в один `code.js`.

**Tech Stack:** TypeScript, esbuild (bundle IIFE), vitest, `@figma/plugin-typings`.

## Global Constraints

- Editor: `editorType: ["dev"]`, `capabilities: ["codegen"]`. UI-iframe нет.
- Код: БЕЗ `async/await` (codegen-хендлер синхронный, возвращает массив); БЕЗ optional chaining (`?.`) и БЕЗ `??` — явные `typeof x === "..." ? ... : ...`.
- Комментарии — на русском, только неочевидное «почему».
- Цвета на входе: каналы 0..1. На выходе: непрозрачный → `#RRGGBB` (uppercase); иначе → `rgba(r, g, b, a)` (0..255, alpha 2 знака, разделитель `", "`).
- alpha стопа умножается на `paint.opacity` (по умолчанию 1).
- Позиции/радиусы/центр — в `%`. Числа — до 2 знаков без хвостовых нулей.
- CSS-угол: `0deg` вверх, по часовой (`deg = atan2(dx, -dy)`).
- Порядок слоёв `background`: реверс массива Figma-fills (верхний Figma-fill → первый CSS-слой). Нижний SOLID → трейлинг `background-color`.
- Не коммитить автоматически чужие копирайты; коммиты по шагам плана.

---

## File Structure

```
figma-gradient-css/
  manifest.json              # Dev Mode codegen плагин
  package.json               # скрипты build/watch/test/typecheck
  tsconfig.json
  esbuild.config.mjs
  vitest.config.ts
  code.js                    # артефакт сборки (в .gitignore)
  .gitignore
  src/
    code.ts                  # entry: figma.codegen.on("generate")
    figma/
      readNode.ts            # SceneNode → NodeInput + RawGradient[]
    gradient/
      types.ts               # все типы ядра
      matrix.ts              # invert / apply
      format.ts              # n2 (число для CSS)
      color.ts               # colorToCss / solidToCss
      linear.ts              # linearToCss
      radial.ts              # radialToCss
      angular.ts             # angularToCss (conic)
      diamond.ts             # diamondToCss (radial + warning)
      paintToCss.ts          # диспатч по type
      nodeToCss.ts           # buildNodeCss: стек fills → background
  test/
    matrix.test.ts
    color.test.ts
    linear.test.ts
    radial.test.ts
    angular.test.ts
    nodeToCss.test.ts
    golden.test.ts           # регрессия на реальных эталонах
```

---

## Task 1: Каркас проекта + matrix.ts

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `esbuild.config.mjs`, `.gitignore`
- Create: `src/gradient/types.ts`
- Create: `src/gradient/matrix.ts`
- Test: `test/matrix.test.ts`

**Interfaces:**
- Consumes: —
- Produces:
  - `types.ts`: `Matrix = [[number,number,number],[number,number,number]]`; `RGBA = {r:number;g:number;b:number;a:number}`; `GradientKind`; `GradientStopLike = {color:RGBA;position:number}`; `GradientPaintLike = {type:GradientKind;gradientStops:GradientStopLike[];gradientTransform:Matrix;opacity?:number;visible?:boolean}`; `CssResult = {css:string;warnings:string[]}`.
  - `matrix.ts`: `Point = {x:number;y:number}`; `invert(m:Matrix):Matrix`; `apply(m:Matrix,x:number,y:number):Point`.

- [ ] **Step 1: Каркас конфигов**

`package.json`:
```json
{
  "name": "figma-gradient-css",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "build": "node esbuild.config.mjs",
    "watch": "node esbuild.config.mjs --watch",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit"
  },
  "devDependencies": {
    "@figma/plugin-typings": "^1.100.0",
    "esbuild": "^0.24.0",
    "typescript": "^5.6.0",
    "vitest": "^2.1.0"
  }
}
```

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2019",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2019"],
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["@figma/plugin-typings"]
  },
  "include": ["src", "test"]
}
```

`vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "node", include: ["test/**/*.test.ts"] },
});
```

`esbuild.config.mjs`:
```js
import { context, build } from "esbuild";

const opts = {
  entryPoints: ["src/code.ts"],
  bundle: true,
  outfile: "code.js",
  target: "es2019",
  format: "iife",
  logLevel: "info",
};

if (process.argv.includes("--watch")) {
  const ctx = await context(opts);
  await ctx.watch();
} else {
  await build(opts);
}
```

`.gitignore`:
```
node_modules/
code.js
```

- [ ] **Step 2: Установить зависимости**

Run: `cd /Users/ivanpletnev/Projects/figma-gradient-css && npm install`
Expected: `node_modules` создан, без ошибок.

- [ ] **Step 3: Написать типы ядра**

`src/gradient/types.ts`:
```ts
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
```

- [ ] **Step 4: Написать failing-тест на matrix**

`test/matrix.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { invert, apply } from "../src/gradient/matrix";

describe("matrix", () => {
  it("apply тождественной матрицы возвращает точку", () => {
    const id = [[1, 0, 0], [0, 1, 0]] as const;
    const p = apply(id as any, 0.3, 0.7);
    expect(p.x).toBeCloseTo(0.3, 10);
    expect(p.y).toBeCloseTo(0.7, 10);
  });

  it("invert(invert(m)) == m", () => {
    const m = [[-0.734908, 0, 1.234908], [0, -0.5, 1]] as any;
    const back = invert(invert(m));
    expect(back[0][0]).toBeCloseTo(m[0][0], 6);
    expect(back[1][1]).toBeCloseTo(m[1][1], 6);
    expect(back[0][2]).toBeCloseTo(m[0][2], 6);
    expect(back[1][2]).toBeCloseTo(m[1][2], 6);
  });

  it("invert корректно решает apply(inv, apply(m,p)) == p", () => {
    const m = [[0, 1, 0], [-1, 0, 1]] as any;
    const inv = invert(m);
    const g = apply(m, 0.25, 0.6);
    const back = apply(inv, g.x, g.y);
    expect(back.x).toBeCloseTo(0.25, 10);
    expect(back.y).toBeCloseTo(0.6, 10);
  });

  it("invert бросает на вырожденной (det=0)", () => {
    expect(() => invert([[1, 2, 0], [2, 4, 0]] as any)).toThrow();
  });
});
```

- [ ] **Step 5: Запустить — убедиться что падает**

Run: `npm test -- test/matrix.test.ts`
Expected: FAIL (`invert`/`apply` не найдены).

- [ ] **Step 6: Реализовать matrix.ts**

`src/gradient/matrix.ts`:
```ts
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
```

- [ ] **Step 7: Запустить — зелёный**

Run: `npm test -- test/matrix.test.ts`
Expected: PASS (4 теста).

- [ ] **Step 8: Commit**

```bash
git init
git add -A
git commit -m "feat: каркас проекта + matrix (invert/apply)"
```

---

## Task 2: format.ts + color.ts

**Files:**
- Create: `src/gradient/format.ts`, `src/gradient/color.ts`
- Test: `test/color.test.ts`

**Interfaces:**
- Consumes: `RGBA` из `types.ts`.
- Produces:
  - `format.ts`: `n2(x:number):string` — округление до 2 знаков, без хвостовых нулей.
  - `color.ts`: `colorToCss(color:RGBA, paintOpacity:number):string`; `solidToCss(color:{r:number;g:number;b:number}, opacity:number):string`.

- [ ] **Step 1: Failing-тест**

`test/color.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { colorToCss, solidToCss } from "../src/gradient/color";
import { n2 } from "../src/gradient/format";

describe("format n2", () => {
  it("режет хвостовые нули", () => {
    expect(n2(180)).toBe("180");
    expect(n2(68.036)).toBe("68.04");
    expect(n2(50.0)).toBe("50");
    expect(n2(-0.001)).toBe("0");
  });
});

describe("colorToCss", () => {
  it("непрозрачный → hex uppercase", () => {
    expect(colorToCss({ r: 0.11764706, g: 0.85882354, b: 0.4509804, a: 1 }, 1)).toBe("#1EDB73");
  });

  it("alpha<1 → rgba", () => {
    expect(colorToCss({ r: 0.10196079, g: 0.11764706, b: 0.18431373, a: 0 }, 1)).toBe("rgba(26, 30, 47, 0)");
  });

  it("умножает alpha на paint.opacity", () => {
    expect(colorToCss({ r: 1, g: 1, b: 1, a: 1 }, 0.7)).toBe("rgba(255, 255, 255, 0.7)");
  });

  it("solidToCss: непрозрачный солид", () => {
    expect(solidToCss({ r: 0.10196079, g: 0.11764706, b: 0.18431373 }, 1)).toBe("#1A1E2F");
  });
});
```

- [ ] **Step 2: Запустить — падает**

Run: `npm test -- test/color.test.ts`
Expected: FAIL (модули не найдены).

- [ ] **Step 3: Реализовать format.ts**

`src/gradient/format.ts`:
```ts
// Число для CSS: до 2 знаков после запятой, без хвостовых нулей.
export function n2(x: number): string {
  const r = Math.round(x * 100) / 100;
  // -0 → 0
  return String(r === 0 ? 0 : r);
}
```

- [ ] **Step 4: Реализовать color.ts**

`src/gradient/color.ts`:
```ts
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
```

- [ ] **Step 5: Запустить — зелёный**

Run: `npm test -- test/color.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: format.n2 + color (colorToCss/solidToCss)"
```

---

## Task 3: linear.ts

**Files:**
- Create: `src/gradient/linear.ts`
- Test: `test/linear.test.ts`

**Interfaces:**
- Consumes: `GradientPaintLike`, `CssResult` (types); `invert`,`apply` (matrix); `colorToCss` (color); `n2` (format).
- Produces: `linearToCss(paint:GradientPaintLike, w:number, h:number):CssResult`.

**Алгоритм (обоснование в спеке, раздел «Математика → linear»):** endpoints `T⁻¹·(0,0.5)`/`(1,0.5)` → пиксели → CSS-угол `atan2(dx,-dy)` → пересчёт позиций стопов на CSS-линию длиной `|W·sinθ|+|H·cosθ|`.

- [ ] **Step 1: Failing-тест**

`test/linear.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { linearToCss } from "../src/gradient/linear";

const stops2 = (c0: string, c1: string) => [
  { color: hexToRgba(c0), position: 0 },
  { color: hexToRgba(c1), position: 1 },
];

function hexToRgba(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: 1 };
}

describe("linearToCss", () => {
  it("вертикаль [[0,1,0],[-1,0,1]] → 180deg (L1)", () => {
    const paint = {
      type: "GRADIENT_LINEAR" as const,
      gradientStops: stops2("#1EDB73", "#D4FFE7"),
      gradientTransform: [[0, 1, 0], [-1, 0, 1]] as any,
    };
    const r = linearToCss(paint, 16, 16);
    expect(r.css).toBe("linear-gradient(180deg, #1EDB73 0%, #D4FFE7 100%)");
    expect(r.warnings).toEqual([]);
  });

  it("горизонталь-identity → 90deg (L2)", () => {
    const paint = {
      type: "GRADIENT_LINEAR" as const,
      gradientStops: stops2("#FFFFFF", "#005B93"),
      gradientTransform: [[1, 0, 0], [0, 1, 0]] as any,
    };
    const r = linearToCss(paint, 75, 24);
    expect(r.css).toBe("linear-gradient(90deg, #FFFFFF 0%, #005B93 100%)");
  });

  it("нулевой вектор (вырожденная трансформа) → warning, без падения", () => {
    const paint = {
      type: "GRADIENT_LINEAR" as const,
      gradientStops: stops2("#000000", "#FFFFFF"),
      gradientTransform: [[0, 0, 0.5], [0, 0, 0.5]] as any,
    };
    // трансформа с det=0 — invert бросит; проверяем что linearToCss ловит и предупреждает
    const r = linearToCss(paint, 10, 10);
    expect(r.warnings.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Запустить — падает**

Run: `npm test -- test/linear.test.ts`
Expected: FAIL (`linearToCss` не найден).

- [ ] **Step 3: Реализовать linear.ts**

`src/gradient/linear.ts`:
```ts
import { GradientPaintLike, CssResult } from "./types";
import { invert, apply } from "./matrix";
import { colorToCss } from "./color";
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

  const stops = paint.gradientStops.map((st) => {
    const px = sx + st.position * dx;
    const py = sy + st.position * dy;
    const f = lineLen === 0 ? st.position : ((px - ox) * ux + (py - oy) * uy) / lineLen;
    return colorToCss(st.color, op) + " " + n2(f * 100) + "%";
  });

  return { css: "linear-gradient(" + n2(deg) + "deg, " + stops.join(", ") + ")", warnings: warnings };
}
```

- [ ] **Step 4: Запустить — зелёный**

Run: `npm test -- test/linear.test.ts`
Expected: PASS (3 теста).

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: linearToCss с пересчётом позиций стопов на CSS-линию"
```

---

## Task 4: radial.ts

**Files:**
- Create: `src/gradient/radial.ts`
- Test: `test/radial.test.ts`

**Interfaces:**
- Consumes: `GradientPaintLike`,`CssResult`; `invert`,`apply`; `colorToCss`; `n2`.
- Produces: `radialToCss(paint:GradientPaintLike, w:number, h:number):CssResult`.

**Алгоритм:** center `T⁻¹·(0.5,0.5)`, оси до `(1,0.5)`/`(0.5,1)` → пиксели → магнитуды `rx/ry`; поворот `atan2(rxVy,rxVx)` и неперпендикулярность осей → warning; `radial-gradient(rx% ry% at cx% cy%, …)`.

- [ ] **Step 1: Failing-тест**

`test/radial.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { radialToCss } from "../src/gradient/radial";

describe("radialToCss", () => {
  it("axis-aligned эллипс (off-diag=0) → точно, без warning (R2)", () => {
    const paint = {
      type: "GRADIENT_RADIAL" as const,
      opacity: 0.5,
      gradientStops: [
        { color: { r: 232 / 255, g: 223 / 255, b: 116 / 255, a: 1 }, position: 0 },
        { color: { r: 28 / 255, g: 33 / 255, b: 49 / 255, a: 0 }, position: 1 },
      ],
      gradientTransform: [[-0.734908, 0, 1.234908], [0, -0.5, 1]] as any,
    };
    const r = radialToCss(paint, 570, 116);
    expect(r.warnings).toEqual([]);
    expect(r.css).toBe(
      "radial-gradient(68.04% 100% at 100% 100%, rgba(232, 223, 116, 0.5) 0%, rgba(28, 33, 49, 0) 100%)"
    );
  });

  it("повёрнутый+скошенный эллипс → warning (R1)", () => {
    const paint = {
      type: "GRADIENT_RADIAL" as const,
      gradientStops: [
        { color: { r: 0.11764706, g: 0.85882354, b: 0.4509804, a: 1 }, position: 0 },
        { color: { r: 0.10196079, g: 0.11764706, b: 0.18431373, a: 0 }, position: 1 },
      ],
      gradientTransform: [[-0.804153, -0.148524, 1.451821], [0.44858, -0.332922, 0.38482]] as any,
    };
    const r = radialToCss(paint, 296, 54);
    expect(r.warnings.length).toBeGreaterThan(0);
    // центр совпадает с Figma-экспортом
    expect(r.css).toContain("at 99.89% 100%");
  });
});
```

- [ ] **Step 2: Запустить — падает**

Run: `npm test -- test/radial.test.ts`
Expected: FAIL.

- [ ] **Step 3: Реализовать radial.ts**

`src/gradient/radial.ts`:
```ts
import { GradientPaintLike, CssResult } from "./types";
import { invert, apply } from "./matrix";
import { colorToCss } from "./color";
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

  const rx = Math.sqrt(rxVx * rxVx + rxVy * rxVy);
  const ry = Math.sqrt(ryVx * ryVx + ryVy * ryVy);

  const circle = Math.abs(rx - ry) < 0.5;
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
  const cosang = rx > 0 && ry > 0 ? dot / (rx * ry) : 0;
  if (Math.abs(cosang) > 0.01) {
    warnings.push("оси эллипса не перпендикулярны (скос): приближено");
  }

  const sizeX = w > 0 ? (rx / w) * 100 : 0;
  const sizeY = h > 0 ? (ry / h) * 100 : 0;
  const posX = w > 0 ? (cxPx / w) * 100 : 0;
  const posY = h > 0 ? (cyPx / h) * 100 : 0;

  const stops = paint.gradientStops
    .map((st) => colorToCss(st.color, op) + " " + n2(st.position * 100) + "%")
    .join(", ");

  const css =
    "radial-gradient(" +
    n2(sizeX) + "% " + n2(sizeY) + "% at " + n2(posX) + "% " + n2(posY) + "%, " +
    stops + ")";
  return { css: css, warnings: warnings };
}
```

- [ ] **Step 4: Запустить — зелёный**

Run: `npm test -- test/radial.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: radialToCss (точный axis-aligned + warning на поворот/скос)"
```

---

## Task 5: angular.ts + diamond.ts

**Files:**
- Create: `src/gradient/angular.ts`, `src/gradient/diamond.ts`
- Test: `test/angular.test.ts`

**Interfaces:**
- Consumes: `GradientPaintLike`,`CssResult`; `invert`,`apply`; `colorToCss`; `n2`; `radialToCss`.
- Produces: `angularToCss(paint,w,h):CssResult`; `diamondToCss(paint,w,h):CssResult`.

**Замечание:** в эталонном наборе нет angular/diamond — реализация best-effort, покрыта синтетическими тестами; фидельность к рендеру уточняется, если появятся реальные образцы.

- [ ] **Step 1: Failing-тест**

`test/angular.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { angularToCss } from "../src/gradient/angular";
import { diamondToCss } from "../src/gradient/diamond";

const stops2 = [
  { color: { r: 1, g: 0, b: 0, a: 1 }, position: 0 },
  { color: { r: 0, g: 0, b: 1, a: 1 }, position: 1 },
];

describe("angularToCss", () => {
  it("даёт conic-gradient с from и at", () => {
    const paint = {
      type: "GRADIENT_ANGULAR" as const,
      gradientStops: stops2,
      gradientTransform: [[1, 0, 0], [0, 1, 0]] as any,
    };
    const r = angularToCss(paint, 100, 100);
    expect(r.css.startsWith("conic-gradient(from ")).toBe(true);
    expect(r.css).toContain(" at 50% 50%");
    expect(r.css).toContain("#FF0000 0%");
    expect(r.css).toContain("#0000FF 100%");
  });
});

describe("diamondToCss", () => {
  it("приближает radial и добавляет warning", () => {
    const paint = {
      type: "GRADIENT_DIAMOND" as const,
      gradientStops: stops2,
      gradientTransform: [[1, 0, 0], [0, 1, 0]] as any,
    };
    const r = diamondToCss(paint, 100, 100);
    expect(r.css.startsWith("radial-gradient(")).toBe(true);
    expect(r.warnings.some((w) => w.indexOf("diamond") >= 0)).toBe(true);
  });
});
```

- [ ] **Step 2: Запустить — падает**

Run: `npm test -- test/angular.test.ts`
Expected: FAIL.

- [ ] **Step 3: Реализовать angular.ts**

`src/gradient/angular.ts`:
```ts
import { GradientPaintLike, CssResult } from "./types";
import { invert, apply } from "./matrix";
import { colorToCss } from "./color";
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

  const posX = (c.x * 100);
  const posY = (c.y * 100);
  const stops = paint.gradientStops
    .map((st) => colorToCss(st.color, op) + " " + n2(st.position * 100) + "%")
    .join(", ");

  const css =
    "conic-gradient(from " + n2(from) + "deg at " + n2(posX) + "% " + n2(posY) + "%, " + stops + ")";
  return { css: css, warnings: warnings };
}
```

- [ ] **Step 4: Реализовать diamond.ts**

`src/gradient/diamond.ts`:
```ts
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
```

- [ ] **Step 5: Запустить — зелёный**

Run: `npm test -- test/angular.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: angularToCss (conic) + diamondToCss (radial + warning)"
```

---

## Task 6: paintToCss.ts + nodeToCss.ts

**Files:**
- Create: `src/gradient/paintToCss.ts`, `src/gradient/nodeToCss.ts`
- Modify: `src/gradient/types.ts` (добавить node-уровневые типы)
- Test: `test/nodeToCss.test.ts`

**Interfaces:**
- Consumes: все `*ToCss`; `solidToCss`; типы.
- Produces:
  - `types.ts` (добавить): `SolidPaintLike = {type:"SOLID";color:{r:number;g:number;b:number};opacity?:number;visible?:boolean}`; `PaintLike = GradientPaintLike | SolidPaintLike | {type:string;visible?:boolean}`; `NodeInput = {nodeType:string;width:number;height:number;fills:PaintLike[] | "MIXED";strokes:PaintLike[]}`; `BuildResult = {hasGradient:boolean;cssBlock:string;strokeBlock:string;warnings:string[]}`.
  - `paintToCss.ts`: `paintToCss(paint:GradientPaintLike, w:number, h:number):CssResult`.
  - `nodeToCss.ts`: `buildNodeCss(node:NodeInput):BuildResult`.

- [ ] **Step 1: Добавить типы в types.ts**

Добавить в конец `src/gradient/types.ts`:
```ts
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
}

export interface BuildResult {
  hasGradient: boolean;
  cssBlock: string;
  strokeBlock: string;
  warnings: string[];
}
```

- [ ] **Step 2: Failing-тест**

`test/nodeToCss.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { buildNodeCss } from "../src/gradient/nodeToCss";

const radialGlow = {
  type: "GRADIENT_RADIAL" as const,
  gradientStops: [
    { color: { r: 0.11764706, g: 0.85882354, b: 0.4509804, a: 1 }, position: 0 },
    { color: { r: 0.10196079, g: 0.11764706, b: 0.18431373, a: 0 }, position: 1 },
  ],
  gradientTransform: [[-0.804153, -0.148524, 1.451821], [0.44858, -0.332922, 0.38482]] as any,
};
const solidBase = {
  type: "SOLID" as const,
  color: { r: 0.10196079, g: 0.11764706, b: 0.18431373 },
};

describe("buildNodeCss", () => {
  it("стек [solid, radial] → background: radial, #1A1E2F (реверс + трейлинг цвет)", () => {
    const node = {
      nodeType: "FRAME",
      width: 296,
      height: 54,
      fills: [solidBase, radialGlow],
      strokes: [],
    };
    const r = buildNodeCss(node);
    expect(r.hasGradient).toBe(true);
    expect(r.cssBlock.startsWith("background: radial-gradient(")).toBe(true);
    expect(r.cssBlock.trimEnd().endsWith(", #1A1E2F;")).toBe(true);
    expect(r.warnings.length).toBeGreaterThan(0); // повёрнутый эллипс
  });

  it("TEXT-нода → добавляет background-clip:text", () => {
    const node = {
      nodeType: "TEXT",
      width: 75,
      height: 24,
      fills: [
        {
          type: "GRADIENT_LINEAR" as const,
          gradientStops: [
            { color: { r: 1, g: 1, b: 1, a: 1 }, position: 0 },
            { color: { r: 0, g: 0.357, b: 0.576, a: 1 }, position: 1 },
          ],
          gradientTransform: [[1, 0, 0], [0, 1, 0]] as any,
        },
      ],
      strokes: [],
    };
    const r = buildNodeCss(node);
    expect(r.cssBlock).toContain("background-clip: text;");
    expect(r.cssBlock).toContain("color: transparent;");
  });

  it("MIXED fills → warning, без CSS", () => {
    const node = { nodeType: "TEXT", width: 10, height: 10, fills: "MIXED" as const, strokes: [] };
    const r = buildNodeCss(node);
    expect(r.hasGradient).toBe(false);
    expect(r.cssBlock).toBe("");
    expect(r.warnings.some((w) => w.indexOf("разная") >= 0)).toBe(true);
  });

  it("вырожденный размер (w=0) → hasGradient true, CSS не считаем, warning", () => {
    const node = { nodeType: "FRAME", width: 0, height: 14.4, fills: [radialGlow], strokes: [] };
    const r = buildNodeCss(node);
    expect(r.hasGradient).toBe(true);
    expect(r.cssBlock).toBe("");
    expect(r.warnings.some((w) => w.indexOf("вырожденн") >= 0)).toBe(true);
  });

  it("градиент-обводка → strokeBlock, отдельно от fills", () => {
    const node = {
      nodeType: "COMPONENT",
      width: 61,
      height: 24,
      fills: [],
      strokes: [
        {
          type: "GRADIENT_LINEAR" as const,
          gradientStops: [
            { color: { r: 0, g: 0.357, b: 0.576, a: 1 }, position: 0 },
            { color: { r: 0, g: 0.604, b: 0.976, a: 1 }, position: 1 },
          ],
          gradientTransform: [[0, -1, 1], [13.270408, 0, -6.135204]] as any,
        },
      ],
    };
    const r = buildNodeCss(node);
    expect(r.hasGradient).toBe(true);
    expect(r.cssBlock).toBe("");
    expect(r.strokeBlock).toContain("linear-gradient(");
  });

  it("невидимые заливки пропускаются", () => {
    const node = {
      nodeType: "FRAME",
      width: 100,
      height: 100,
      fills: [{ type: "GRADIENT_LINEAR", visible: false } as any, solidBase],
      strokes: [],
    };
    const r = buildNodeCss(node);
    expect(r.hasGradient).toBe(false);
  });
});
```

- [ ] **Step 3: Запустить — падает**

Run: `npm test -- test/nodeToCss.test.ts`
Expected: FAIL.

- [ ] **Step 4: Реализовать paintToCss.ts**

`src/gradient/paintToCss.ts`:
```ts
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
```

- [ ] **Step 5: Реализовать nodeToCss.ts**

`src/gradient/nodeToCss.ts`:
```ts
import {
  NodeInput,
  BuildResult,
  PaintLike,
  GradientPaintLike,
  SolidPaintLike,
} from "./types";
import { paintToCss } from "./paintToCss";
import { solidToCss } from "./color";

function isGradient(p: PaintLike): boolean {
  return String(p.type).indexOf("GRADIENT") === 0;
}

export function buildNodeCss(node: NodeInput): BuildResult {
  const warnings: string[] = [];

  if (node.fills === "MIXED") {
    return {
      hasGradient: false,
      cssBlock: "",
      strokeBlock: "",
      warnings: ["заливка разная по символам (mixed) — выдели однородный фрагмент"],
    };
  }

  const degenerate = !(node.width > 0) || !(node.height > 0);

  const visFills = node.fills.filter((p) => p.visible !== false);
  const hasGradientFill = visFills.some(isGradient);

  let cssBlock = "";
  if (hasGradientFill) {
    if (degenerate) {
      warnings.push(
        "нода " + node.width + "×" + node.height + " — вырожденный размер, CSS не рассчитан, см. Figma raw"
      );
    } else {
      const layers: string[] = [];
      let bgColor: string | null = null;
      // CSS-порядок = реверс Figma-fills (верхний слой первым).
      const reversed = visFills.slice().reverse();
      for (let i = 0; i < reversed.length; i++) {
        const p = reversed[i];
        const isBottom = i === reversed.length - 1;
        if (isGradient(p)) {
          const r = paintToCss(p as GradientPaintLike, node.width, node.height);
          for (let k = 0; k < r.warnings.length; k++) {
            warnings.push(r.warnings[k]);
          }
          layers.push(r.css);
        } else if (p.type === "SOLID") {
          const sp = p as SolidPaintLike;
          const op = typeof sp.opacity === "number" ? sp.opacity : 1;
          const col = solidToCss(sp.color, op);
          if (isBottom) {
            bgColor = col;
          } else {
            layers.push("linear-gradient(" + col + ", " + col + ")");
          }
        } else if (p.type === "IMAGE") {
          warnings.push("image-заливка пропущена (не CSS-градиент)");
        } else {
          warnings.push("заливка типа " + p.type + " пропущена");
        }
      }
      const all = bgColor !== null ? layers.concat([bgColor]) : layers;
      let decl = "background: " + all.join(", ") + ";";
      if (node.nodeType === "TEXT") {
        decl += "\n-webkit-background-clip: text;\nbackground-clip: text;\ncolor: transparent;";
      }
      cssBlock = decl;
    }
  }

  // Обводки-градиенты — отдельным блоком.
  let strokeBlock = "";
  const gradStrokes = node.strokes.filter((p) => p.visible !== false && isGradient(p));
  if (gradStrokes.length > 0) {
    if (degenerate) {
      warnings.push("stroke: вырожденный размер ноды, см. Figma raw");
    } else {
      const parts: string[] = [];
      for (let i = 0; i < gradStrokes.length; i++) {
        const r = paintToCss(gradStrokes[i] as GradientPaintLike, node.width, node.height);
        for (let k = 0; k < r.warnings.length; k++) {
          warnings.push("stroke: " + r.warnings[k]);
        }
        parts.push(r.css);
      }
      strokeBlock = parts.join(",\n");
    }
  }

  const hasGradient = hasGradientFill || gradStrokes.length > 0;
  return { hasGradient: hasGradient, cssBlock: cssBlock, strokeBlock: strokeBlock, warnings: warnings };
}
```

- [ ] **Step 6: Запустить — зелёный**

Run: `npm test -- test/nodeToCss.test.ts`
Expected: PASS (6 тестов).

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: paintToCss (диспатч) + buildNodeCss (стек fills, text-clip, stroke)"
```

---

## Task 7: figma/readNode.ts + code.ts + manifest + сборка

**Files:**
- Create: `src/figma/readNode.ts`, `src/code.ts`, `manifest.json`
- Test: `test/nodeToCss.test.ts` (уже покрывает ядро; readNode/ code — ручная проверка в Task 9)

**Interfaces:**
- Consumes: `buildNodeCss`; типы; глобал `figma` (Dev Mode).
- Produces:
  - `readNode.ts`: `readNodeInput(node:SceneNode):NodeInput`; `RawGradient = {source:"fill"|"stroke";type:string;gradientStops:unknown;gradientTransform:unknown}`; `readRawGradients(node:SceneNode):RawGradient[]`.
  - `code.ts`: регистрация `figma.codegen.on("generate", …)`.

**Проверить при реализации по актуальной доке** (context7 → `resolve-library-id` «figma plugin api», затем `query-docs` про codegen manifest и `CodegenResult`): точные поля манифеста (`codegenLanguages`), значения enum `language` в `CodegenResult` (нужны `"CSS"`, `"JSON"`, `"PLAINTEXT"`).

- [ ] **Step 1: manifest.json**

`manifest.json`:
```json
{
  "name": "Gradient CSS",
  "id": "gradient-css-dev",
  "api": "1.0.0",
  "editorType": ["dev"],
  "capabilities": ["codegen"],
  "codegenLanguages": [{ "label": "Gradient CSS", "value": "gradient-css" }],
  "main": "code.js"
}
```

- [ ] **Step 2: readNode.ts**

`src/figma/readNode.ts`:
```ts
import { NodeInput, PaintLike } from "../gradient/types";

export interface RawGradient {
  source: "fill" | "stroke";
  type: string;
  gradientStops: unknown;
  gradientTransform: unknown;
}

function paintsOf(value: unknown): PaintLike[] | "MIXED" {
  if (value === figma.mixed) {
    return "MIXED";
  }
  if (!value) {
    return [];
  }
  // ReadonlyArray<Paint> структурно совместим с PaintLike[].
  return (value as unknown) as PaintLike[];
}

export function readNodeInput(node: SceneNode): NodeInput {
  const anyNode = node as unknown as {
    fills?: unknown;
    strokes?: unknown;
    width?: number;
    height?: number;
  };
  const strokesVal = "strokes" in anyNode ? anyNode.strokes : [];
  const strokes = strokesVal === figma.mixed || !strokesVal ? [] : ((strokesVal as unknown) as PaintLike[]);
  return {
    nodeType: node.type,
    width: typeof anyNode.width === "number" ? anyNode.width : 0,
    height: typeof anyNode.height === "number" ? anyNode.height : 0,
    fills: "fills" in anyNode ? paintsOf(anyNode.fills) : [],
    strokes: strokes,
  };
}

function collectRaw(paints: unknown, source: "fill" | "stroke"): RawGradient[] {
  const out: RawGradient[] = [];
  if (!paints || paints === figma.mixed) {
    return out;
  }
  const arr = (paints as unknown) as Array<{
    type: string;
    visible?: boolean;
    gradientStops?: unknown;
    gradientTransform?: unknown;
  }>;
  for (let i = 0; i < arr.length; i++) {
    const p = arr[i];
    if (p.visible === false) {
      continue;
    }
    if (String(p.type).indexOf("GRADIENT") === 0) {
      out.push({
        source: source,
        type: p.type,
        gradientStops: p.gradientStops,
        gradientTransform: p.gradientTransform,
      });
    }
  }
  return out;
}

export function readRawGradients(node: SceneNode): RawGradient[] {
  const anyNode = node as unknown as { fills?: unknown; strokes?: unknown };
  const fromFills = collectRaw("fills" in anyNode ? anyNode.fills : null, "fill");
  const fromStrokes = collectRaw("strokes" in anyNode ? anyNode.strokes : null, "stroke");
  return fromFills.concat(fromStrokes);
}
```

- [ ] **Step 3: code.ts**

`src/code.ts`:
```ts
import { readNodeInput, readRawGradients } from "./figma/readNode";
import { buildNodeCss } from "./gradient/nodeToCss";

figma.codegen.on("generate", (event) => {
  const node = event.node;
  const input = readNodeInput(node);
  const built = buildNodeCss(input);
  const blocks: CodegenResult[] = [];

  if (!built.hasGradient) {
    blocks.push({
      title: "Gradient CSS",
      language: "PLAINTEXT",
      code: "/* нет градиента на выбранной ноде */",
    });
    return blocks;
  }

  let cssCode = "";
  if (built.warnings.length > 0) {
    const seen: { [k: string]: boolean } = {};
    const uniq: string[] = [];
    for (let i = 0; i < built.warnings.length; i++) {
      const wtext = built.warnings[i];
      if (!seen[wtext]) {
        seen[wtext] = true;
        uniq.push(wtext);
      }
    }
    cssCode += uniq.map((wtext) => "/* ⚠ " + wtext + " */").join("\n") + "\n";
  }
  cssCode += built.cssBlock !== "" ? built.cssBlock : "/* CSS не рассчитан, см. Figma raw */";
  blocks.push({ title: "CSS", language: "CSS", code: cssCode });

  if (built.strokeBlock !== "") {
    blocks.push({
      title: "Stroke gradient",
      language: "CSS",
      code: "border-image-source:\n" + built.strokeBlock + ";",
    });
  }

  const raw = readRawGradients(node);
  blocks.push({ title: "Figma raw", language: "JSON", code: JSON.stringify(raw, null, 2) });

  return blocks;
});
```

- [ ] **Step 4: Typecheck**

Run: `npm run typecheck`
Expected: без ошибок (при ошибке типов у `CodegenResult.language` — сверить enum значения через context7 и поправить строковые литералы).

- [ ] **Step 5: Сборка**

Run: `npm run build`
Expected: создан `code.js`, лог esbuild без ошибок.

- [ ] **Step 6: Прогнать все юнит-тесты**

Run: `npm test`
Expected: PASS все файлы (matrix, color, linear, radial, angular, nodeToCss).

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: figma readNode + codegen entry + manifest + сборка esbuild"
```

---

## Task 8: golden.test.ts (регрессия на эталонах)

**Files:**
- Create: `test/golden.test.ts`
- Test: сам файл

**Interfaces:**
- Consumes: `linearToCss`, `radialToCss`, `buildNodeCss`.
- Produces: —

**Источник эталонов:** `scratchpad/golden-cases.md` (реальные транформы из Luck-Rewards). Ниже — подмножество с проверяемыми ожиданиями. Полный список раскрыть при желании; каждый кейс — либо точная строка, либо инвариант (наличие warning / `contains`).

- [ ] **Step 1: Тест**

`test/golden.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { linearToCss } from "../src/gradient/linear";
import { radialToCss } from "../src/gradient/radial";

function stops(pairs: Array<[string, number]>) {
  return pairs.map(([hex, p]) => {
    const n = parseInt(hex.slice(1), 16);
    return { color: { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: 1 }, position: p };
  });
}

describe("golden linear", () => {
  it("L1 vertical 90° → 180deg", () => {
    const r = linearToCss(
      { type: "GRADIENT_LINEAR", gradientStops: stops([["#1EDB73", 0], ["#D4FFE7", 1]]), gradientTransform: [[0, 1, 0], [-1, 0, 1]] as any },
      16, 16
    );
    expect(r.css).toBe("linear-gradient(180deg, #1EDB73 0%, #D4FFE7 100%)");
  });

  it("L10 stroke badge линейный → без падения, валидный угол", () => {
    const r = linearToCss(
      { type: "GRADIENT_LINEAR", gradientStops: stops([["#005B93", 0], ["#009AF9", 1]]), gradientTransform: [[0, -1, 1], [13.270408, 0, -6.135204]] as any },
      61, 24
    );
    expect(r.css.startsWith("linear-gradient(")).toBe(true);
    expect(r.warnings).toEqual([]);
  });
});

describe("golden radial", () => {
  it("R2 axis-aligned → точная строка, без warning", () => {
    const r = radialToCss(
      {
        type: "GRADIENT_RADIAL",
        opacity: 0.5,
        gradientStops: [
          { color: { r: 232 / 255, g: 223 / 255, b: 116 / 255, a: 1 }, position: 0 },
          { color: { r: 28 / 255, g: 33 / 255, b: 49 / 255, a: 0 }, position: 1 },
        ],
        gradientTransform: [[-0.734908, 0, 1.234908], [0, -0.5, 1]] as any,
      },
      570, 116
    );
    expect(r.warnings).toEqual([]);
    expect(r.css).toBe(
      "radial-gradient(68.04% 100% at 100% 100%, rgba(232, 223, 116, 0.5) 0%, rgba(28, 33, 49, 0) 100%)"
    );
  });

  it("R1 glow → warning на поворот, центр 99.89% 100%", () => {
    const r = radialToCss(
      {
        type: "GRADIENT_RADIAL",
        gradientStops: [
          { color: { r: 0.11764706, g: 0.85882354, b: 0.4509804, a: 1 }, position: 0 },
          { color: { r: 0.10196079, g: 0.11764706, b: 0.18431373, a: 0 }, position: 1 },
        ],
        gradientTransform: [[-0.804153, -0.148524, 1.451821], [0.44858, -0.332922, 0.38482]] as any,
      },
      296, 54
    );
    expect(r.warnings.length).toBeGreaterThan(0);
    expect(r.css).toContain("at 99.89% 100%");
  });
});
```

- [ ] **Step 2: Запустить**

Run: `npm test -- test/golden.test.ts`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "test: golden-регрессия на реальных эталонах Luck-Rewards"
```

---

## Task 9: Ручная проверка в Figma Dev Mode

**Files:** —

**Цель:** убедиться, что плагин грузится и рендерит блоки в панели Inspect на реальных нодах.

- [ ] **Step 1: Импорт плагина**

В Figma-десктопе: Plugins → Development → Import plugin from manifest → выбрать `figma-gradient-css/manifest.json`.

- [ ] **Step 2: Включить в Dev Mode**

Переключиться в Dev Mode, в панели Inspect выбрать плагин «Gradient CSS» как источник codegen.

- [ ] **Step 3: Проверить на эталонных нодах**

Выбрать поочерёдно (file Luck-Rewards `L90TOhRI3gPJis5oYhS9kN`):
- `1250:138889` (dashboard glow) — блок CSS: `background: radial-gradient(... at 99.89% 100% ...), #1A1E2F;` + warning про поворот; блок Stroke; блок Figma raw.
- `1250:32092` (Frame 1116606942) — radial без warning.
- `1250:64145` (My Stars, TEXT) — CSS с `background-clip: text`.
- `1250:67962` (badge soon) — блок Stroke gradient.

Сверить визуально: применить скопированный `background` к `<div>` нужного размера рядом со скриншотом ноды — совпадение для EXACT-кейсов; для WARN-кейсов близкое приближение.

- [ ] **Step 4: Зафиксировать результат**

Если расхождения на EXACT-кейсах — вернуться к соответствующему `*ToCss`, добавить провальный golden-тест, починить (TDD). WARN-кейсы фидельность не гарантируют — это ожидаемо.

- [ ] **Step 5: Commit (если были правки)**

```bash
git add -A
git commit -m "fix: правки по итогам ручной проверки в Figma"
```

---

## Self-Review (заполняется автором плана)

- Покрытие спеки: linear/radial/angular/diamond — Tasks 3-5; цвет+opacity — Task 2; стек fills/реверс/solid-трейлинг/text-clip/stroke/mixed/degenerate — Task 6; codegen-блоки (CSS/Stroke/Figma raw) + warnings-комменты — Task 7; сборка/manifest — Task 1/7; golden — Task 8; ручная проверка — Task 9. Guard w=0/h=0 — Task 6 + linear.
- Плейсхолдеров нет: весь код приведён целиком.
- Согласованность имён: `linearToCss/radialToCss/angularToCss/diamondToCss`, `paintToCss`, `buildNodeCss`, `colorToCss/solidToCss`, `n2`, `invert/apply`, `readNodeInput/readRawGradients`, `NodeInput/BuildResult/CssResult/GradientPaintLike/PaintLike/SolidPaintLike` — используются единообразно во всех задачах.
- Открытый риск (помечен в Task 7): точные значения `CodegenResult.language` и поля манифеста codegen — сверить через context7 перед сборкой.

---

## Реализовано с отклонениями от плана

По итогам ручного тестирования в Figma добавлено сверх плана (детали — в spec,
раздел «Финальные изменения»):

- radial: размеры через габариты эллипса по осям (экстенты), не длины векторов.
- Совмещённый блок fill+border (`padding-box`/`border-box`) — вместо border-image
  (тот игнорит border-radius). Чтение `strokeWeight`/`cornerRadius`/`strokeAlign`.
- Codegen-блоки: `CSS (fill + border)`, `CSS`/`CSS (fill)`, `Stroke (raw gradient)`, `Figma raw`.
- Пустые css-слои отсекаются; `manifest editorType: ["figma","dev"]`.
- Итог: 30/30 тестов, typecheck чисто, сборка ок, визуально подтверждено на карточке.
