import axios from "axios";
import { useEffect, useState, useRef } from "react";
import {
  Activity,
  Shield,
  RefreshCw,
  X,
  Radio,
  CircleAlert,
} from "lucide-react";
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  withCredentials: true,
  timeout: 30000,
});
export const message = (e) =>
  e.response?.data?.error || "Connection failed. Try again.";
export const date = (t) =>
  t
    ? new Date(t).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
export const ms = (n) => (n == null ? "—" : Math.round(n) + " ms");
export const pct = (n) => (n == null ? "—" : n.toFixed(2) + "%");
export function useData(path, rev = 0) {
  const [state, set] = useState({});
  useEffect(() => {
    if (!path) return;
    let live = true;
    const controller = new AbortController();
    api
      .get(path, { signal: controller.signal })
      .then(({ data }) => live && set({ path, data }))
      .catch((e) => live && set({ path, error: message(e) }));
    return () => {
      live = false;
      controller.abort();
    };
  }, [path, rev]);
  return state.path === path ? state : {};
}
export function Wait({ error }) {
  return error ? (
    <p role="alert">
      <CircleAlert />
      {error}
    </p>
  ) : (
    <div className="empty" role="status">
      <RefreshCw className="animate-spin" /> Loading…
    </div>
  );
}
export function Brand() {
  return (
    <div className="brand">
      <span>
        <Shield size={33} />
        <Activity size={18} />
      </span>
      <b>API Sentinel</b>
    </div>
  );
}
export function Badge({ value }) {
  return (
    <span className={"badge " + value}>
      <i />
      {value}
    </span>
  );
}
export function Empty({ children, icon: Icon = Radio, title }) {
  return (
    <div className="empty placeholder">
      <Icon />
      {title && <h3>{title}</h3>}
      {children}
    </div>
  );
}
export function Modal({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="overlay"
      aria-label={title}
      onCancel={close}
      onClick={(event) => {
        if (event.target === ref.current) close();
      }}
    >
      <section>
        <header>
          <h2>{title}</h2>
          <button aria-label="Close" className="plain" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}
export function Results({ rows, names }) {
  return rows.length ? (
    <div className="scroll checks">
      <table>
        <thead>
          <tr>
            <th>Checked</th>
            {names && <th>Endpoint</th>}
            <th>Result</th>
            <th>HTTP</th>
            <th>Latency</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r._id}>
              <td>
                <time title={new Date(r.at).toLocaleString()}>
                  {date(r.at)}
                </time>
              </td>
              {names && <td className="service-name">{names[r.endpoint]}</td>}
              <td>
                <Badge value={r.ok ? "passed" : "failed"} /> {r.error}
              </td>
              <td>
                <code>{r.code || "—"}</code>
              </td>
              <td>{ms(r.ms)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty>No checks recorded yet.</Empty>
  );
}
