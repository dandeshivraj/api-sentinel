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
    formState: { errors, isSubmitting },
  } = useForm();
  return (
    <main className="center">
      <section>
        <Brand />
        <p className="tagline">Monitor. Detect. Resolve.</p>
        <h1>{join ? "Create account" : "Welcome back"}</h1>
        <form
          noValidate
          onSubmit={handleSubmit(async (data) => {
            set("");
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
              {...register("email", { required: "Enter your email address." })}
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              required
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "auth-email-error" : undefined}
            />
            <FieldError id="auth-email-error">{errors.email?.message}</FieldError>
          </label>
          <label>
            Password
            <input
              {...register("password", {
                required: "Enter your password.",
                minLength: {
                  value: 10,
                  message: "Use at least 10 characters.",
                },
              })}
              type="password"
              autoComplete={join ? "new-password" : "current-password"}
              required
              minLength={10}
              aria-invalid={!!errors.password}
              aria-describedby={
                errors.password ? "auth-password-error" : undefined
              }
              placeholder={
                join ? "At least 10 characters" : "Enter your password"
              }
            />
            <FieldError id="auth-password-error">
              {errors.password?.message}
            </FieldError>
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
  name: z
    .string()
    .trim()
    .min(1, "Enter a name.")
    .max(60, "Use no more than 60 characters."),
  description: z.string().max(500, "Use no more than 500 characters."),
  url: z
    .string()
    .url("Enter a complete URL.")
    .regex(/^https?:\/\//, "Use an HTTP or HTTPS URL."),
  method: z.string(),
  timeout: z.coerce
    .number()
    .int("Use a whole number of seconds.")
    .min(1, "Timeout must be at least 1 second.")
    .max(20, "Timeout cannot exceed 20 seconds."),
  interval: z.coerce
    .number()
    .int("Use a whole number of seconds.")
    .min(30, "Interval must be at least 30 seconds.")
    .max(86400, "Interval cannot exceed 86400 seconds."),
  expected: z
    .string()
    .regex(
      /^[1-5]\d\d(,\s*[1-5]\d\d)*$/,
      "Use comma-separated HTTP codes, such as 200, 204.",
    )
    .transform((s) => s.split(",").map(Number)),
  headers: z.string().optional(),
});
function FieldError({ id, children }) {
  return children ? (
    <small id={id} className="field-error">
      {children}
    </small>
  ) : null;
}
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
    <form noValidate onSubmit={handleSubmit(save, () => set(""))}>
      <label>
        Name
        <input
          {...register("name")}
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? "endpoint-name-error" : undefined}
          placeholder="Payments API"
        />
        <FieldError id="endpoint-name-error">{errors.name?.message}</FieldError>
      </label>
      <label>
        Endpoint URL
        <input
          {...register("url")}
          aria-invalid={!!errors.url}
          aria-describedby={errors.url ? "endpoint-url-error" : undefined}
          placeholder="https://api.example.com/health"
        />
        <FieldError id="endpoint-url-error">{errors.url?.message}</FieldError>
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
          <input
            {...register("expected")}
            aria-invalid={!!errors.expected}
            aria-describedby={
              errors.expected ? "endpoint-expected-error" : undefined
            }
          />
          <FieldError id="endpoint-expected-error">
            {errors.expected?.message}
          </FieldError>
        </label>
        <label>
          Interval (30–86400 s)
          <input
            type="number"
            {...register("interval")}
            aria-invalid={!!errors.interval}
            aria-describedby={
              errors.interval ? "endpoint-interval-error" : undefined
            }
          />
          <FieldError id="endpoint-interval-error">
            {errors.interval?.message}
          </FieldError>
        </label>
        <label>
          Timeout (1–20 s)
          <input
            type="number"
            {...register("timeout")}
            aria-invalid={!!errors.timeout}
            aria-describedby={
              errors.timeout ? "endpoint-timeout-error" : undefined
            }
          />
          <FieldError id="endpoint-timeout-error">
            {errors.timeout?.message}
          </FieldError>
        </label>
      </div>
      <label>
        Description
        <input
          {...register("description")}
          aria-invalid={!!errors.description}
          aria-describedby={
            errors.description ? "endpoint-description-error" : undefined
          }
        />
        <FieldError id="endpoint-description-error">
          {errors.description?.message}
        </FieldError>
      </label>
      <label>
        Request headers · HTTPS only
        <textarea
          {...register("headers")}
          aria-describedby="endpoint-headers-help"
          placeholder='{"Authorization":"Bearer …"}'
        />
      </label>
      <small id="endpoint-headers-help">
        Use only authorized, repeatable requests. Keep secrets out of URLs.
        Blank retains headers on unchanged URLs. Enter {"{}"} to clear.
      </small>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={isSubmitting}>
        {isSubmitting ? "Saving…" : "Save endpoint"}
      </button>
    </form>
  );
}
