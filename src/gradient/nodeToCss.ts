import {
  NodeInput,
  BuildResult,
  PaintLike,
  GradientPaintLike,
  SolidPaintLike,
} from "./types";
import { paintToCss } from "./paintToCss";
import { solidToCss } from "./color";
import { radiusValue } from "./format";

function isGradient(p: PaintLike): boolean {
  return String(p.type).indexOf("GRADIENT") === 0;
}

export function buildNodeCss(node: NodeInput): BuildResult {
  const warnings: string[] = [];

  if (node.fills === "MIXED") {
    return {
      hasGradient: false,
      cssBlock: "",
      strokeStandalone: "",
      combinedBlock: "",
      warnings: ["заливка разная по символам (mixed) — выдели однородный фрагмент"],
    };
  }

  const degenerate = !(node.width > 0) || !(node.height > 0);

  const visFills = node.fills.filter((p) => p.visible !== false);
  const hasGradientFill = visFills.some(isGradient);

  const gradStrokes = node.strokes.filter((p) => p.visible !== false && isGradient(p));
  const solidStroke = node.strokes.filter((p) => p.visible !== false && p.type === "SOLID")[0];

  // Слои заливки для combined-режима (каждый — image, пригодный под background-clip).
  // Солид становится linear-gradient(c,c), т.к. голый цвет нельзя клипнуть к padding-box.
  const padLayers: string[] = [];
  let cssBlock = "";
  if (visFills.length > 0 && !degenerate) {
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
        if (r.css !== "") {
          layers.push(r.css);
          padLayers.push(r.css);
        }
      } else if (p.type === "SOLID") {
        const sp = p as SolidPaintLike;
        const op = typeof sp.opacity === "number" ? sp.opacity : 1;
        const col = solidToCss(sp.color, op);
        if (isBottom) {
          bgColor = col;
        } else {
          layers.push("linear-gradient(" + col + ", " + col + ")");
        }
        padLayers.push("linear-gradient(" + col + ", " + col + ")");
      } else if (p.type === "IMAGE") {
        warnings.push("image-заливка пропущена (не CSS-градиент)");
      } else {
        warnings.push("заливка типа " + p.type + " пропущена");
      }
    }
    if (hasGradientFill) {
      const all = bgColor !== null ? layers.concat([bgColor]) : layers;
      let decl = "background: " + all.join(", ") + ";";
      // SVG-слои без явного размера тайлятся — фиксируем на весь элемент.
      decl += "\nbackground-repeat: no-repeat;\nbackground-size: 100% 100%;";
      if (node.nodeType === "TEXT") {
        decl += "\n-webkit-background-clip: text;\nbackground-clip: text;\ncolor: transparent;";
      } else if (solidStroke !== undefined && gradStrokes.length === 0) {
        // Солид-обводка → border + border-radius. Для чистого fill радиус НЕ навязываем:
        // border-radius на блоке задаёт потребитель, и он сам обрежет фон.
        const ssp = solidStroke as SolidPaintLike;
        const sop = typeof ssp.opacity === "number" ? ssp.opacity : 1;
        const sbw = typeof node.strokeWeight === "number" ? node.strokeWeight : 1;
        decl += "\nbox-sizing: border-box;\nborder: " + sbw + "px solid " + solidToCss(ssp.color, sop) + ";";
        if (typeof node.cornerRadius === "number" && node.cornerRadius > 0) {
          decl += "\nborder-radius: " + radiusValue(node.cornerRadius, node.width, node.height) + ";";
        }
      }
      cssBlock = decl;
    }
  } else if (hasGradientFill && degenerate) {
    warnings.push(
      "нода " + node.width + "×" + node.height + " — вырожденный размер, CSS не рассчитан, см. Figma raw"
    );
  }

  // Обводки-градиенты.
  const strokeCssList: string[] = [];
  if (gradStrokes.length > 0) {
    if (degenerate) {
      warnings.push("stroke: вырожденный размер ноды, см. Figma raw");
    } else {
      for (let i = 0; i < gradStrokes.length; i++) {
        const r = paintToCss(gradStrokes[i] as GradientPaintLike, node.width, node.height);
        for (let k = 0; k < r.warnings.length; k++) {
          warnings.push("stroke: " + r.warnings[k]);
        }
        if (r.css !== "") {
          strokeCssList.push(r.css);
        }
      }
    }
  }
  // Совмещённый блок (fill+border, один элемент) и самостоятельная градиентная
  // рамка (mask). Не для TEXT — граница на тексте бессмысленна.
  let combinedBlock = "";
  let strokeStandalone = "";
  if (strokeCssList.length > 0 && !degenerate && node.nodeType !== "TEXT") {
    const bw = typeof node.strokeWeight === "number" ? node.strokeWeight : 1;
    if (typeof node.strokeWeight !== "number") {
      warnings.push("толщина обводки не единая (mixed) — взял " + bw + "px");
    }
    if (typeof node.strokeAlign === "string" && node.strokeAlign !== "INSIDE") {
      warnings.push(
        "strokeAlign " + node.strokeAlign +
          ": CSS рисует границу внутрь (box-sizing: border-box), CENTER/OUTSIDE не переданы точно"
      );
    }

    // Общая рамочная часть для обоих блоков.
    const box: string[] = [];
    box.push("box-sizing: border-box;");
    box.push("border: " + bw + "px solid transparent;");
    if (typeof node.cornerRadius === "number" && node.cornerRadius > 0) {
      box.push("border-radius: " + radiusValue(node.cornerRadius, node.width, node.height) + ";");
    } else if (node.cornerRadius === "MIXED") {
      warnings.push("радиусы углов разные (mixed) — border-radius не выставлен");
    }

    const strokeParts: string[] = [];
    for (let i = 0; i < strokeCssList.length; i++) {
      strokeParts.push(strokeCssList[i] + " border-box");
    }

    // combined: fill в padding-box + обводка в border-box.
    const parts: string[] = [];
    for (let i = 0; i < padLayers.length; i++) {
      parts.push(padLayers[i] + " padding-box");
    }
    for (let i = 0; i < strokeParts.length; i++) {
      parts.push(strokeParts[i]);
    }
    combinedBlock = box
      .concat([
        "background:\n  " + parts.join(",\n  ") + ";",
        // SVG-слои без явного размера тайлятся — фиксируем на весь элемент.
        "background-repeat: no-repeat;",
        "background-size: 100% 100%;",
      ])
      .join("\n");

    // Самостоятельная рамка: обводка в border-box, центр вырезан mask'ом
    // (прозрачный внутри, скругление сохраняется). Safari требует -webkit-.
    strokeStandalone = box
      .concat([
        "background:\n  " + strokeParts.join(",\n  ") + ";",
        "background-repeat: no-repeat;",
        "background-size: 100% 100%;",
        "-webkit-mask:\n  linear-gradient(#000 0 0) padding-box,\n  linear-gradient(#000 0 0);",
        "-webkit-mask-composite: xor;",
        "mask-composite: exclude;",
      ])
      .join("\n");
  }

  const hasGradient = hasGradientFill || gradStrokes.length > 0;
  return {
    hasGradient: hasGradient,
    cssBlock: cssBlock,
    strokeStandalone: strokeStandalone,
    combinedBlock: combinedBlock,
    warnings: warnings,
  };
}
