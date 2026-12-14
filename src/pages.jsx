import { Check, Copy, ExternalLink } from "lucide-react";
import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import {
  api,
  useData,
  message,
  Wait,
  Brand,
  Empty,
  Badge,
  pct,
  date,
} from "./ui";
export function Public() {
  const { slug } = useParams(),
    [rev, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((v) => v + 1), 30000);
    return () => clearInterval(timer);
  }, []);
  const { data, error } = useData("/public/status/" + slug, rev);
  if (!data)
    return (
      <Wait
        error={error}
        onRetry={() => tick((value) => value + 1)}
      />
    );
  const current = ["down", "degraded", "pending", "healthy", "paused"].find(
    (v) => data.services.some((s) => s.status === v),
  );
  return (
    <main className="public">
      <Brand />
      <h1>{data.name}</h1>
      <div className={"summary-banner " + current}>
        <i />
        {data.services.length
          ? data.services.filter((s) => s.status === "healthy").length +
            " of " +
            data.services.length +
            " services healthy"
          : "No services listed"}
        <small>Refreshes every 30 seconds</small>
      </div>
      <section>
        <header>
          <h2>Services</h2>
          <b>{pct(data.uptime)} uptime · 24h</b>
        </header>
        {data.services.map((s, i) => (
          <div className="record" key={i}>
            <b>{s.name}</b>
            <Badge value={s.status} />
          </div>
        ))}
      </section>
      <section>
        <header>
          <h2>Recent incidents</h2>
        </header>
        {!data.incidents.length && <Empty>No incidents recorded.</Empty>}
        {data.incidents.map((s, i) => (
          <div className="record" key={i}>
            <b>{s.name}</b>
            <Badge value={s.state} />
            <time>
              {date(s.started)} — {s.resolved ? date(s.resolved) : "ongoing"}
            </time>
          </div>
        ))}
      </section>
    </main>
  );
}
function CopyAddress({ slug }) {
  const [copied, set] = useState(false);
  const [failed, warn] = useState(false);
  useEffect(() => {
    if (copied) {
      const timer = setTimeout(() => set(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [copied]);
  const address = new URL("/status/" + slug, location.origin).href;
  return (
    <>
      <button
        className="plain"
        title={copied ? "Copied" : "Copy link"}
        aria-label={copied ? "Copied" : "Copy link"}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(address);
            warn(false);
            set(true);
          } catch {
            warn(true);
          }
        }}
      >
        {copied ? <Check /> : <Copy />}
      </button>
      {failed && (
        <input
          aria-label="Public link"
          readOnly
          value={address}
          onFocus={(e) => e.target.select()}
        />
      )}
    </>
  );
}
export function Pages({ items, rev, refresh }) {
  const r = useData("/status-pages?limit=100", rev),
    [item, set] = useState({}),
    [error, warn] = useState("");
  async function save(e) {
    e.preventDefault();
    const form = new FormData(e.target);
    if (!form.getAll("services").length)
      return warn("Choose at least one service to publish.");
    try {
      await api.request({
        method: item._id ? "put" : "post",
        url: "/status-pages" + (item._id ? "/" + item._id : ""),
        data: { name: form.get("name"), services: form.getAll("services") },
      });
      e.target.reset();
      set({});
      warn("");
      refresh();
    } catch (err) {
      warn(message(err));
    }
  }
  return (
    <div className="page-manager">
      <section>
        <h2>{item.name ? "Edit page" : "Create a public page"}</h2>
        <p>
          Publish selected service names, health, combined 24-hour uptime and
          recent incident states and dates. Anyone with the link can view them.
        </p>
        <form key={item._id || "new"} onSubmit={save}>
          <label>
            Page name
            <input
              name="name"
              defaultValue={item.name}
              required
              maxLength={80}
            />
          </label>
          <div className="choices">
            {items.map((s) => (
              <label key={s._id}>
                <input
                  type="checkbox"
                  name="services"
                  value={s._id}
                  defaultChecked={item.services?.includes(s._id)}
                />{" "}
                {s.name}
              </label>
            ))}
          </div>
          {!items.length && <p>Add an endpoint first.</p>}
          {error && <p role="alert">{error}</p>}
          <button disabled={!items.length} className="primary">
            {item.name ? "Update" : "Publish"}
          </button>
          {item.name && (
            <button type="button" onClick={() => set({})}>
              Cancel
            </button>
          )}
        </form>
      </section>
      <section>
        <header>
          <h2>Published pages</h2>
        </header>
        {!r.data ? (
          <Wait {...r} onRetry={refresh} />
        ) : !r.data.length ? (
          <Empty title="No pages published">
            Choose the services you want to share.
          </Empty>
        ) : (
          r.data.map((p) => (
            <div className="record" key={p._id}>
              <a href={"/status/" + p.slug} target="_blank" rel="noreferrer">
                {p.name}
                <ExternalLink />
              </a>
              <CopyAddress slug={p.slug} />
              <button onClick={() => set(p)}>Edit</button>
              <button
                className="danger"
                onClick={async () => {
                  if (confirm("Remove this public page?"))
                    try {
                      await api.delete("/status-pages/" + p._id);
                      set({});
                      refresh();
                    } catch (e) {
                      warn(message(e));
                    }
                }}
              >
                Unpublish
              </button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
