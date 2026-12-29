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
  const readOptional = async (file) => {
    try {
      return await read(file);
    } catch {
      return null;
    }
  };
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
  const entries = await Promise.all(names.map(async (n) => [n, await readOptional(n)]));
  const files = Object.fromEntries(entries.filter(([, content]) => content !== null));
  const license = (await readOptional("node_modules/three/LICENSE")) ?? (await read("THREE-LICENSE.txt"));
  const data = JSON.stringify(files).replaceAll("<", "\\u003c");
  const js = bundle.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
  const description =
    "Interactive 3D flight physics simulator with a quadcopter, helicopter, and two-stage recoverable rocket over a procedural mountain airfield.";
  const page = [
    '<!doctype html><html lang="en"><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
    "<title>AetherVectra | 3D flight studio</title>",
    `<meta name="description" content="${description}">`,
    '<meta property="og:title" content="AetherVectra | 3D flight studio">',
    `<meta property="og:description" content="${description}">`,
    "<!-- Three.js\n" + license + "-->",
    "<body><noscript>Enable JavaScript to fly.</noscript>",
    '<script type="application/json" id="files">' + data + "</script>",
    "<script>" + js + "</script></body></html>",
  ].join("\n");
  await mkdir("dist", { recursive: true });
  await Promise.all(["index.html", "dist/index.html"].map((name) => writeFile(name, page)));
  console.log("Built standalone index.html and dist/index.html");
}
