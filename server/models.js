import mongoose from "mongoose";
const { Schema } = mongoose;
const ref = (model) => ({
  type: Schema.Types.ObjectId,
  ref: model,
  required: true,
});
const owner = ref("User"),
  endpoint = ref("Endpoint");
const required = { type: String, required: true };
function model(name, fields, indexes = []) {
  const schema = new Schema(fields, { timestamps: true, versionKey: false });
  for (const [keys, options] of indexes) schema.index(keys, options);
  return mongoose.model(name, schema);
}
export const User = model("User", {
  email: { ...required, unique: true },
  hash: { ...required, select: false },
  demo: Boolean,
  version: { type: Number, default: 0 },
});
export const Endpoint = model(
  "Endpoint",
  {
    owner,
    name: required,
    url: required,
    method: required,
    description: String,
    interval: { type: Number, min: 30, required: true },
    timeout: { type: Number, min: 1, max: 20, required: true },
    expected: [Number],
    lease: { type: String, select: false },
    leaseUntil: { type: Date, select: false },
    secret: { type: String, select: false },
    active: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ["pending", "healthy", "degraded", "down"],
      default: "pending",
    },
    lastChecked: Date,
    next: { type: Date, default: Date.now },
    ms: Number,
    failures: { type: Number, default: 0 },
    successes: { type: Number, default: 0 },
    failureStart: Date,
  },
  [[{ owner: 1, createdAt: -1 }], [{ active: 1, next: 1 }]],
);
export const Result = model(
  "MonitoringResult",
  {
    owner,
    endpoint,
    ms: Number,
    duration: Number,
    code: Number,
    error: String,
    ok: Boolean,
    at: { type: Date, default: Date.now, expires: 35 * 86400 },
  },
  [[{ owner: 1, endpoint: 1, at: -1 }], [{ owner: 1, at: -1 }]],
);
export const Incident = model(
  "Incident",
  {
    owner,
    endpoint,
    title: required,
    description: String,
    severity: { type: String, enum: ["low", "medium", "high", "critical"] },
    state: {
      type: String,
      enum: ["open", "acknowledged", "resolved"],
      default: "open",
    },
    ongoing: { type: Boolean, default: true },
    started: Date,
    acknowledged: Date,
    resolved: Date,
    duration: Number,
  },
  [
    [{ owner: 1, started: -1 }],
    [{ owner: 1, ongoing: 1, started: -1 }],
    [{ owner: 1, endpoint: 1, started: -1 }],
    [
      { endpoint: 1 },
      { unique: true, partialFilterExpression: { ongoing: true } },
    ],
  ],
);
export const Page = model(
  "StatusPage",
  {
    owner,
    name: required,
    slug: { ...required, unique: true },
    services: [ref("Endpoint")],
  },
  [[{ owner: 1, createdAt: -1 }]],
);
