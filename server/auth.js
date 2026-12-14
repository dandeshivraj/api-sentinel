import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { User } from "./models.js";
import { rateLimit } from "express-rate-limit";
export const fail = (status, message) => {
  throw Object.assign(new Error(message), { safe: status });
};
const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z
    .string()
    .min(10)
    .refine((s) => Buffer.byteLength(s) <= 72),
});
export const cookieName = () =>
  process.env.NODE_ENV === "production" ? "__Host-session" : "session";
const cookie = {
  httpOnly: true,
  sameSite: "lax",
  get secure() {
    return process.env.NODE_ENV === "production";
  },
  path: "/",
};
export async function identity(token) {
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
      maxAge: "7d",
    });
  } catch {
    fail(401, "Sign in to continue");
  }
  if (
    !Number.isSafeInteger(payload.exp) ||
    !Number.isSafeInteger(payload.v) ||
    typeof payload.sub !== "string" ||
    !/^[0-9a-f]{24}$/.test(payload.sub)
  )
    fail(401, "Invalid session");
  return (
    (await User.findOne({
      _id: payload.sub,
      version: payload.v,
      ...(process.env.NODE_ENV === "production" ? { demo: { $ne: true } } : {}),
    }).select("email demo version")) || fail(401, "Session expired")
  );
}
// Match the work factor for unknown accounts.
const dummyHash = "$2b$12$" + ".".repeat(53);
const profile = (u) => ({ email: u.email, demo: !!u.demo });
export function auth(router, io) {
  router.use(
    "/auth/login",
    rateLimit({
      windowMs: 60000,
      limit: 12,
      message: { error: "Try again in a minute" },
    }),
  );
  router.use(
    "/auth/register",
    rateLimit({
      windowMs: 60000,
      limit: 6,
      message: { error: "Try again in a minute" },
    }),
  );
  for (const action of ["login", "register"])
    router.post("/auth/" + action, async (req, res) => {
      const { email, password } = credentials.parse(req.body);
      let user;
      if (action === "register")
        user = await User.create({
          email,
          hash: await bcrypt.hash(password, 12),
        });
      else {
        user = await User.findOne({ email }).select("+hash");
        const correct = await bcrypt.compare(password, user?.hash ?? dummyHash);
        if (
          !user ||
          !correct ||
          (user.demo && process.env.NODE_ENV === "production")
        )
          fail(401, "Invalid email or password");
      }
      const token = jwt.sign(
        { sub: user.id, v: user.version },
        process.env.JWT_SECRET,
        { expiresIn: "7d" },
      );
      res
        .cookie(cookieName(), token, { ...cookie, maxAge: 604800000 })
        .json(profile(user));
    });
  router.use(async (req, res, next) => {
    req.user = await identity(req.cookies[cookieName()]);
    req.owner = req.user._id;
    next();
  });
  router.get("/auth/me", (req, res) => res.json(profile(req.user)));
  router.post("/auth/logout", async (req, res) => {
    const revoked = await User.updateOne(
      { _id: req.owner, version: req.user.version },
      { $inc: { version: 1 } },
    );
    if (revoked.modifiedCount === 0) fail(401, "Session expired");
    io.in(String(req.owner)).disconnectSockets();
    res.clearCookie(cookieName(), cookie).json({ ok: true });
  });
}
