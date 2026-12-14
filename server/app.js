import { analytics } from "./analytics.js";
import { pages, publicPage } from "./pages.js";
import express from "express";
import { createServer } from "node:http";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { rateLimit } from "express-rate-limit";
import { auth, identity, cookieName } from "./auth.js";
import { engine } from "./engine.js";
import { endpoints } from "./endpoints.js";
import { incidents } from "./incidents.js";
export function createApp(measure) {
  if (
    !process.env.JWT_SECRET ||
    process.env.JWT_SECRET.trim().length < 32 ||
    process.env.JWT_SECRET === "replace-with-at-least-32-random-bytes"
  )
    throw Error("Set JWT_SECRET (32+ characters)");
  const origin = process.env.ORIGIN || "http://localhost:5173";
  if (new URL(origin).origin !== origin || !/^https?:\/\//.test(origin))
    throw Error("Set ORIGIN to an exact browser origin");
  const app = express(),
    server = createServer(app),
    cookies = cookieParser();
  const io = new Server(server, {
    cors: { origin, credentials: true },
    maxHttpBufferSize: 16384,
    allowRequest: (req, cb) =>
      cb(null, !req.headers.origin || req.headers.origin === origin),
  });
  const notify = (owner) => io.to(String(owner)).emit("refresh");
  const worker = engine(notify, measure);
  io.engine.use(cookies);
  io.use(async (socket, next) => {
    try {
      const token = socket.request.cookies[cookieName()];
      const user = await identity(token);
      socket.data.owner = user.id;
      socket.data.expires = jwt.decode(token).exp * 1000;
      next();
    } catch {
      next(Error("Unauthorized"));
    }
  });
  io.on("connection", (socket) => {
    socket.join(socket.data.owner);
    // Close the handshake/logout race after room membership is established.
    identity(socket.request.cookies[cookieName()]).catch(() =>
      socket.disconnect(true),
    );
    const timer = setTimeout(
      () => socket.disconnect(),
      socket.data.expires - Date.now(),
    );
    socket.on("disconnect", () => clearTimeout(timer));
  });
  app.use(
    helmet({
      contentSecurityPolicy:
        process.env.NODE_ENV === "production"
          ? { directives: { upgradeInsecureRequests: null } }
          : false,
    }),
    cors({ origin, credentials: true }),
  );
  app.get("/health", (_, res) =>
    res
      .status(mongoose.connection.readyState === 1 ? 200 : 503)
      .json({ ready: mongoose.connection.readyState === 1 }),
  );
  const r = express.Router();
  app.use("/api", r);
  r.use(
    rateLimit({
      windowMs: 60000,
      limit: 600,
      message: { error: "Too many requests" },
    }),
    cookies,

    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (
        (req.headers.origin && req.headers.origin !== origin) ||
        (!req.headers.origin &&
          !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
          req.headers["sec-fetch-site"] &&
          req.headers["sec-fetch-site"] !== "same-origin")
      )
        return res.status(403).json({ error: "Invalid origin" });
      res.on("finish", () => {
        if (process.env.NODE_ENV !== "test")
          console.log(req.method, req.route?.path || "api", res.statusCode);
        if (
          req.owner &&
          ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) &&
          req.route?.path !== "/endpoints/:id/check" &&
          res.statusCode < 300
        )
          notify(req.owner);
      });
      next();
    },
  );
  r.use(express.json({ limit: "16kb", inflate: false }));
  r.use(
    "/public/status",
    rateLimit({
      windowMs: 60000,
      limit: 60,
      message: { error: "Too many public status requests" },
    }),
  );
  publicPage(r);
  auth(r, io);
  r.use((req, res, next) =>
    req.user.demo && req.method !== "GET"
      ? res.status(403).json({
          error:
            "Read-only demo. Register a separate account for live monitoring.",
        })
      : next(),
  );
  pages(r);
  r.post(
    "/endpoints/:id/check",
    rateLimit({
      windowMs: 60000,
      limit: 30,
      keyGenerator: (req) => String(req.owner),
      message: { error: "Manual check limit reached. Try again in a minute." },
    }),
  );
  endpoints(r, worker);
  incidents(r, worker);
  analytics(r);
  r.use((_, res) => res.status(404).json({ error: "Not found" }));
  r.use((err, req, res, _next) => {
    const status =
      err.safe ||
      (err.name === "ZodError" || [400, 415].includes(err.status)
        ? 400
        : err.code === 11000
          ? 409
          : err.status === 413
            ? 413
            : 500);
    if (status === 500) console.error("API failure", err.name);
    res.status(status).json({
      error: err.safe
        ? err.message
        : status === 409
          ? "Record already exists"
          : status === 500
            ? "Server error"
            : "Check your input",
    });
  });
  return { app, server, worker, io };
}
