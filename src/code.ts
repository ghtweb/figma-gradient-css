import { readNodeInput, readRawGradients, readSubtree, RawGradient } from "./figma/readNode";
import { buildNodeCss } from "./gradient/nodeToCss";
import { buildComposedCss } from "./gradient/composeCss";

function warningComments(warnings: string[]): string {
  if (warnings.length === 0) {
    return "";
  }
  const seen: { [k: string]: boolean } = {};
  const uniq: string[] = [];
  for (let i = 0; i < warnings.length; i++) {
    const w = warnings[i];
    if (!seen[w]) {
      seen[w] = true;
      uniq.push(w);
    }
  }
  return uniq.map((w) => "/* ⚠ " + w + " */").join("\n") + "\n";
}

function figmaCssToString(css: { [k: string]: string }): string {
  const keys = Object.keys(css);
  const lines: string[] = [];
  for (let i = 0; i < keys.length; i++) {
    lines.push(keys[i] + ": " + css[keys[i]] + ";");
  }
  return lines.join("\n");
}

// Сырьё градиентов со всего поддерева (для режима compose).
function subtreeRaw(node: SceneNode): RawGradient[] {
  let raw = readRawGradients(node);
  const withFindAll = node as unknown as { findAll?: (cb: (n: SceneNode) => boolean) => SceneNode[] };
  if (typeof withFindAll.findAll === "function") {
    const kids = withFindAll.findAll(() => true);
    for (let i = 0; i < kids.length; i++) {
      raw = raw.concat(readRawGradients(kids[i]));
    }
  }
  return raw;
}

function singleNodeBlocks(node: SceneNode): CodegenResult[] {
  const built = buildNodeCss(readNodeInput(node));
  const blocks: CodegenResult[] = [];

  if (!built.hasGradient) {
    blocks.push({ title: "Gradient CSS", language: "PLAINTEXT", code: "/* нет градиента на выбранной ноде */" });
    return blocks;
  }

  const warns = warningComments(built.warnings);

  if (built.combinedBlock !== "") {
    blocks.push({ title: "CSS (fill + border)", language: "CSS", code: warns + built.combinedBlock });
  }

  if (built.cssBlock !== "") {
    const title = built.combinedBlock !== "" ? "CSS (fill)" : "CSS";
    blocks.push({ title: title, language: "CSS", code: warns + built.cssBlock });
  } else if (built.combinedBlock === "" && built.warnings.length > 0) {
    blocks.push({ title: "CSS", language: "CSS", code: warns + "/* CSS не рассчитан, см. Figma raw */" });
  }

  if (built.strokeStandalone !== "") {
    blocks.push({ title: "Gradient border", language: "CSS", code: warns + built.strokeStandalone });
  }

  blocks.push({ title: "Figma raw", language: "JSON", code: JSON.stringify(readRawGradients(node), null, 2) });
  return blocks;
}

function composeBlocks(node: SceneNode): CodegenResult[] {
  const composed = buildComposedCss(readSubtree(node));
  const warns = warningComments(composed.warnings);
  const blocks: CodegenResult[] = [];

  if (composed.block !== "") {
    blocks.push({ title: "CSS (composed)", language: "CSS", code: warns + composed.block });
  } else {
    blocks.push({
      title: "Gradient CSS",
      language: "PLAINTEXT",
      code: warns + "/* в поддереве нет заливок/обводок */",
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

  // Последний блок — нативный CSS Figma (плагин перекрывает нативную секцию).
  const nativeCss = await node.getCSSAsync();
  const nativeStr = figmaCssToString(nativeCss);
  if (nativeStr !== "") {
    blocks.push({ title: "Figma CSS", language: "CSS", code: nativeStr });
  }

  return blocks;
});
