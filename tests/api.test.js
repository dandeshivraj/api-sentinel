import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { io } from "socket.io-client";
import {
  test,
  expect,
  beforeAll,
  beforeEach,
  afterEach,
  afterAll,
  vi,
} from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../server/app.js";
import { Endpoint, Incident, Result, User, Page } from "../server/models.js";
let mongo,
  api,
  a,
  b,
  url,
  ok = false;
const user = {
  email: "a@example.org",
  password: randomBytes(16).toString("hex"),
};
const data = {
  name: "Service",
  method: "GET",
  expected: [200],
  interval: 60,
  timeout: 5,
  url: "https://93.184.216.34",
  headers: { Authorization: "secret-test" },
};
beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.init()),
  );
}, 300000);
afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
beforeEach(async () => {
  ok = false;
  api = createApp(async () => ({
    ok,
    at: new Date(),
    ms: 50,
    duration: 50,
    code: ok ? 200 : 503,
    error: ok ? null : "unexpected status",
  }));
  await new Promise((r) => api.server.listen(0, "127.0.0.1", r));

  a = request.agent(api.server);
  b = request.agent(api.server);
});
afterEach(async () => {
  await api.worker.stop();
  await api.io.close();
  await Promise.all(
    [Endpoint, User, Incident, Page, Result].map((model) =>
      model.deleteMany({}),
    ),
  );
});
// Use real authenticated sessions for every scenario. Reuse a single expensive
// bcrypt hash, never a cookie or an account from a previous test.
let hash;
async function fixture() {
  hash ??= await bcrypt.hash(user.password, 12);
  const other = { ...user, email: "b@example.org" };
  await User.insertMany([
    { email: user.email, hash },
    { email: other.email, hash },
  ]);
  await a.post("/api/auth/login").send(user).expect(200);
  await b.post("/api/auth/login").send(other).expect(200);
  const response = await a
    .post("/api/endpoints")
    .send({ ...data, name: "Edited" })
    .expect(201);
  url = "/api/endpoints/" + response.body._id;
  return response.body._id;
}
test("registration, session, validation, ownership and edits", async () => {
  await a.get("/api/endpoints").expect(401);
  await a.post("/api/auth/register").send(user).expect(200);
  await a.get("/api/auth/me").expect(200);
  await b
    .post("/api/auth/login")
    .send({ ...user, password: "wrongwrong" })
    .expect(401);
  await b
    .post("/api/auth/register")
    .send({ ...user, email: "b@example.org" })
    .expect(200);
  await a
    .post("/api/endpoints")
    .send({ ...data, url: "http://127.0.0.1" })
    .expect(400);
  const response = await a.post("/api/endpoints").send(data).expect(201);
  expect(response.text).not.toContain("secret");
  url = "/api/endpoints/" + response.body._id;
  await b.get(url).expect(404);
  await b.delete(url).expect(404);
  await a
    .put(url)
    .send({ ...data, name: "Edited" })
    .expect(200);
  await a.patch(url + "/pause").expect(200);
  await a.post(url + "/check").expect(409);
  await a.patch(url + "/resume").expect(200);
});
test("rejects concurrent probes for the same endpoint", async () => {
  await fixture();
  const filter = { _id: url.split("/").pop() };
  await api.worker.exclusive(filter._id, async () => {
    await expect(api.worker.check(filter)).rejects.toMatchObject({ safe: 409 });
  });
});

