import { readNodeInput, readRawGradients } from "./figma/readNode";
import { buildNodeCss } from "./gradient/nodeToCss";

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

figma.codegen.on("generate", (event) => {
  const node = event.node;
  const built = buildNodeCss(readNodeInput(node));
  const blocks: CodegenResult[] = [];

  if (!built.hasGradient) {
    blocks.push({
      title: "Gradient CSS",
      language: "PLAINTEXT",
      code: "/* нет градиента на выбранной ноде */",
    });
    return blocks;
  }

  const warns = warningComments(built.warnings);

  // Основной результат при наличии градиент-обводки: fill+border одним элементом.
  if (built.combinedBlock !== "") {
    blocks.push({ title: "CSS (fill + border)", language: "CSS", code: warns + built.combinedBlock });
  }

  // Заливка отдельно.
  if (built.cssBlock !== "") {
    const title = built.combinedBlock !== "" ? "CSS (fill)" : "CSS";
    blocks.push({ title: title, language: "CSS", code: warns + built.cssBlock });
  } else if (built.combinedBlock === "" && built.warnings.length > 0) {
    blocks.push({ title: "CSS", language: "CSS", code: warns + "/* CSS не рассчитан, см. Figma raw */" });
  }

  // Самостоятельная градиентная рамка (готовый сниппет, mask).
  if (built.strokeStandalone !== "") {
    blocks.push({ title: "Gradient border", language: "CSS", code: warns + built.strokeStandalone });
  }

  blocks.push({ title: "Figma raw", language: "JSON", code: JSON.stringify(readRawGradients(node), null, 2) });

  return blocks;
});
