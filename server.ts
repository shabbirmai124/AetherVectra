import express, { type Request, type Response } from "express";
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.basename(__dirname) === "dist" ? path.resolve(__dirname, "..") : __dirname;

const app = express();
const port = Number(process.env.PORT) || 3000;
const host = "0.0.0.0";

const distDir = path.join(rootDir, "dist");
const docsDir = path.join(rootDir, "docs");
const distIndex = path.join(distDir, "index.html");
const rootIndex = path.join(rootDir, "index.html");
const pyScript = path.join(rootDir, "physics_sim.py");

const ALLOWED_VEHICLES = new Set(["0", "1", "2", "3", "4", "5", "6"]);
const ALLOWED_WIND = new Set(["0", "1"]);

const getIndexFile = (): string => (fs.existsSync(distIndex) ? distIndex : rootIndex);

app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
});

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", service: "aethervectra-3d" });
});

app.get("/api/simulate", (req: Request, res: Response) => {
  const vehicle = String(req.query.vehicle ?? "0");
  const wind = String(req.query.wind ?? "0");
  if (!ALLOWED_VEHICLES.has(vehicle) || !ALLOWED_WIND.has(wind)) {
    res.status(400).json({ error: "Invalid vehicle or wind parameter" });
    return;
  }
  execFile(
    "python3",
    [pyScript, "--vehicle", vehicle, "--wind", wind, "--json"],
    { timeout: 25000, maxBuffer: 1024 * 1024 },
    (err, stdout) => {
      if (err) {
        res.status(500).json({ error: "Python simulation failed" });
        return;
      }
      try {
        const payload: unknown = JSON.parse(stdout);
        res.json(payload);
      } catch {
        res.status(500).json({ error: "Invalid simulation output" });
      }
    },
  );
});

if (fs.existsSync(docsDir)) {
  app.use("/docs", express.static(docsDir));
}

app.get("/README.html", (_req: Request, res: Response) => {
  res.sendFile(path.join(rootDir, "README.html"));
});

app.use(express.static(distDir));
app.use((req: Request, res: Response) => {
  if (req.method === "GET" || req.method === "HEAD") {
    res.sendFile(getIndexFile());
    return;
  }
  res.status(404).end();
});

app.listen(port, host, () => {
  console.log(`AetherVectra running at http://${host}:${port}`);
});
