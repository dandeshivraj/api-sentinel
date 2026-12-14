import { ShieldCheck, ChevronRight } from "lucide-react";
import { useState } from "react";
import {
  Modal,
  Badge,
  Results,
  date,
  api,
  useData,
  message,
  Empty,
  Wait,
} from "./ui";
function duration(incident) {
  const seconds = Math.max(
    0,
    Math.round(
      (incident.duration ?? Date.now() - Date.parse(incident.started)) / 1000,
    ),
  );
  if (seconds < 60) return seconds + "s";
  if (seconds < 3600)
    return Math.floor(seconds / 60) + "m " + (seconds % 60) + "s";
  return (
    Math.floor(seconds / 3600) + "h " + Math.floor((seconds % 3600) / 60) + "m"
  );
}
export function IncidentDetail({ id, rev, refresh }) {
  const r = useData("/incidents/" + id, rev),
    [error, set] = useState(""),
    [busy, setBusy] = useState(false);
  if (!r.data) return <Wait {...r} onRetry={refresh} />;
  const { incident: i, results } = r.data;
  async function action(verb) {
    set("");
    setBusy(true);
    try {
      await api.patch("/incidents/" + id + "/" + verb);
      refresh();
    } catch (e) {
      set(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h2>{i.title}</h2>
      <p>{i.description}</p>
      <Badge value={i.severity} /> <Badge value={i.state} />
      <p>Duration · {duration(i)}</p>
      {["started", "createdAt", "acknowledged", "resolved"].map(
        (k) =>
          i[k] && (
            <div className="timeline" key={k}>
              <b>{k === "createdAt" ? "Detected" : k}</b>
              <time>{date(i[k])}</time>
            </div>
          ),
      )}
      <footer>
        {i.state === "open" && (
          <button disabled={busy} onClick={() => action("acknowledge")}>
            {busy ? "Working…" : "Acknowledge"}
          </button>
        )}
        {i.ongoing && (
          <button
            className="primary"
            disabled={busy}
            onClick={() => action("resolve")}
          >
            {busy ? "Working…" : "Resolve"}
          </button>
        )}
      </footer>
      {error && <p role="alert">{error}</p>}
      <h3>Latest related checks</h3>
      <Results rows={results} />
    </>
  );
}
export function Incidents({ rev, refresh }) {
  const [filters, set] = useState({}),
    [id, show] = useState(),
    [page, go] = useState(0);
  const r = useData(
    "/incidents?" +
      new URLSearchParams({ ...filters, skip: page * 20, limit: 20 }),
    rev,
  );
  return (
    <>
      <div className="actions">
        {Object.entries({
          state: ["open", "acknowledged", "resolved"],
          severity: ["low", "medium", "high", "critical"],
        }).map(([key, values]) => (
          <select
            aria-label={key}
            key={key}
            onChange={(e) => {
              const next = { ...filters };
              if (e.target.value) next[key] = e.target.value;
              else delete next[key];
              go(0);
              set(next);
            }}
          >
            <option value="">Any {key}</option>
            {values.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ))}
      </div>
      <section className="incidents">
        <header>
          <h2>Incident history</h2>
        </header>
        {!r.data ? (
          <Wait {...r} onRetry={refresh} />
        ) : !r.data.length ? (
          <Empty icon={ShieldCheck} title="No matching incidents">
            {Object.keys(filters).length
              ? "Try a different status or severity."
              : "New incidents appear here after three consecutive failures."}
          </Empty>
        ) : (
          r.data.map((i) => (
            <button
              className="record incident"
              key={i._id}
              onClick={() => show(i._id)}
            >
              <Badge value={i.state} />
              <b>{i.title}</b>
              <Badge value={i.severity} />
              <time>{date(i.started)}</time>
              <span>{duration(i)}</span>
              <ChevronRight />
            </button>
          ))
        )}
      </section>
      {(page > 0 || r.data?.length === 20) && (
        <footer>
          <button disabled={!page} onClick={() => go(page - 1)}>
            Previous
          </button>
          <button disabled={r.data?.length !== 20} onClick={() => go(page + 1)}>
            Next
          </button>
        </footer>
      )}
      {id && (
        <Modal title="Incident timeline" close={() => show()}>
          <IncidentDetail {...{ id, rev, refresh }} />
        </Modal>
      )}
    </>
  );
}
