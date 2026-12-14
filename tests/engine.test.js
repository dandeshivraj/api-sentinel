import { beforeAll, afterAll, vi, expect, test } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import { engine } from "../server/engine.js";
import { Endpoint, Incident, Result } from "../server/models.js";

let mongo;
beforeAll(async () => {
  mongo = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  await mongoose.connect(mongo.getUri());
  await Promise.all([Endpoint.init(), Incident.init(), Result.init()]);
}, 300000);
afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
const create = () =>
  Endpoint.create({
    name: "Service",
    owner: new mongoose.Types.ObjectId(),
    url: "https://example.org",
    method: "GET",
    interval: 60,
    timeout: 5,
    expected: [200],
  });
const measurement = (ok = false) => ({
  ok,
  ms: 27,
  duration: 27,
  at: new Date(),
  code: ok ? 200 : 503,
  error: ok ? null : "unexpected status",
});
test("concurrent schedulers claim one due endpoint and reject a stale completion", async () => {
  const e = await create();
  const filter = { _id: e._id };
  const signal = Promise.withResolvers();
  const blocker = Promise.withResolvers();
  const measure = vi.fn(async () => {
    signal.resolve();
    await blocker.promise;
    return measurement();
  });
  const first = engine(vi.fn(), measure),
    second = engine(vi.fn(), measure);
  const job = first.check(filter, true);
  await signal.promise;
  try {
    await second.check(filter, true);
    expect(measure).toHaveBeenCalledTimes(1);
    await expect(second.check(filter)).rejects.toMatchObject({ safe: 409 });
    await Endpoint.updateOne(filter, { leaseUntil: new Date(0) });
    const next = engine(vi.fn(), async () => measurement(true));
    await next.check(filter, true);
  } finally {
    blocker.resolve();
  }
  await expect(job).rejects.toMatchObject({ safe: 409 });
  expect(await Result.countDocuments({ endpoint: e._id })).toBe(1);
  expect((await Endpoint.findById(e._id)).status).toBe("healthy");
});
test("a failed history insert rolls back endpoint and incident changes", async () => {
  const e = await create();
  const worker = engine(vi.fn(), async () => measurement());
  const check = () => worker.check({ _id: e.id });
  await check();
  await check();
  const save = vi
    .spyOn(Result.prototype, "save")
    .mockRejectedValueOnce(Error("write failed"));
  try {
    await expect(check()).rejects.toThrow("write failed");
  } finally {
    save.mockRestore();
  }
  expect((await Endpoint.findById(e.id)).failures).toBe(2);
  expect(await Incident.countDocuments({ endpoint: e._id })).toBe(0);
  await check();
  expect(await Incident.countDocuments({ endpoint: e._id })).toBe(1);
});
test("manual closure is single-winner and requires three new failures with a new start time", async () => {
  const e = await create();
  const worker = engine(vi.fn(), async () => measurement());
  const check = () => worker.check({ _id: e.id });
  await check();
  await check();
  await check();
  const old = await Incident.findOne({ endpoint: e.id });
  const resolve = () => worker.resolve({ _id: old._id, owner: e.owner });
  const responses = await Promise.allSettled([resolve(), resolve()]);
  expect(responses.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const first = await check();
  await check();
  expect(await Incident.countDocuments({ endpoint: e.id })).toBe(1);
  await check();
  const current = await Incident.findOne({ endpoint: e.id, ongoing: true });
  expect(current.started).toEqual(first.at);
  expect(current.started.getTime()).toBeGreaterThan(old.started.getTime());
});
test("manual checks respect capacity, and rejected work releases slots", async () => {
  const items = await Promise.all(Array.from({ length: 13 }, create));
  const gate = Promise.withResolvers();
  const worker = engine(vi.fn(), async () => {
    await gate.promise;
    return measurement(true);
  });
  const pending = items.slice(0, 12).map((e) => worker.check({ _id: e.id }));
  try {
    await expect(worker.check({ _id: items[12].id })).rejects.toMatchObject({
      safe: 429,
    });
  } finally {
    gate.resolve();
    await Promise.all(pending);
  }
  await expect(worker.check({ _id: items[12].id })).resolves.toMatchObject({
    ok: true,
  });
});
