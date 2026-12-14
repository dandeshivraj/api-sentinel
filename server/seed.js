import mongoose from "mongoose";
import { connectDatabase, databaseUri, localUri } from "./database.js";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { User, Result, Incident, Page, Endpoint } from "./models.js";
const uri = databaseUri(true);
if (process.env.NODE_ENV === "production" || uri !== localUri)
  throw Error(
    "Demo seed is restricted to the default local sentinel database.",
  );
const password = process.env.DEMO_PASSWORD;
if (!password || password.length < 10 || Buffer.byteLength(password) > 72)
  throw Error(
    "Set DEMO_PASSWORD in your private .env (10 characters minimum, 72 bytes maximum).",
  );
await connectDatabase(uri);
try {
  const email = "demo@sentinel.test";
  if (await User.exists({ email }))
    throw Error("Demo already exists. Existing data left intact.");
  const { _id: owner } = await User.create({
    email,
    hash: await bcrypt.hash(password, 12),
    demo: true,
  });
  const services = [],
    now = Date.now();
  for (const [index, name] of [
    "Search API",
    "Webhooks",
    "Billing API",
    "Inventory API",
    "User Authentication",
    "Orders API",
  ].entries()) {
    const base = [124, 88, 180, 154, 92, 243][index];
    const e = await Endpoint.create({
      owner,
      name,
      url: "https://demo.invalid/" + index,
      method: index === 1 ? "POST" : "GET",
      interval: 300,
      timeout: 10,
      expected: [200],
      next: new Date("2099-01-01"),
      status: index === 2 ? "down" : index === 3 ? "degraded" : "healthy",
    });
    services.push(e._id);
    const rows = [];
    for (let n = 7 * 288 - 1; n >= 0; n--) {
      const at = new Date(now - n * 300000 - index * 2000);
      const ok = !(
        (index === 2 && n < 5) ||
        (index === 0 && n >= 18 && n <= 21) ||
        (index === 4 && n >= 135 && n <= 138)
      );
      const ms = !ok
        ? 538
        : index === 3 && n === 0
          ? 1232
          : Math.round(
              base *
                (1 +
                  0.15 * Math.sin(n / 13) +
                  0.2 * Math.random() +
                  0.08 * Math.sin(n / 5)) +
                (n % 76 < 6 ? 83 : 0),
            );
      rows.push({
        owner,
        endpoint: e._id,
        ok,
        ms,
        duration: ms,
        code: ok ? 200 : 503,
        error: ok ? null : "unexpected status",
        at,
      });
      if (!ok && rows.at(-2)?.ok) {
        const ongoing = index === 2,
          resolved = ongoing ? undefined : new Date(+at + 1800000);
        await Incident.create({
          owner,
          endpoint: e._id,
          title: name + " unavailable",
          description: "Demo · Three consecutive HTTP 503 responses",
          state: ongoing ? "open" : "resolved",
          severity: "high",
          started: at,
          createdAt: new Date(+at + 600000),
          ongoing,
          resolved,
          duration: ongoing ? undefined : 1800000,
        });
      }
    }
    e.ms = rows.at(-1).ms;
    e.lastChecked = rows.at(-1).at;
    await e.save();
    await Result.collection.insertMany(rows);
  }
  await Page.create({
    owner,
    services,
    name: "Sentinel Cloud · Demo data",
    slug: randomUUID(),
  });
  console.log("Created local demonstration account.");
} finally {
  await mongoose.disconnect();
}
