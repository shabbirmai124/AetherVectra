import express from "express";
import { execFile } from "node:child_process";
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
const pyScript = path.join(__dirname, "physics_sim.py");
const ALLOWED_VEHICLES = new Set(["0", "1", "2", "3", "4", "5", "6"]);
const ALLOWED_WIND = new Set(["0", "1"]);

const getIndexFile = () => (fs.existsSync(distIndex) ? distIndex : rootIndex);

app.get("/api/simulate", (req, res) => {
  const vehicle = String(req.query.vehicle ?? "0");
  const wind = String(req.query.wind ?? "0");
  if (!ALLOWED_VEHICLES.has(vehicle) || !ALLOWED_WIND.has(wind)) {
    return res.status(400).json({ error: "Invalid vehicle or wind parameter" });
  }
  execFile(
    "python3",
    [pyScript, "--vehicle", vehicle, "--wind", wind, "--json"],
    { timeout: 25000, maxBuffer: 1024 * 1024 },
    (err, stdout) => {
      if (err) {
        return res.status(500).json({ error: "Python simulation failed" });
      }
      try {
        const payload = JSON.parse(stdout);
        return res.json(payload);
      } catch {
        return res.status(500).json({ error: "Invalid simulation output" });
      }
    },
  );
});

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
