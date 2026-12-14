import { Incident, Result } from "./models.js";
import { owned, pagination, found } from "./endpoints.js";

import { z } from "zod";
export function incidents(r, worker) {
  r.get("/incidents", async (req, res) => {
    const filters = z
      .object({
        severity: z.enum(["low", "medium", "high", "critical"]).optional(),
        state: z.enum(["open", "acknowledged", "resolved"]).optional(),
      })
      .parse(req.query);
    res.json(
      await Incident.find(
        { ...filters, owner: req.owner },
        null,
        pagination(req),
      )
        .sort({ started: -1 })
        .lean(),
    );
  });
  r.get("/incidents/:id", async (req, res) => {
    const incident = found(await Incident.findOne(owned(req)));
    const results = await Result.find(
      {
        owner: req.owner,
        endpoint: incident.endpoint,
        at: { $gte: incident.started, $lte: incident.resolved || new Date() },
      },
      null,
      pagination(req),
    )
      .sort({ at: -1 })
      .lean();
    res.json({ incident, results });
  });
  r.patch("/incidents/:id/acknowledge", async (req, res) =>
    res.json(
      found(
        await Incident.findOneAndUpdate(
          { ...owned(req), state: "open" },
          { state: "acknowledged", acknowledged: new Date() },
          { returnDocument: "after" },
        ),
      ),
    ),
  );
  r.patch("/incidents/:id/resolve", async (req, res) =>
    res.json(found(await worker.resolve(owned(req)))),
  );
}
