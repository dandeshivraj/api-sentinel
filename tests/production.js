import assert from "node:assert/strict";
import mongoose from "mongoose";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server-core";
const mongo = await MongoMemoryServer.create();
let service;
try {
  Object.assign(process.env, {
    NODE_ENV: "production",
    MONGO_URI: mongo.getUri("sentinel_smoke"),
    JWT_SECRET: randomBytes(32).toString("hex"),
    PORT: "0",
    ORIGIN: "https://example.test",
  });
  const { launch } = await import("../server/start.js");
  service = await launch(false, "127.0.0.1");
  if (!service.server.listening) await once(service.server, "listening");
  const base = "http://127.0.0.1:" + service.server.address().port;
  const health = await fetch(base + "/health");
  assert.equal((await health.json()).ready, true);
  const page = await fetch(base + "/analytics");
  assert.ok(page.headers.has("content-security-policy"));
  const html = await page.text();
  const script = html.match(/src="(\/assets\/[^"]+\.js)"/);
  assert.ok(script);
  assert.ok(
    (await fetch(base + script[1])).headers
      .get("content-type")
      .includes("javascript"),
  );
  const account = await fetch(base + "/api/auth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: "smoke@example.test",
      password: randomBytes(16).toString("hex"),
    }),
  });
  assert.match(account.headers.get("set-cookie"), /^__Host-session=/);
  assert.match(
    account.headers.get("set-cookie"),
    /HttpOnly; Secure; SameSite=Lax/,
  );
  console.log(
    "Production health, SPA routing, assets and cookie options passed",
  );
} finally {
  try {
    await service?.shutdown();
    if (service) {
      assert.equal(service.server.listening, false);
      assert.equal(mongoose.connection.readyState, 0);
      console.log("HTTP listener and database connection closed");
    }
  } finally {
    await mongo.stop();
  }
}
