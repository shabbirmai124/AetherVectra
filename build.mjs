import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
const test = process.argv.includes("--test");
const bundle = await build({
  entryPoints: [test ? "checks.ts" : "simulator.ts"],
  platform: test ? "node" : "browser",
  write: false,
  bundle: true,
  format: test ? "esm" : "iife",
  minify: !test,
  target: "es2022",
});
if (test) {
  await import(
    "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64")
  );
} else {
  const read = (file) => readFile(file, "utf8");
  const names = [
    "flight.ts",
    "scene.ts",
    "renderer.ts",
    "simulator.ts",
    "checks.ts",
    "instruments.ts",
    "illustrate.mjs",
    "build.mjs",
    "package.json",
    "package-lock.json",
    "README.md",
  ];
  const files = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await read(n)])));
  const license = await read("node_modules/three/LICENSE");
  const data = JSON.stringify(files).replaceAll("<", "\\u003c");
  const js = bundle.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
  const page = [
    '<!doctype html><html lang="en"><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
    "<title>AetherVectra | 3D flight studio</title>",
    "<!-- Three.js\n" + license + "-->",
    "<body><noscript>Enable JavaScript to fly.</noscript>",
    '<script type="application/json" id="files">' + data + "</script>",
    "<script>" + js + "</script></body></html>",
  ].join("\n");
  await mkdir("dist", { recursive: true });
  await Promise.all(["index.html", "dist/index.html"].map((name) => writeFile(name, page)));
  console.log("Built standalone index.html and dist/index.html");
}
