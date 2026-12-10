import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const bundle = await build({
  entryPoints: ["ui/widget.mjs"],
  bundle: true,
  write: false,
  format: "iife",
  target: "es2022",
  minify: true,
});
const [html, css] = await Promise.all([
  readFile("ui/widget.html", "utf8"),
  readFile("ui/widget.css", "utf8"),
]);
const script = bundle.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
await mkdir("dist", { recursive: true });
await writeFile("dist/widget.html", html.replace("/*__STYLE__*/", () => css).replace("/*__SCRIPT__*/", () => script));
