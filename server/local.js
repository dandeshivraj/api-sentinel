import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { launch } from "./start.js";

if (process.env.NODE_ENV === "production")
  throw Error("Development only. Use npm start in production.");
if (!process.env.JWT_SECRET) {
  mkdirSync(".local", { recursive: true });
  const file = ".local/key";
  if (!existsSync(file))
    writeFileSync(file, randomBytes(48).toString("hex"), {
      mode: 0o600,
      flag: "wx",
    });
  process.env.JWT_SECRET = readFileSync(file, "utf8").trim();
}
await launch(true);
