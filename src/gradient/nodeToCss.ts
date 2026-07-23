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
      combinedBlock: "",
      warnings: ["заливка разная по символам (mixed) — выдели однородный фрагмент"],
    };
  }

  const degenerate = !(node.width > 0) || !(node.height > 0);

  const visFills = node.fills.filter((p) => p.visible !== false);
  const hasGradientFill = visFills.some(isGradient);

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
      if (node.nodeType === "TEXT") {
        decl += "\n-webkit-background-clip: text;\nbackground-clip: text;\ncolor: transparent;";
      }
      cssBlock = decl;
    }
  } else if (hasGradientFill && degenerate) {
    warnings.push(
      "нода " + node.width + "×" + node.height + " — вырожденный размер, CSS не рассчитан, см. Figma raw"
    );
  }

  // Обводки-градиенты — отдельным блоком (голые функции).
  const strokeCssList: string[] = [];
  const gradStrokes = node.strokes.filter((p) => p.visible !== false && isGradient(p));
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
  const strokeBlock = strokeCssList.join(",\n");

  // Совмещённый блок: fill в padding-box + обводка в border-box. Даёт градиентную
  // границу со скруглением одним элементом. Не для TEXT (граница на тексте бессмысленна).
  let combinedBlock = "";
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

    const parts: string[] = [];
    for (let i = 0; i < padLayers.length; i++) {
      parts.push(padLayers[i] + " padding-box");
    }
    for (let i = 0; i < strokeCssList.length; i++) {
      parts.push(strokeCssList[i] + " border-box");
    }

    const lines: string[] = [];
    lines.push("box-sizing: border-box;");
    lines.push("border: " + bw + "px solid transparent;");
    if (typeof node.cornerRadius === "number" && node.cornerRadius > 0) {
      lines.push("border-radius: " + node.cornerRadius + "px;");
    } else if (node.cornerRadius === "MIXED") {
      warnings.push("радиусы углов разные (mixed) — border-radius не выставлен");
    }
    lines.push("background:\n  " + parts.join(",\n  ") + ";");
    combinedBlock = lines.join("\n");
  }

  const hasGradient = hasGradientFill || gradStrokes.length > 0;
  return {
    hasGradient: hasGradient,
    cssBlock: cssBlock,
    strokeBlock: strokeBlock,
    combinedBlock: combinedBlock,
    warnings: warnings,
  };
}