test("scheduler, failure threshold, acknowledgement, deduplication and recovery", async () => {
  await fixture();
  api.worker.start();
  api.worker.start();
  await vi.waitFor(async () => expect(await Result.countDocuments()).toBe(1), {
    timeout: 4000,
  });
  await api.worker.stop();
  const check = () => a.post(url + "/check").expect(200);
  await check();
  expect(await Incident.countDocuments()).toBe(0);
  await check();
  const i = await Incident.findOne();
  await a.patch("/api/incidents/" + i.id + "/acknowledge").expect(200);
  await check();
  expect(await Incident.countDocuments()).toBe(1);
  ok = true;
  await check();
  await check();
  expect((await Incident.findOne()).state).toBe("acknowledged");
  await check();
  expect((await Incident.findOne()).state).toBe("resolved");
  expect((await Endpoint.findOne()).status).toBe("healthy");
});
test("analytics, socket isolation, public redaction and unpublishing", async () => {
  await fixture();
  for (let n = 0; n < 7; n++) {
    ok = n >= 4;
    await a.post(url + "/check").expect(200);
  }
  const stats = (await a.get("/api/dashboard/overview").expect(200)).body;
  expect(stats.summary).toMatchObject({
    total: 7,
    avg: 50,
    min: 50,
    max: 50,
    failed: 4,
    passed: 3,
  });
  expect(stats.summary.uptime).toBeCloseTo(300 / 7);
  const services = [stats.items[0]._id];
  const payload = { services, name: "Service availability" };
  await b.post("/api/status-pages").send(payload).expect(400);
  async function connect(credentials) {
    const response = await request(api.server)
      .post("/api/auth/login")
      .send(credentials);
    const socket = io("http://127.0.0.1:" + api.server.address().port, {
      extraHeaders: { cookie: response.headers["set-cookie"][0].split(";")[0] },
      transports: ["websocket"],
    });
    await new Promise((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
    });
    return socket;
  }
  const first = await connect(user),
    second = await connect({ ...user, email: "b@example.org" });
  try {
    const received = vi.fn(),
      other = vi.fn();
    first.on("refresh", received);
    second.on("refresh", other);
    const { body: p } = await a
      .post("/api/status-pages")
      .send(payload)
      .expect(200);
    await vi.waitFor(() => expect(received).toHaveBeenCalled());
    const path = "/api/public/status/" + p.slug;
    const response = await request(api.server).get(path).expect(200);
    expect(response.body.services).toEqual([
      { name: "Edited", status: "healthy" },
    ]);
    expect(response.body.incidents[0].state).toBe("resolved");
    expect(response.text).not.toMatch(
      /secret|owner|93\.184|Authorization|description|_id/,
    );
    await a.delete("/api/status-pages/" + p._id).expect(200);
    await request(api.server).get(path).expect(404);
    expect(other).not.toHaveBeenCalled();
  } finally {
    first.close();
    second.close();
  }
});

test("inventory scopes data, redacts internal fields and limits history", async () => {
  const endpoint = await fixture();
  const { owner } = await Endpoint.findById(endpoint);
  const rows = Array.from({ length: 33 }, (_, index) => ({
    endpoint,
    owner,
    at: new Date(Date.now() - (33 - index) * 1000),
    ok: index !== 1,
    ms: index === 32 ? 1250 : 20,
  }));
  await Result.insertMany(rows);
  const view = "/api/dashboard/inventory?view=";
  const list = await a.get(view + "endpoints").expect(200);
  expect(list.body.items[0].history).toEqual([
    "down",
    ...Array(30).fill("healthy"),
    "degraded",
  ]);
  expect(list.text).not.toMatch(/lease|secret|Authorization|owner/);
  expect((await b.get(view + "endpoints")).body.items).toEqual([]);
  expect((await a.get(view + "pages")).body.items[0]).toEqual({
    _id: list.body.items[0]._id,
    name: "Edited",
  });
  expect((await a.get(view + "incidents")).body.items).toEqual([]);
  await a.get(view + "unexpected").expect(400);
});
test("invalid browser origins, malformed session claims and unsafe header options are denied", async () => {
  await fixture();
  await a
    .patch(url + "/pause")
    .set("Origin", "https://unrelated.example")
    .expect(403);
  await a
    .patch(url + "/pause")
    .set("Sec-Fetch-Site", "cross-site")
    .expect(403);
  const invalid = jwt.sign({ sub: "invalid", v: 0 }, process.env.JWT_SECRET);
  await request(api.server)
    .get("/api/auth/me")
    .set("Cookie", "session=" + invalid)
    .expect(401);
  for (const headers of [
    { Host: "example.org" },
    { Accept: "a", accept: "b" },
  ]) {
    await a
      .put(url)
      .send({ ...data, headers })
      .expect(400);
  }
  await a
    .put(url)
    .send({ ...data, url: "http://93.184.216.34" })
    .expect(400);
});
test("editing a target drops old credentials and schedules a fresh check", async () => {
  await fixture();
  const body = { ...data, url: "https://93.184.216.35" };
  delete body.headers;
  const updated = await a.put(url).send(body).expect(200);
  expect(updated.body.status).toBe("pending");
  expect(updated.text).not.toMatch(/lease|secret/);
  expect((await Endpoint.findOne().select("+secret")).secret).toBeNull();
});
test("delete, logout and login", async () => {
  await fixture();
  await a.post(url + "/check").expect(200);
  await a.delete(url).expect(200);
  expect(await Result.countDocuments()).toBe(0);
  const login = await request(api.server)
    .post("/api/auth/login")
    .send(user)
    .expect(200);
  const cookie = login.headers["set-cookie"][0].split(";")[0];
  await a.post("/api/auth/logout").expect(200);
  await request(api.server)
    .get("/api/auth/me")
    .set("Cookie", cookie)
    .expect(401);
  await a.get("/api/auth/me").expect(401);
  await a.post("/api/auth/login").send(user).expect(200);
});

