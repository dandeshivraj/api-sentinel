import { randomUUID } from "node:crypto";
import { Endpoint, Result, Incident } from "./models.js";
import { probe } from "./probe.js";
import { fail } from "./auth.js";
import { writeGroup } from "./writes.js";

const capacity = 12;
const leaseMs = 60000;
const available = () => ({
  $or: [{ leaseUntil: null }, { leaseUntil: { $lte: new Date() } }],
});

async function resolveIncident(filter, at, session) {
  return Incident.findOneAndUpdate(
    { ...filter, ongoing: true },
    [
      {
        $set: {
          ongoing: false,
          state: "resolved",
          resolved: at,
          duration: { $max: [0, { $subtract: [at, "$started"] }] },
        },
      },
    ],
    { session, returnDocument: "after", updatePipeline: true },
  );
}

export const resetStreak = { failures: 0, successes: 0, failureStart: null };
const severity = (r) =>
  !r.code
    ? "critical"
    : r.code >= 500
      ? "high"
      : r.code >= 400
        ? "medium"
        : "low";

async function transition(e, r, session) {
  const filter = { endpoint: e._id, owner: e.owner };
  const state = {
    lastChecked: r.at,
    next: new Date(+r.at + e.interval * 1000),
    ms: r.ms,
  };
  if (r.ok) {
    const successes = Math.min(3, e.successes + 1);
    if (successes === 3 && e.successes < 3)
      await resolveIncident(filter, r.at, session);
    const recovering =
      successes < 3 &&
      (await Incident.exists({ ...filter, ongoing: true }).session(session));
    return {
      ...state,
      ...resetStreak,
      successes,
      status: r.ms >= 1000 || recovering ? "degraded" : "healthy",
    };
  }
  const failures = e.failures + 1;
  const failureStart = e.failureStart || r.at;
  if (failures === 3) {
    await Incident.updateOne(
      { ...filter, ongoing: true },
      {
        $setOnInsert: {
          ...filter,
          title: e.name + " unavailable",
          description:
            "Three consecutive failures · " +
            r.error +
            (r.code ? " HTTP " + r.code : ""),
          severity: severity(r),
          started: failureStart,
          state: "open",
          ongoing: true,
        },
      },
      { session, upsert: true },
    );
  }
  const down =
    failures >= 3 ||
    (await Incident.exists({ ...filter, ongoing: true }).session(session));
  return {
    ...state,
    failures,
    failureStart,
    successes: 0,
    status: down ? "down" : "degraded",
  };
}

export function engine(notify, measure = probe) {
  const running = new Set();
  let timer,
    polling = false,
    checks = 0;
  async function exclusive(id, work) {
    const key = String(id).toLowerCase();
    if (running.has(key)) fail(409, "Check in progress. Retry shortly.");
    running.add(key);
    try {
      return await work();
    } finally {
      running.delete(key);
    }
  }
  // Claim before network I/O. A crashed worker's claim expires. A late response
  // cannot overwrite an endpoint once its claim has been replaced.
  function claim(filter, work, scheduled = false) {
    return exclusive(filter._id, async () => {
      const token = randomUUID();
      const claimed = await Endpoint.findOneAndUpdate(
        {
          ...filter,
          ...available(),
          ...(scheduled ? { active: true, next: { $lte: new Date() } } : {}),
        },
        { $set: { lease: token, leaseUntil: new Date(Date.now() + leaseMs) } },
        { timestamps: false, returnDocument: "after" },
      )
        .select("+secret")
        .lean();
      if (!claimed) {
        if (scheduled) return;
        if (!(await Endpoint.exists(filter))) fail(404, "Endpoint missing");
        fail(409, "Endpoint busy. Retry shortly.");
      }
      const guard = { _id: claimed._id, owner: claimed.owner, lease: token };
      try {
        return await work(claimed, guard);
      } catch (error) {
        if (scheduled)
          await Endpoint.updateOne(
            guard,
            { $set: { next: new Date(Date.now() + 10000) } },
            { timestamps: false },
          );
        throw error;
      } finally {
        await Endpoint.updateOne(
          guard,
          { $unset: { lease: 1, leaseUntil: 1 } },
          { timestamps: false },
        );
      }
    });
  }
  async function check(filter, scheduled = false) {
    if (checks >= capacity) fail(429, "Check capacity reached. Retry shortly.");
    checks++;
    try {
      return await claim(
        filter,
        async (e, guard) => {
          if (!e.active) fail(409, "Resume monitoring first");
          const r = await measure(e);
          const result = await writeGroup(async (session) => {
            if (
              !(await Endpoint.exists({
                ...guard,
                leaseUntil: { $gt: new Date() },
              }).session(session))
            )
              fail(409, "Check expired");
            const state = await transition(e, r, session);
            const update = await Endpoint.updateOne(
              guard,
              { $set: state },
              { session },
            );
            if (!update.matchedCount) fail(409, "Check expired");
            return new Result({ ...r, owner: e.owner, endpoint: e._id }).save({
              session,
            });
          });
          notify(e.owner);
          return result;
        },
        scheduled,
      );
    } finally {
      checks--;
    }
  }
  async function resolve(filter) {
    const incident = await Incident.findOne({ ...filter, ongoing: true })
      .select("endpoint owner")
      .lean();
    if (!incident) fail(404, "Open incident not found");
    return claim(
      { _id: incident.endpoint, owner: incident.owner },
      (e, guard) =>
        writeGroup(async (session) => {
          const closed = await resolveIncident(filter, new Date(), session);
          if (!closed) fail(409, "Incident already resolved");
          const status = e.successes && e.ms < 1000 ? "healthy" : "degraded";
          const updated = await Endpoint.updateOne(
            guard,
            { $set: { ...resetStreak, status } },
            { session },
          );
          if (!updated.matchedCount) fail(409, "Endpoint changed");
          return closed;
        }),
    );
  }
  async function tick() {
    if (polling || checks >= capacity) return;
    polling = true;
    try {
      const due = await Endpoint.find({
        active: true,
        next: { $lte: new Date() },
        ...available(),
        _id: { $nin: [...running] },
      })
        .sort({ next: 1 })
        .limit(capacity - checks)
        .select("_id")
        .lean();
      for (const item of due) {
        if (checks >= capacity) break;
        check({ _id: item._id }, true).catch((err) => {
          if (!err.safe) console.error("Scheduled check failed");
        });
      }
    } catch {
      console.error("Scheduler query failed");
    } finally {
      polling = false;
    }
  }
  return {
    exclusive,
    claim,
    check,
    resolve,
    tick,
    start() {
      timer ??= setInterval(tick, 1000);
    },
    async stop() {
      clearInterval(timer);
      timer = null;
      while (polling || running.size || checks)
        await new Promise((r) => setTimeout(r, 25));
    },
  };
}
