import { once } from "node:events";
import { connectDatabase, databaseUri } from "./database.js";
import mongoose from "mongoose";
import express from "express";
import path from "node:path";
import { createApp } from "./app.js";
export async function launch(dev = false, host) {
  if (!dev && process.env.NODE_ENV !== "production")
    throw Error("Set NODE_ENV=production or run npm run dev");
  if (!dev && !process.env.ORIGIN?.startsWith("https://"))
    throw Error("Set ORIGIN to the HTTPS frontend origin");
  const port = Number(process.env.PORT || 5173);
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw Error("Invalid PORT");
  if (dev) process.env.ORIGIN ||= "http://localhost:" + port;
  const uri = databaseUri(dev);
  const { app, server, worker, io } = createApp();
  let vite;
  try {
    await connectDatabase(uri);
    if (dev) {
      const { createServer } = await import("vite");
      vite = await createServer({
        server: {
          watch: {
            usePolling: process.platform === "win32",
            interval: 500,
            ignored: ["**/.local/**", "**/screenshots/**"],
          },
          middlewareMode: true,
          hmr: { server },
          fs: {
            deny: [
              ".env",
              ".env.*",
              "**/.local/**",
              "**/server/**",
              "**/.git/**",
            ],
          },
        },
      });
      app.use(vite.middlewares);
    } else {
      app.use(express.static("dist"));
      app.get("/{*path}", (_, res) =>
        res.sendFile(path.resolve("dist/index.html")),
      );
    }
    server.listen(port, host || (dev ? "127.0.0.1" : "0.0.0.0"));
    await once(server, "listening");
    worker.start();
    console.log(
      dev
        ? "API Sentinel frontend and API ready at http://localhost:" +
            server.address().port
        : "API Sentinel listening on port " + server.address().port,
    );
  } catch (error) {
    await shutdown();
    if (error.code === "EADDRINUSE")
      throw Error(
        "Port " +
          port +
          " is already in use. Stop the previous dev server with Ctrl+C or set PORT and ORIGIN together.",
      );
    throw error;
  }
  async function shutdown() {
    const drained = new Promise((resolve) => server.close(resolve));
    await worker.stop();
    await io.close();
    await vite?.close();
    await drained;
    await mongoose.disconnect();
  }
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  return { server, shutdown };
}
if (import.meta.main) await launch();
