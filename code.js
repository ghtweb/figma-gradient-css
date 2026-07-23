"use strict";
(() => {
  // src/figma/readNode.ts
  function paintsOf(value) {
    if (value === figma.mixed) {
      return "MIXED";
    }
    if (!value) {
      return [];
    }
    return value;
  }
  function numOrMixed(value) {
    if (typeof value === "number") {
      return value;
    }
    if (value === figma.mixed) {
      return "MIXED";
    }
    return void 0;
  }
  function readNodeInput(node) {
    const anyNode = node;
    const strokesVal = "strokes" in anyNode ? anyNode.strokes : [];
    const strokes = strokesVal === figma.mixed || !strokesVal ? [] : strokesVal;
    return {
      nodeType: node.type,
      width: typeof anyNode.width === "number" ? anyNode.width : 0,
      height: typeof anyNode.height === "number" ? anyNode.height : 0,
      fills: "fills" in anyNode ? paintsOf(anyNode.fills) : [],
      strokes,
      strokeWeight: "strokeWeight" in anyNode ? numOrMixed(anyNode.strokeWeight) : void 0,
      cornerRadius: "cornerRadius" in anyNode ? numOrMixed(anyNode.cornerRadius) : void 0,
      strokeAlign: typeof anyNode.strokeAlign === "string" ? anyNode.strokeAlign : void 0
    };
  }
  function readSubtree(node) {
    const out = [];
    function walk(n) {
      if (n.visible === false) {
        return;
      }
      if (n.type !== "TEXT") {
        const inp = readNodeInput(n);
        const hasFill = inp.fills !== "MIXED" && inp.fills.some((p) => p.visible !== false);
        const hasStroke = inp.strokes.some((p) => p.visible !== false);
        if (hasFill || hasStroke) {
          out.push(inp);
        }
      }
      const kids = n.children;
      if (kids !== void 0) {
        for (let i = 0; i < kids.length; i++) {
          walk(kids[i]);
        }
      }
    }
    walk(node);
    return out;
  }
  function collectRaw(paints, source) {
    const out = [];
    if (!paints || paints === figma.mixed) {
      return out;
    }
    const arr = paints;
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      if (p.visible === false) {
        continue;
      }
      if (String(p.type).indexOf("GRADIENT") === 0) {
        out.push({
          source,
          type: p.type,
          gradientStops: p.gradientStops,
          gradientTransform: p.gradientTransform
        });
      }
    }
    return out;
  }
  function readRawGradients(node) {
    const anyNode = node;
    const fromFills = collectRaw("fills" in anyNode ? anyNode.fills : null, "fill");
    const fromStrokes = collectRaw("strokes" in anyNode ? anyNode.strokes : null, "stroke");
    return fromFills.concat(fromStrokes);
  }

  // src/gradient/matrix.ts
  function invert(m) {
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
    const ic = -(ia * c + ib * f);
    const iff = -(id * c + ie * f);
    return [[ia, ib, ic], [id, ie, iff]];
  }
  function apply(m, x, y) {
    return {
      x: m[0][0] * x + m[0][1] * y + m[0][2],
      y: m[1][0] * x + m[1][1] * y + m[1][2]
    };
  }

  // src/gradient/stops.ts
  var SUBDIV = 6;
  function sameColor(a, b) {
    return a.r === b.r && a.g === b.g && a.b === b.b;
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function expandStops(stops) {
    if (stops.length < 2) {
      return stops.slice();
    }
    const out = [stops[0]];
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
              a: lerp(a.color.a, b.color.a, t)
            }
          });
        }
      }
      out.push(b);
    }
    return out;
  }

  // src/gradient/svg.ts
  function nf(x) {
    const r = Math.round(x * 1e5) / 1e5;
    return String(r === 0 ? 0 : r);
  }
  function ch(x) {
    const v = Math.round(x * 255);
    if (v < 0) {
      return 0;
    }
    if (v > 255) {
      return 255;
    }
    return v;
  }
  function stopEls(stops, op) {
    return expandStops(stops).map(function(s) {
      const alpha = (typeof s.color.a === "number" ? s.color.a : 1) * op;
      const off = Math.round(s.position * 1e4) / 1e4;
      let el = "<stop offset='" + off + "' stop-color='rgb(" + ch(s.color.r) + "," + ch(s.color.g) + "," + ch(s.color.b) + ")'";
      if (alpha < 0.999) {
        el += " stop-opacity='" + Math.round(alpha * 1e3) / 1e3 + "'";
      }
      return el + "/>";
    }).join("");
  }
  function enc(s) {
    return s.split("%").join("%25").split("<").join("%3C").split(">").join("%3E").split("#").join("%23").split('"').join("'").split(" ").join("%20");
  }
  function wrap(def) {
    const svg = "<svg xmlns='http://www.w3.org/2000/svg' preserveAspectRatio='none' viewBox='0 0 1 1'><defs>" + def + "</defs><rect width='1' height='1' fill='url(#g)'/></svg>";
    return 'url("data:image/svg+xml,' + enc(svg) + '")';
  }
  function linearSvgUrl(paint, op) {
    const inv = invert(paint.gradientTransform);
    const s = apply(inv, 0, 0.5);
    const e = apply(inv, 1, 0.5);
    const def = "<linearGradient id='g' gradientUnits='objectBoundingBox' x1='" + nf(s.x) + "' y1='" + nf(s.y) + "' x2='" + nf(e.x) + "' y2='" + nf(e.y) + "'>" + stopEls(paint.gradientStops, op) + "</linearGradient>";
    return wrap(def);
  }
  function radialSvgUrl(paint, op) {
    const inv = invert(paint.gradientTransform);
    const c = apply(inv, 0.5, 0.5);
    const rx = apply(inv, 1, 0.5);
    const ry = apply(inv, 0.5, 1);
    const m = "matrix(" + nf(rx.x - c.x) + "," + nf(rx.y - c.y) + "," + nf(ry.x - c.x) + "," + nf(ry.y - c.y) + "," + nf(c.x) + "," + nf(c.y) + ")";
    const def = "<radialGradient id='g' gradientUnits='objectBoundingBox' cx='0' cy='0' r='1' gradientTransform='" + m + "'>" + stopEls(paint.gradientStops, op) + "</radialGradient>";
    return wrap(def);
  }

  // src/gradient/linear.ts
  function linearToCss(paint, _w, _h) {
    const op = typeof paint.opacity === "number" ? paint.opacity : 1;
    try {
      return { css: linearSvgUrl(paint, op), warnings: [] };
    } catch (e) {
      return { css: "", warnings: ["\u0432\u044B\u0440\u043E\u0436\u0434\u0435\u043D\u043D\u0430\u044F \u0442\u0440\u0430\u043D\u0441\u0444\u043E\u0440\u043C\u0430 \u0433\u0440\u0430\u0434\u0438\u0435\u043D\u0442\u0430 \u2014 \u0441\u043C. Figma raw"] };
    }
  }

  // src/gradient/radial.ts
  function radialToCss(paint, _w, _h) {
    const op = typeof paint.opacity === "number" ? paint.opacity : 1;
    try {
      return { css: radialSvgUrl(paint, op), warnings: [] };
    } catch (e) {
      return { css: "", warnings: ["\u0432\u044B\u0440\u043E\u0436\u0434\u0435\u043D\u043D\u0430\u044F \u0442\u0440\u0430\u043D\u0441\u0444\u043E\u0440\u043C\u0430 \u0433\u0440\u0430\u0434\u0438\u0435\u043D\u0442\u0430 \u2014 \u0441\u043C. Figma raw"] };
    }
  }

  // src/gradient/color.ts
  function chan(x) {
    const v = Math.round(x * 255);
    if (v < 0) {
      return 0;
    }
    if (v > 255) {
      return 255;
    }
    return v;
  }
  function hex2(v) {
    const s = v.toString(16).toUpperCase();
    return s.length < 2 ? "0" + s : s;
  }
  function round2(x) {
    return Math.round(x * 100) / 100;
  }
  function colorToCss(color, paintOpacity) {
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
  function solidToCss(color, opacity) {
    return colorToCss({ r: color.r, g: color.g, b: color.b, a: 1 }, opacity);
  }

  // src/gradient/format.ts
  function n2(x) {
    const r = Math.round(x * 100) / 100;
    return String(r === 0 ? 0 : r);
  }
  function radiusValue(radius, w, h) {
    const minSide = Math.min(w, h);
    if (w > 0 && h > 0 && radius >= minSide / 2 - 0.01) {
      return "999px";
    }
    return radius + "px";
  }

  // src/gradient/angular.ts
  function angularToCss(paint, w, h) {
    const warnings = [];
    const op = typeof paint.opacity === "number" ? paint.opacity : 1;
    let inv;
    try {
      inv = invert(paint.gradientTransform);
    } catch (e) {
      warnings.push("\u0432\u044B\u0440\u043E\u0436\u0434\u0435\u043D\u043D\u0430\u044F \u0442\u0440\u0430\u043D\u0441\u0444\u043E\u0440\u043C\u0430 \u0433\u0440\u0430\u0434\u0438\u0435\u043D\u0442\u0430 \u2014 \u0441\u043C. Figma raw");
      return { css: "", warnings };
    }
    const c = apply(inv, 0.5, 0.5);
    const ref = apply(inv, 1, 0.5);
    const axC = apply(inv, 0.5, 1);
    const vx = (ref.x - c.x) * w;
    const vy = (ref.y - c.y) * h;
    let from = Math.atan2(vx, -vy) * 180 / Math.PI;
    from = (from % 360 + 360) % 360;
    const lenX = Math.sqrt(vx * vx + vy * vy);
    const ax = (axC.x - c.x) * w;
    const ay = (axC.y - c.y) * h;
    const lenY = Math.sqrt(ax * ax + ay * ay);
    if (lenX > 0 && lenY > 0 && Math.abs(lenX - lenY) / Math.max(lenX, lenY) > 0.05) {
      warnings.push("conic-gradient \u043D\u0435 \u043F\u0435\u0440\u0435\u0434\u0430\u0451\u0442 \u044D\u043B\u043B\u0438\u043F\u0442\u0438\u0447\u043D\u043E\u0441\u0442\u044C/\u043C\u0430\u0441\u0448\u0442\u0430\u0431 \u0440\u0430\u0437\u0432\u0451\u0440\u0442\u043A\u0438: \u043F\u0440\u0438\u0431\u043B\u0438\u0436\u0435\u043D\u043E");
    }
    warnings.push("angular: SVG \u043D\u0435 \u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u0442 conic \u2014 CSS conic-\u043F\u0440\u0438\u0431\u043B\u0438\u0436\u0435\u043D\u0438\u0435");
    const posX = c.x * 100;
    const posY = c.y * 100;
    const stops = expandStops(paint.gradientStops).map((st) => colorToCss(st.color, op) + " " + n2(st.position * 100) + "%").join(", ");
    const css = "conic-gradient(from " + n2(from) + "deg at " + n2(posX) + "% " + n2(posY) + "%, " + stops + ")";
    return { css, warnings };
  }

  // src/gradient/diamond.ts
  function diamondToCss(paint, w, h) {
    const r = radialToCss(paint, w, h);
    return {
      css: r.css,
      warnings: r.warnings.concat(["diamond-\u0433\u0440\u0430\u0434\u0438\u0435\u043D\u0442 \u043F\u0440\u0438\u0431\u043B\u0438\u0436\u0451\u043D radial-gradient (\u043D\u0435\u0442 CSS-\u0430\u043D\u0430\u043B\u043E\u0433\u0430)"])
    };
  }

  // src/gradient/paintToCss.ts
  function paintToCss(paint, w, h) {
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
    return { css: "", warnings: ["\u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B\u0439 \u0442\u0438\u043F \u0433\u0440\u0430\u0434\u0438\u0435\u043D\u0442\u0430: " + paint.type] };
  }

  // src/gradient/nodeToCss.ts
  function isGradient(p) {
    return String(p.type).indexOf("GRADIENT") === 0;
  }
  function buildNodeCss(node) {
    const warnings = [];
    if (node.fills === "MIXED") {
      return {
        hasGradient: false,
        cssBlock: "",
        strokeStandalone: "",
        combinedBlock: "",
        warnings: ["\u0437\u0430\u043B\u0438\u0432\u043A\u0430 \u0440\u0430\u0437\u043D\u0430\u044F \u043F\u043E \u0441\u0438\u043C\u0432\u043E\u043B\u0430\u043C (mixed) \u2014 \u0432\u044B\u0434\u0435\u043B\u0438 \u043E\u0434\u043D\u043E\u0440\u043E\u0434\u043D\u044B\u0439 \u0444\u0440\u0430\u0433\u043C\u0435\u043D\u0442"]
      };
    }
    const degenerate = !(node.width > 0) || !(node.height > 0);
    const visFills = node.fills.filter((p) => p.visible !== false);
    const hasGradientFill = visFills.some(isGradient);
    const gradStrokes = node.strokes.filter((p) => p.visible !== false && isGradient(p));
    const solidStroke = node.strokes.filter((p) => p.visible !== false && p.type === "SOLID")[0];
    const padLayers = [];
    let cssBlock = "";
    if (visFills.length > 0 && !degenerate) {
      const layers = [];
      let bgColor = null;
      const reversed = visFills.slice().reverse();
      for (let i = 0; i < reversed.length; i++) {
        const p = reversed[i];
        const isBottom = i === reversed.length - 1;
        if (isGradient(p)) {
          const r = paintToCss(p, node.width, node.height);
          for (let k = 0; k < r.warnings.length; k++) {
            warnings.push(r.warnings[k]);
          }
          if (r.css !== "") {
            layers.push(r.css);
            padLayers.push(r.css);
          }
        } else if (p.type === "SOLID") {
          const sp = p;
          const op = typeof sp.opacity === "number" ? sp.opacity : 1;
          const col = solidToCss(sp.color, op);
          if (isBottom) {
            bgColor = col;
          } else {
            layers.push("linear-gradient(" + col + ", " + col + ")");
          }
          padLayers.push("linear-gradient(" + col + ", " + col + ")");
        } else if (p.type === "IMAGE") {
          warnings.push("image-\u0437\u0430\u043B\u0438\u0432\u043A\u0430 \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u0430 (\u043D\u0435 CSS-\u0433\u0440\u0430\u0434\u0438\u0435\u043D\u0442)");
        } else {
          warnings.push("\u0437\u0430\u043B\u0438\u0432\u043A\u0430 \u0442\u0438\u043F\u0430 " + p.type + " \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u0430");
        }
      }
      if (hasGradientFill) {
        const all = bgColor !== null ? layers.concat([bgColor]) : layers;
        let decl = "background: " + all.join(", ") + ";";
        decl += "\nbackground-repeat: no-repeat;\nbackground-size: 100% 100%;";
        if (node.nodeType === "TEXT") {
          decl += "\n-webkit-background-clip: text;\nbackground-clip: text;\ncolor: transparent;";
        } else {
          if (typeof node.cornerRadius === "number" && node.cornerRadius > 0) {
            decl += "\nborder-radius: " + radiusValue(node.cornerRadius, node.width, node.height) + ";";
          }
          if (solidStroke !== void 0 && gradStrokes.length === 0) {
            const ssp = solidStroke;
            const sop = typeof ssp.opacity === "number" ? ssp.opacity : 1;
            const sbw = typeof node.strokeWeight === "number" ? node.strokeWeight : 1;
            decl += "\nbox-sizing: border-box;\nborder: " + sbw + "px solid " + solidToCss(ssp.color, sop) + ";";
          }
        }
        cssBlock = decl;
      }
    } else if (hasGradientFill && degenerate) {
      warnings.push(
        "\u043D\u043E\u0434\u0430 " + node.width + "\xD7" + node.height + " \u2014 \u0432\u044B\u0440\u043E\u0436\u0434\u0435\u043D\u043D\u044B\u0439 \u0440\u0430\u0437\u043C\u0435\u0440, CSS \u043D\u0435 \u0440\u0430\u0441\u0441\u0447\u0438\u0442\u0430\u043D, \u0441\u043C. Figma raw"
      );
    }
    const strokeCssList = [];
    if (gradStrokes.length > 0) {
      if (degenerate) {
        warnings.push("stroke: \u0432\u044B\u0440\u043E\u0436\u0434\u0435\u043D\u043D\u044B\u0439 \u0440\u0430\u0437\u043C\u0435\u0440 \u043D\u043E\u0434\u044B, \u0441\u043C. Figma raw");
      } else {
        for (let i = 0; i < gradStrokes.length; i++) {
          const r = paintToCss(gradStrokes[i], node.width, node.height);
          for (let k = 0; k < r.warnings.length; k++) {
            warnings.push("stroke: " + r.warnings[k]);
          }
          if (r.css !== "") {
            strokeCssList.push(r.css);
          }
        }
      }
    }
    let combinedBlock = "";
    let strokeStandalone = "";
    if (strokeCssList.length > 0 && !degenerate && node.nodeType !== "TEXT") {
      const bw = typeof node.strokeWeight === "number" ? node.strokeWeight : 1;
      if (typeof node.strokeWeight !== "number") {
        warnings.push("\u0442\u043E\u043B\u0449\u0438\u043D\u0430 \u043E\u0431\u0432\u043E\u0434\u043A\u0438 \u043D\u0435 \u0435\u0434\u0438\u043D\u0430\u044F (mixed) \u2014 \u0432\u0437\u044F\u043B " + bw + "px");
      }
      if (typeof node.strokeAlign === "string" && node.strokeAlign !== "INSIDE") {
        warnings.push(
          "strokeAlign " + node.strokeAlign + ": CSS \u0440\u0438\u0441\u0443\u0435\u0442 \u0433\u0440\u0430\u043D\u0438\u0446\u0443 \u0432\u043D\u0443\u0442\u0440\u044C (box-sizing: border-box), CENTER/OUTSIDE \u043D\u0435 \u043F\u0435\u0440\u0435\u0434\u0430\u043D\u044B \u0442\u043E\u0447\u043D\u043E"
        );
      }
      const box = [];
      box.push("box-sizing: border-box;");
      box.push("border: " + bw + "px solid transparent;");
      if (typeof node.cornerRadius === "number" && node.cornerRadius > 0) {
        box.push("border-radius: " + radiusValue(node.cornerRadius, node.width, node.height) + ";");
      } else if (node.cornerRadius === "MIXED") {
        warnings.push("\u0440\u0430\u0434\u0438\u0443\u0441\u044B \u0443\u0433\u043B\u043E\u0432 \u0440\u0430\u0437\u043D\u044B\u0435 (mixed) \u2014 border-radius \u043D\u0435 \u0432\u044B\u0441\u0442\u0430\u0432\u043B\u0435\u043D");
      }
      const strokeParts = [];
      for (let i = 0; i < strokeCssList.length; i++) {
        strokeParts.push(strokeCssList[i] + " border-box");
      }
      const parts = [];
      for (let i = 0; i < padLayers.length; i++) {
        parts.push(padLayers[i] + " padding-box");
      }
      for (let i = 0; i < strokeParts.length; i++) {
        parts.push(strokeParts[i]);
      }
      combinedBlock = box.concat([
        "background:\n  " + parts.join(",\n  ") + ";",
        // SVG-слои без явного размера тайлятся — фиксируем на весь элемент.
        "background-repeat: no-repeat;",
        "background-size: 100% 100%;"
      ]).join("\n");
      strokeStandalone = box.concat([
        "background:\n  " + strokeParts.join(",\n  ") + ";",
        "background-repeat: no-repeat;",
        "background-size: 100% 100%;",
        "-webkit-mask:\n  linear-gradient(#000 0 0) padding-box,\n  linear-gradient(#000 0 0);",
        "-webkit-mask-composite: xor;",
        "mask-composite: exclude;"
      ]).join("\n");
    }
    const hasGradient = hasGradientFill || gradStrokes.length > 0;
    return {
      hasGradient,
      cssBlock,
      strokeStandalone,
      combinedBlock,
      warnings
    };
  }

  // src/gradient/composeCss.ts
  function isGradient2(p) {
    return String(p.type).indexOf("GRADIENT") === 0;
  }
  function buildComposedCss(layers) {
    const warnings = [];
    const fillEntries = [];
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      if (layer.fills === "MIXED") {
        warnings.push("\u0441\u043B\u043E\u0439 " + layer.nodeType + ": mixed fills \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u044B");
        continue;
      }
      const vis = layer.fills.filter((p) => p.visible !== false);
      for (let j = 0; j < vis.length; j++) {
        const p = vis[j];
        if (isGradient2(p)) {
          const r = paintToCss(p, layer.width, layer.height);
          for (let k = 0; k < r.warnings.length; k++) {
            warnings.push(r.warnings[k]);
          }
          if (r.css !== "") {
            fillEntries.push({ img: r.css, color: null });
          }
        } else if (p.type === "SOLID") {
          const sp = p;
          const op = typeof sp.opacity === "number" ? sp.opacity : 1;
          fillEntries.push({ img: null, color: solidToCss(sp.color, op) });
        } else if (p.type === "IMAGE") {
          warnings.push("image-\u0437\u0430\u043B\u0438\u0432\u043A\u0430 \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u0430");
        }
      }
    }
    fillEntries.reverse();
    let borderGradient = null;
    let borderColor = null;
    let borderWidth = 1;
    let bestArea = -1;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      const vis = layer.strokes.filter((p) => p.visible !== false && (isGradient2(p) || p.type === "SOLID"));
      if (vis.length === 0) {
        continue;
      }
      const area = layer.width * layer.height;
      if (area <= bestArea) {
        continue;
      }
      const s = vis[0];
      const bw = typeof layer.strokeWeight === "number" ? layer.strokeWeight : 1;
      if (isGradient2(s)) {
        const r = paintToCss(s, layer.width, layer.height);
        if (r.css !== "") {
          for (let k = 0; k < r.warnings.length; k++) {
            warnings.push("stroke: " + r.warnings[k]);
          }
          bestArea = area;
          borderWidth = bw;
          borderGradient = r.css;
          borderColor = null;
        }
      } else {
        const sp = s;
        const op = typeof sp.opacity === "number" ? sp.opacity : 1;
        bestArea = area;
        borderWidth = bw;
        borderColor = solidToCss(sp.color, op);
        borderGradient = null;
      }
    }
    const hasGradientBorder = borderGradient !== null;
    const hasBorder = hasGradientBorder || borderColor !== null;
    let maxR = 0;
    let maxRW = 0;
    let maxRH = 0;
    for (let i = 0; i < layers.length; i++) {
      const cr = layers[i].cornerRadius;
      if (typeof cr === "number" && cr > maxR) {
        maxR = cr;
        maxRW = layers[i].width;
        maxRH = layers[i].height;
      }
    }
    const clip = hasGradientBorder ? " padding-box" : "";
    const bgLayers = [];
    let bgColor = null;
    for (let i = 0; i < fillEntries.length; i++) {
      const e = fillEntries[i];
      const isBottom = i === fillEntries.length - 1;
      if (e.img !== null) {
        bgLayers.push(e.img + clip);
      } else if (e.color !== null) {
        if (isBottom && !hasGradientBorder) {
          bgColor = e.color;
        } else {
          bgLayers.push("linear-gradient(" + e.color + ", " + e.color + ")" + clip);
        }
      }
    }
    const lines = [];
    if (hasBorder) {
      lines.push("box-sizing: border-box;");
      if (hasGradientBorder) {
        lines.push("border: " + borderWidth + "px solid transparent;");
      } else {
        lines.push("border: " + borderWidth + "px solid " + borderColor + ";");
      }
    }
    if (maxR > 0) {
      lines.push("border-radius: " + radiusValue(maxR, maxRW, maxRH) + ";");
    }
    const allBg = bgLayers.slice();
    if (hasGradientBorder) {
      allBg.push(borderGradient + " border-box");
    }
    if (bgColor !== null) {
      allBg.push(bgColor);
    }
    if (allBg.length > 0) {
      lines.push("background:\n  " + allBg.join(",\n  ") + ";");
      lines.push("background-repeat: no-repeat;");
      lines.push("background-size: 100% 100%;");
    }
    return { block: lines.join("\n"), warnings };
  }

  // src/code.ts
  function warningComments(warnings) {
    if (warnings.length === 0) {
      return "";
    }
    const seen = {};
    const uniq = [];
    for (let i = 0; i < warnings.length; i++) {
      const w = warnings[i];
      if (!seen[w]) {
        seen[w] = true;
        uniq.push(w);
      }
    }
    return uniq.map((w) => "/* \u26A0 " + w + " */").join("\n") + "\n";
  }
  function figmaCssToString(css) {
    const keys = Object.keys(css);
    const lines = [];
    for (let i = 0; i < keys.length; i++) {
      lines.push(keys[i] + ": " + css[keys[i]] + ";");
    }
    return lines.join("\n");
  }
  function subtreeRaw(node) {
    let raw = readRawGradients(node);
    const withFindAll = node;
    if (typeof withFindAll.findAll === "function") {
      const kids = withFindAll.findAll(() => true);
      for (let i = 0; i < kids.length; i++) {
        raw = raw.concat(readRawGradients(kids[i]));
      }
    }
    return raw;
  }
  function singleNodeBlocks(node) {
    const built = buildNodeCss(readNodeInput(node));
    const blocks = [];
    if (!built.hasGradient) {
      blocks.push({ title: "Gradient CSS", language: "PLAINTEXT", code: "/* \u043D\u0435\u0442 \u0433\u0440\u0430\u0434\u0438\u0435\u043D\u0442\u0430 \u043D\u0430 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0439 \u043D\u043E\u0434\u0435 */" });
      return blocks;
    }
    const warns = warningComments(built.warnings);
    if (built.combinedBlock !== "") {
      blocks.push({ title: "CSS (fill + border)", language: "CSS", code: warns + built.combinedBlock });
    }
    if (built.cssBlock !== "") {
      const title = built.combinedBlock !== "" ? "CSS (fill)" : "CSS";
      blocks.push({ title, language: "CSS", code: warns + built.cssBlock });
    } else if (built.combinedBlock === "" && built.warnings.length > 0) {
      blocks.push({ title: "CSS", language: "CSS", code: warns + "/* CSS \u043D\u0435 \u0440\u0430\u0441\u0441\u0447\u0438\u0442\u0430\u043D, \u0441\u043C. Figma raw */" });
    }
    if (built.strokeStandalone !== "") {
      blocks.push({ title: "Gradient border", language: "CSS", code: warns + built.strokeStandalone });
    }
    blocks.push({ title: "Figma raw", language: "JSON", code: JSON.stringify(readRawGradients(node), null, 2) });
    return blocks;
  }
  function composeBlocks(node) {
    const composed = buildComposedCss(readSubtree(node));
    const warns = warningComments(composed.warnings);
    const blocks = [];
    if (composed.block !== "") {
      blocks.push({ title: "CSS (composed)", language: "CSS", code: warns + composed.block });
    } else {
      blocks.push({
        title: "Gradient CSS",
        language: "PLAINTEXT",
        code: warns + "/* \u0432 \u043F\u043E\u0434\u0434\u0435\u0440\u0435\u0432\u0435 \u043D\u0435\u0442 \u0437\u0430\u043B\u0438\u0432\u043E\u043A/\u043E\u0431\u0432\u043E\u0434\u043E\u043A */"
      });
    }
    const raw = subtreeRaw(node);
    if (raw.length > 0) {
      blocks.push({ title: "Figma raw", language: "JSON", code: JSON.stringify(raw, null, 2) });
    }
    return blocks;
  }
  figma.codegen.on("generate", async (event) => {
    const node = event.node;
    const mode = figma.codegen.preferences.customSettings["mode"];
    const blocks = mode === "compose" ? composeBlocks(node) : singleNodeBlocks(node);
    const nativeCss = await node.getCSSAsync();
    const nativeStr = figmaCssToString(nativeCss);
    if (nativeStr !== "") {
      blocks.push({ title: "Figma CSS", language: "CSS", code: nativeStr });
    }
    return blocks;
  });
})();
