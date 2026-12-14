import { z } from "zod";
import mongoose from "mongoose";
import { Incident, Endpoint, Result } from "./models.js";
import { pagination, id, found } from "./endpoints.js";
export function metrics(_id) {
  return [
    {
      $group: {
        _id,
        total: { $sum: 1 },
        passed: { $sum: { $cond: ["$ok", 1, 0] } },
        avg: { $avg: "$ms" },
        min: { $min: "$ms" },
        max: { $max: "$ms" },
      },
    },
    {
      $set: {
        failed: { $subtract: ["$total", "$passed"] },
        uptime: { $multiply: [100, { $divide: ["$passed", "$total"] }] },
      },
    },
    { $sort: { _id: 1 } },
  ];
}
const classify = {
  $cond: [
    "$ok",
    { $cond: [{ $gte: ["$ms", 1000] }, "degraded", "healthy"] },
    "down",
  ],
};
export function analytics(r) {
  // The list needs only the newest 32 checks per endpoint, regardless of the
  // analytics window. The owner/endpoint/time index bounds each lookup.
  r.get("/dashboard/inventory", async (req, res) => {
    const owner = req.owner;
    const view = z
      .enum(["endpoints", "pages", "incidents"])
      .parse(req.query.view);
    const active = await Incident.countDocuments({ owner, ongoing: true });
    if (view === "incidents") return res.json({ active, items: [] });
    if (view === "pages")
      return res.json({
        active,
        items: await Endpoint.find({ owner }, "name")
          .sort({ createdAt: -1 })
          .lean(),
      });
    const items = await Endpoint.aggregate([
      { $match: { owner } },
      { $sort: { createdAt: -1 } },
      // Aggregation bypasses schema select:false. Explicitly allow UI fields.
      {
        $project: {
          name: 1,
          url: 1,
          description: 1,
          method: 1,
          active: 1,
          expected: 1,
          timeout: 1,
          interval: 1,
          status: 1,
          ms: 1,
          lastChecked: 1,
          createdAt: 1,
        },
      },
      {
        $lookup: {
          from: Result.collection.name,
          localField: "_id",
          foreignField: "endpoint",
          pipeline: [
            { $match: { owner } },
            { $sort: { at: -1 } },
            { $limit: 32 },
            { $project: { _id: 0, value: classify } },
          ],
          as: "recent",
        },
      },
      { $set: { history: { $reverseArray: "$recent.value" } } },
      { $unset: "recent" },
    ]).option({ maxTimeMS: 10000 });
    res.json({ items, active });
  });
  async function filter(req) {
    const query = { owner: req.owner };
    if (req.params.endpointId) {
      query.endpoint = new mongoose.Types.ObjectId(
        id.parse(req.params.endpointId),
      );
      found(await Endpoint.exists({ owner: req.owner, _id: query.endpoint }));
    }
    return query;
  }
  r.get(
    [
      "/monitoring/results",
      "/monitoring/results/:endpointId",
      "/dashboard/activity",
    ],
    async (req, res) =>
      res.json(
        await Result.find(await filter(req), null, pagination(req))
          .sort({
            at: -1,
          })
          .lean(),
      ),
  );
  r.get(
    [
      "/dashboard/overview",
      "/dashboard/health-history",
      "/monitoring/analytics/:endpointId",
    ],
    async (req, res) => {
      const query = await filter(req),
        days = Number(
          z.enum(["1", "7", "30"]).default("1").parse(req.query.days),
        );
      const start = new Date(Date.now() - days * 86400000);
      const bucket = (field) => ({
        $dateTrunc: {
          date: field,
          unit: "hour",
          binSize: days === 1 ? 1 : days === 7 ? 6 : 24,
        },
      });
      const [items, [stats], active, events] = await Promise.all([
        Endpoint.find({
          owner: req.owner,
          ...(query.endpoint ? { _id: query.endpoint } : {}),
        })
          .sort({ createdAt: -1 })
          .lean(),
        Result.aggregate([
          { $match: { ...query, at: { $gte: start } } },
          {
            $facet: {
              summary: metrics(null),
              trend: metrics(bucket("$at")),
              comparison: metrics("$endpoint"),
              history: [
                {
                  $group: {
                    _id: "$endpoint",
                    entries: {
                      $topN: {
                        sortBy: { at: -1 },
                        n: 32,
                        output: classify,
                      },
                    },
                  },
                },
              ],
            },
          },
        ]).option({ maxTimeMS: 20000 }),
        Incident.countDocuments({ ...query, ongoing: true }),
        Incident.aggregate([
          { $match: { ...query, started: { $gte: start } } },
          { $group: { _id: bucket("$started"), count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ]),
      ]);
      const histories = new Map(
        stats.history.map((h) => [String(h._id), h.entries.reverse()]),
      );
      for (const item of items)
        item.history = histories.get(String(item._id)) || [];
      res.json({
        items,
        summary: stats.summary[0] || {},
        trend: stats.trend,
        comparison: stats.comparison,
        active,
        events,
      });
    },
  );
}
