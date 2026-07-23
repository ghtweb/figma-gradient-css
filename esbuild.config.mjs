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
