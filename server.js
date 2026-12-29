import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT) || 3000;
const host = "0.0.0.0";

const distDir = path.join(__dirname, "dist");
const docsDir = path.join(__dirname, "docs");
const distIndex = path.join(distDir, "index.html");
const rootIndex = path.join(__dirname, "index.html");

const getIndexFile = () => (fs.existsSync(distIndex) ? distIndex : rootIndex);

app.use("/docs", express.static(docsDir));
app.get("/README.html", (_req, res) => {
  res.sendFile(path.join(__dirname, "README.html"));
});

app.use(express.static(distDir));
app.use((req, res) => {
  if (req.method === "GET" || req.method === "HEAD") {
    return res.sendFile(getIndexFile());
  }
  return res.status(404).end();
});

app.listen(port, host, () => {
  console.log(`AetherVectra running at http://${host}:${port}`);
});
