import { inventory } from "./writes.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Endpoint, Page, Incident, Result } from "./models.js";
import { id, owned, found, pagination } from "./endpoints.js";

import { fail } from "./auth.js";
export function publicPage(r) {
  r.get("/public/status/:slug", async (req, res) => {
    const p = found(await Page.findOne({ slug: req.params.slug }));
    const services = await Endpoint.find(
      { owner: p.owner, _id: { $in: p.services } },
      "name status active",
    );
    const query = {
      owner: p.owner,
      endpoint: { $in: services.map((s) => s._id) },
    };
    const [incidents, [stats]] = await Promise.all([
      Incident.find(query, "endpoint started state resolved -_id")
        .sort({ started: -1 })
        .limit(20)
        .lean(),
      Result.aggregate([
        { $match: { ...query, at: { $gte: new Date(Date.now() - 86400000) } } },
        { $group: { _id: null, uptime: { $avg: { $cond: ["$ok", 100, 0] } } } },
      ]).option({ maxTimeMS: 10000 }),
    ]);
    const names = new Map(services.map((s) => [s.id, s.name]));
    res.json({
      name: p.name,
      uptime: stats?.uptime,
      services: services.map((s) => ({
        name: s.name,
        status: s.active ? s.status : "paused",
      })),
      incidents: incidents.map((i) => ({
        name: names.get(String(i.endpoint)),
        started: i.started,
        state: i.state,
        resolved: i.resolved,
      })),
    });
  });
}
export function pages(r) {
  r.get("/status-pages", async (req, res) =>
    res.json(
      await Page.find({ owner: req.owner }, null, pagination(req)).sort({
        createdAt: -1,
      }),
    ),
  );
  for (const method of ["post", "put"])
    r[method](
      "/status-pages" + (method === "post" ? "" : "/:id"),
      async (req, res) => {
        const data = z
          .object({
            name: z.string().trim().min(1).max(80),
            services: z.array(id).min(1).max(100),
          })
          .parse(req.body);
        const result = await inventory(req.owner, async () => {
          if (
            (await Endpoint.countDocuments({
              owner: req.owner,
              _id: { $in: data.services },
            })) !== data.services.length
          )
            fail(400, "Invalid selection");
          return method === "post"
            ? await Page.create({
                ...data,
                owner: req.owner,
                slug: randomUUID(),
              })
            : found(
                await Page.findOneAndUpdate(owned(req), data, {
                  returnDocument: "after",
                }),
              );
        });
        res.json(result);
      },
    );
  r.delete("/status-pages/:id", async (req, res) => {
    found(await Page.findOneAndDelete(owned(req)));
    res.json({ ok: true });
  });
}