test("interrupted recovery retains one incident and protects its target and history", async () => {
  const id = await fixture();
  const check = () => a.post(url + "/check").expect(200);
  await check();
  await check();
  await check();
  const original = await Incident.findOne();
  const path = "/api/incidents/" + original.id;
  await b.post(url + "/check").expect(404);
  await b.patch(url + "/pause").expect(404);
  await b.put(url).send(data).expect(404);
  await b.get("/api/monitoring/results/" + id).expect(404);
  await b.get("/api/monitoring/analytics/" + id).expect(404);
  await b.get(path).expect(404);
  await b.patch(path + "/acknowledge").expect(404);
  await b.patch(path + "/resolve").expect(404);
  await a.patch(path + "/acknowledge").expect(200);
  await a
    .put(url)
    .send({ ...data, url: data.url + "/another" })
    .expect(409);
  ok = true;
  await check();
  await check();
  ok = false;
  await check();
  const retained = (await a.get(path).expect(200)).body;
  expect(retained.incident.state).toBe("acknowledged");
  expect(retained.results).toHaveLength(6);
  expect((await Endpoint.findById(id)).status).toBe("down");
  ok = true;
  await check();
  await check();
  expect((await Incident.findById(original.id)).ongoing).toBe(true);
  await check();
  expect(await Incident.countDocuments()).toBe(1);
  expect((await Incident.findById(original.id)).state).toBe("resolved");
  await a
    .put(url)
    .send({ ...data, url: data.url + "/another" })
    .expect(200);
});
test("credential-bearing query strings and object-valued input are rejected before storage", async () => {
  await fixture();
  for (const key of ["api_key", "Access-Token", "signature"]) {
    const response = await a
      .post("/api/endpoints")
      .send({ ...data, url: data.url + "/?" + key + "=private-marker" })
      .expect(400);
    expect(response.text).not.toContain("private-marker");
  }
  await a
    .post("/api/endpoints")
    .send({ ...data, name: { value: "invalid" } })
    .expect(400);
  expect(await Endpoint.countDocuments()).toBe(1);
});
test("password hashes, cookie settings and login throttling", async () => {
  const response = await a.post("/api/auth/register").send(user).expect(200);
  expect(response.headers["set-cookie"][0]).toMatch(/HttpOnly; SameSite=Lax/);
  const stored = await User.findOne().select("+hash");
  expect(await bcrypt.compare(user.password, stored.hash)).toBe(true);
  expect(response.text).not.toContain(stored.hash);
  for (let i = 0; i < 12; i++)
    await b.post("/api/auth/login").send({}).expect(400);
  await b.post("/api/auth/login").send({}).expect(429);
});
