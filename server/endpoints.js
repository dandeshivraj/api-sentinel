import { inventory, writeGroup } from "./writes.js";
import { resetStreak } from "./engine.js";
import { z } from "zod";
import { Endpoint, Result, Incident, Page } from "./models.js";
import { fail } from "./auth.js";
import { destination, bounded, encrypt } from "./probe.js";
export const id = z.string().regex(/^[a-f0-9]{24}$/);
export const owned = (req) => ({
  _id: id.parse(req.params.id),
  owner: req.owner,
});
export const found = (value) => value || fail(404, "Record not found");
export const pagination = (req) => ({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(50)
    .parse(req.query.limit),
  skip: z.coerce
    .number()
    .int()
    .min(0)
    .max(100000)
    .default(0)
    .parse(req.query.skip),
});
const schema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().max(500).default(""),
  url: z.string().url().max(1500),
  method: z.enum(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]),
  interval: z.number().int().min(30).max(86400),
  timeout: z.number().int().min(1).max(20),
  expected: z.array(z.number().int().min(100).max(599)).min(1).max(20),
  headers: z
    .record(
      z
        .string()
        .regex(/^[a-z][a-z0-9-]{0,63}$/i)
        .refine(
          (k) =>
            !/^(host|connection|transfer-encoding|content-length|upgrade|expect|trailer|te|proxy-.*|forwarded|x-forwarded-.*)$/i.test(
              k,
            ),
        ),
      z.string().regex(/^[ -~]{0,1000}$/),
    )
    .refine((headers) => {
      const keys = Object.keys(headers).map((k) => k.toLowerCase());
      return keys.length <= 32 && new Set(keys).size === keys.length;
    })
    .optional(),
});
async function config(req, old) {
  const { headers, ...data } = schema.parse(req.body);
  try {
    await bounded(destination(data.url), 4000);
  } catch {
    fail(
      400,
      "Use a public HTTP(S) URL on its default port. Put credentials in HTTPS headers.",
    );
  }
  if (
    headers &&
    Object.keys(headers).length &&
    new URL(data.url).protocol !== "https:"
  )
    fail(400, "Headers require HTTPS");
  if (headers)
    data.secret = Object.keys(headers).length ? encrypt(headers) : null;
  else if (old && old.url !== data.url) data.secret = null;
  return data;
}
export function endpoints(r, worker) {
  r.get("/endpoints", async (req, res) =>
    res.json(
      await Endpoint.find({ owner: req.owner }, null, pagination(req)).sort({
        createdAt: -1,
      }),
    ),
  );
  r.get("/endpoints/:id", async (req, res) =>
    res.json(found(await Endpoint.findOne(owned(req)))),
  );
  r.post("/endpoints", async (req, res) => {
    const data = await config(req);
    const item = await inventory(req.owner, async () => {
      if ((await Endpoint.countDocuments({ owner: req.owner })) >= 100)
        fail(409, "100 endpoint limit");
      const created = await Endpoint.create({ ...data, owner: req.owner });
      return Endpoint.findOne({ _id: created._id, owner: req.owner }).lean();
    });
    res.status(201).json(item);
  });
  r.post("/endpoints/:id/check", async (req, res) =>
    res.json(await worker.check(owned(req))),
  );
  for (const [verb, path] of [
    ["put", ""],
    ["delete", ""],
    ["patch", "/pause"],
    ["patch", "/resume"],
  ]) {
    r[verb]("/endpoints/:id" + path, async (req, res) => {
      const filter = owned(req);
      const result = await worker.claim(filter, async (old, guard) => {
        if (verb === "delete") {
          return inventory(req.owner, () =>
            writeGroup(async (session) => {
              const related = { owner: req.owner, endpoint: old._id };
              await Page.updateMany(
                { owner: req.owner, services: old._id },
                { $pull: { services: old._id } },
                { session },
              );
              await Incident.deleteMany(related, { session });
              await Result.deleteMany(related, { session });
              const deleted = await Endpoint.deleteOne(guard, { session });
              if (!deleted.deletedCount) fail(409, "Endpoint changed");
              return { ok: true };
            }),
          );
        }
        const changes = path
          ? { active: path === "/resume", next: new Date() }
          : await config(req, old);
        if (!path) {
          if (
            changes.url !== old.url &&
            (await Incident.exists({
              owner: req.owner,
              endpoint: old._id,
              ongoing: true,
            }))
          )
            fail(
              409,
              "Resolve the current incident before changing its URL, or add a separate endpoint.",
            );
          if (changes.interval !== old.interval) changes.next = new Date();
          if (
            changes.url !== old.url ||
            changes.method !== old.method ||
            String(changes.expected) !== String(old.expected)
          ) {
            Object.assign(changes, resetStreak, {
              next: new Date(),
              status: "pending",
              ms: null,
              lastChecked: null,
            });
          }
        }
        return found(
          await Endpoint.findOneAndUpdate(guard, changes, {
            returnDocument: "after",
            runValidators: true,
          }).lean(),
        );
      });
      res.json(result);
    });
  }
}
