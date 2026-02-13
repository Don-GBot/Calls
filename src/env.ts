// Minimal .env loader
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";

const envPath = resolve(dirname(import.meta.path), "..", ".env");
if (existsSync(envPath)) {
  readFileSync(envPath, "utf8").split("\n").forEach(line => {
    line = line.trim();
    if (!line || line.startsWith("#")) return;
    const eq = line.indexOf("=");
    if (eq === -1) return;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  });
}
