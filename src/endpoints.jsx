import { useSearchParams } from "react-router-dom";
import { useState } from "react";
import {
  ChevronRight,
  Search,
  Server,
  Play,
  Pause,
  Pencil,
  Trash2,
  RotateCw,
} from "lucide-react";
import {
  Badge,
  date,
  ms,
  Results,
  Wait,
  api,
  message,
  useData,
  Empty,
} from "./ui";
export function EndpointList({ items, open }) {
  const [params, set] = useSearchParams();
  const [query, search] = useState("");
  const status = params.get("status") || "";
  const filtered = items.filter(
    (item) =>
      (!status || (item.active ? item.status : "paused") === status) &&
      [item.name, item.url, item.method]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function change(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    set(next, { replace: true });
  }
  return (
    <section>
      <header className="filters">
        <label className="search">
          <Search />
          <input
            type="search"
            aria-label="Search endpoints"
            placeholder="Search name, URL or method"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Health status"
          value={status}
          onChange={(e) => change("status", e.target.value)}
        >
          <option value="">All statuses</option>
          {["healthy", "degraded", "down", "paused", "pending"].map((v) => (
            <option key={v} value={v}>
              {v.charAt(0).toUpperCase() + v.slice(1)}
            </option>
          ))}
        </select>
      </header>
      {filtered.length || (!query && !status) ? (
        <Services items={filtered} open={open} />
      ) : (
        <Empty title="No matching endpoints" icon={Search}>
          <button
            className="link"
            onClick={() => {
              search("");
              set({});
            }}
          >
            Clear filters
          </button>
        </Empty>
      )}
    </section>
  );
}
export function Services({ items, open }) {
  return items.length ? (
    <div className="scroll services">
      <table>
        <thead>
          <tr>
            <th>Endpoint</th>
            <th>Status</th>
            <th>Response time</th>
            <th>Recent checks</th>
            <th>Last checked</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
            <tr key={e._id}>
              <td>
                <button
                  type="button"
                  className="plain"
                  aria-label={"Open endpoint " + e.name}
                  onClick={() => open(e._id)}
                >
                  <small className={"method " + e.method}>{e.method}</small>
                  <span className="service-name" title={e.name}>
                    {e.name}
                  </span>
                </button>
              </td>
              <td>
                <Badge value={e.active ? e.status : "paused"} />
              </td>
              <td>{ms(e.ms)}</td>
              <td>
                <div
                  className="bars"
                  role="img"
                  aria-label={
                    e.history?.length ? e.history.join(", ") : "No history"
                  }
                  title={
                    e.history?.length
                      ? e.history.length +
                        " checks, oldest to newest · " +
                        e.history.filter((v) => v === "down").length +
                        " failed"
                      : "No recent checks"
                  }
                >
                  {e.history?.length
                    ? e.history.map((v, i) => (
                        <b
                          key={i}
                          className={v}
                          title={
                            v === "down"
                              ? "Failed"
                              : v === "degraded"
                                ? "Slow"
                                : "Passed"
                          }
                        />
                      ))
                    : "—"}
                </div>
              </td>
              <td>{date(e.lastChecked)}</td>
              <td>
                <ChevronRight />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty icon={Server} title="No endpoints yet">
      Add a public API to start tracking uptime and response time.
    </Empty>
  );
}
export function Detail({ item: e, edit, done, rev }) {
  const [page, set] = useState(0),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const result = useData(
    "/monitoring/results/" + e._id + "?limit=20&skip=" + page * 20,
    rev,
  );
  async function act(action) {
    if (
      action === "delete" &&
      !confirm("Delete this endpoint and its check and incident history?")
    )
      return;
    wait(true);
    warn("");
    try {
      await api.request({
        url: "/endpoints/" + e._id + (action === "delete" ? "" : "/" + action),
        method:
          action === "delete"
            ? "delete"
            : action === "check"
              ? "post"
              : "patch",
      });
      done(action === "delete");
    } catch (err) {
      warn(message(err));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="request">
        <small className={"method " + e.method}>{e.method}</small>
        <code>{e.url}</code>
      </div>
      {e.description && <p>{e.description}</p>}
      <Badge value={e.active ? e.status : "paused"} />
      <p>
        Every {e.interval}s · Timeout {e.timeout}s · Expected{" "}
        {e.expected.join(", ")}
        <br />
        Created {date(e.createdAt)} · Last check {date(e.lastChecked)}
      </p>
      <div className="flex gap-2 flex-wrap">
        <button
          className="primary"
          disabled={!e.active || busy}
          onClick={() => act("check")}
        >
          <RotateCw className={busy ? "animate-spin" : ""} />
          {busy ? "Working…" : "Check now"}
        </button>
        <button
          disabled={busy}
          onClick={() => act(e.active ? "pause" : "resume")}
        >
          {e.active ? (
            <>
              <Pause />
              Pause
            </>
          ) : (
            <>
              <Play />
              Resume
            </>
          )}
        </button>
        <button disabled={busy} onClick={edit}>
          <Pencil />
          Edit
        </button>
        <button
          className="danger"
          title="Delete endpoint"
          aria-label="Delete endpoint"
          disabled={busy}
          onClick={() => act("delete")}
        >
          <Trash2 />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <h3>Check history</h3>
      {result.data ? (
        <Results rows={result.data} />
      ) : (
        <Wait {...result} onRetry={() => done(false)} />
      )}
      {(page > 0 || result.data?.length === 20) && (
        <footer>
          <button disabled={!page} onClick={() => set(page - 1)}>
            Previous
          </button>
          <button
            disabled={result.data?.length !== 20}
            onClick={() => set(page + 1)}
          >
            Next
          </button>
        </footer>
      )}
    </>
  );
}
