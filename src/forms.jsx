import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Brand, api, message } from "./ui";
export function Auth({ signed }) {
  const [join, toggle] = useState(false),
    [error, set] = useState("");
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm();
  return (
    <main className="center">
      <section>
        <Brand />
        <p className="tagline">Monitor. Detect. Resolve.</p>
        <h1>{join ? "Create account" : "Welcome back"}</h1>
        <form
          onSubmit={handleSubmit(async (data) => {
            try {
              signed(
                (await api.post("/auth/" + (join ? "register" : "login"), data))
                  .data,
              );
            } catch (e) {
              set(message(e));
            }
          })}
        >
          <label>
            Email
            <input
              {...register("email")}
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              required
            />
          </label>
          <label>
            Password
            <input
              {...register("password")}
              type="password"
              autoComplete={join ? "new-password" : "current-password"}
              required
              minLength={10}
              placeholder={
                join ? "At least 10 characters" : "Enter your password"
              }
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={isSubmitting}>
            {isSubmitting
              ? "Please wait…"
              : join
                ? "Create account"
                : "Sign in"}
          </button>
        </form>
        <button
          className="link"
          onClick={() => {
            toggle(!join);
            set("");
          }}
        >
          {join ? "Already registered? Sign in" : "Create an account"}
        </button>
      </section>
    </main>
  );
}
const schema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().max(500),
  url: z
    .string()
    .url()
    .regex(/^https?:\/\//),
  method: z.string(),
  timeout: z.coerce.number().int().min(1).max(20),
  interval: z.coerce.number().int().min(30).max(86400),
  expected: z
    .string()
    .regex(/^[1-5]\d\d(,\s*[1-5]\d\d)*$/)
    .transform((s) => s.split(",").map(Number)),
  headers: z.string().optional(),
});
export function EndpointForm({ item, done }) {
  const [error, set] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      ...item,
      interval: item?.interval || 60,
      timeout: item?.timeout || 10,
      expected: item?.expected.join(", ") || "200",
    },
  });
  async function save(data) {
    if (data.headers) {
      try {
        data.headers = JSON.parse(data.headers);
        if (
          !data.headers ||
          Array.isArray(data.headers) ||
          typeof data.headers !== "object"
        )
          throw Error();
      } catch {
        return set("Enter headers as a JSON object");
      }
    } else delete data.headers;
    try {
      if (item) await api.put("/endpoints/" + item._id, data);
      else await api.post("/endpoints", data);
      done();
    } catch (e) {
      set(message(e));
    }
  }
  return (
    <form onSubmit={handleSubmit(save, () => set(""))}>
      <label>
        Name
        <input
          {...register("name")}
          aria-invalid={!!errors.name}
          placeholder="Payments API"
        />
      </label>
      <label>
        Endpoint URL
        <input
          {...register("url")}
          aria-invalid={!!errors.url}
          placeholder="https://api.example.com/health"
        />
      </label>
      <div className="pair">
        <label>
          Method
          <select {...register("method")}>
            {["GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH", "DELETE"].map(
              (m) => (
                <option key={m}>{m}</option>
              ),
            )}
          </select>
        </label>
        <label>
          Expected codes
          <input {...register("expected")} aria-invalid={!!errors.expected} />
        </label>
        <label>
          Interval (30–86400 s)
          <input
            type="number"
            {...register("interval")}
            aria-invalid={!!errors.interval}
          />
        </label>
        <label>
          Timeout (1–20 s)
          <input
            type="number"
            {...register("timeout")}
            aria-invalid={!!errors.timeout}
          />
        </label>
      </div>
      <label>
        Description
        <input {...register("description")} />
      </label>
      <label>
        Request headers · HTTPS only
        <textarea
          {...register("headers")}
          placeholder='{"Authorization":"Bearer …"}'
        />
      </label>
      <small>
        Use only authorized, repeatable requests. Keep secrets out of URLs.
        Blank retains headers on unchanged URLs. Enter {"{}"} to clear.
      </small>
      {(error || Object.keys(errors).length > 0) && (
        <p role="alert">
          {error ||
            (errors.name
              ? "Enter a name with up to 60 characters."
              : errors.url
                ? "Enter a complete HTTP or HTTPS URL."
                : errors.expected
                  ? "Use comma-separated HTTP codes, such as 200, 204."
                  : errors.description
                    ? "Keep the description under 501 characters."
                    : "Use whole seconds within the displayed limits.")}
        </p>
      )}
      <button className="primary" disabled={isSubmitting}>
        {isSubmitting ? "Saving…" : "Save endpoint"}
      </button>
    </form>
  );
}
