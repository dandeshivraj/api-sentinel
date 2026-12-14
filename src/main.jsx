import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  useLocation,
  Link,
} from "react-router-dom";
import { io } from "socket.io-client";
import {
  LayoutDashboard,
  Server,
  ChartNoAxesCombined,
  TriangleAlert,
  Globe,
  Plus,
  LogOut,
  Menu,
  ArrowRight,
  CalendarDays,
  PanelLeft,
  ChevronRight,
  RefreshCw,
  X,
} from "lucide-react";
import { Brand, Empty, Wait, useData, api, Modal, message } from "./ui";
import { Auth, EndpointForm } from "./forms";
import { Detail, Services, EndpointList } from "./endpoints";
import {
  Metrics,
  Performance,
  Trend,
  Distribution,
  Analytics,
  ActivityLog,
} from "./charts";
import { Incidents } from "./incidents";
import { Pages, Public } from "./pages";
import "@fontsource-variable/inter/index.css";
import "./style.css";
const nav = [
  ["/", "Dashboard", LayoutDashboard],
  ["/endpoints", "Endpoints", Server],
  ["/incidents", "Incidents", TriangleAlert],
  ["/analytics", "Analytics", ChartNoAxesCombined],
  ["/pages", "Status pages", Globe],
];
function Workspace({ user, exit }) {
  const { pathname } = useLocation();
  const title = nav.find(([p]) => p === pathname)?.[1] || "Dashboard";
  const [rev, tick] = useState(0),
    [days, range] = useState("1"),
    [modal, show] = useState(),
    [menu, toggle] = useState(false),
    [live, status] = useState(false),
    [error, warn] = useState("");
  const [collapsed, collapse] = useState(false);
  useEffect(() => {
    document.title = title + " · API Sentinel";
    window.scrollTo(0, 0);
    toggle(false);
    show();
  }, [title]);
  useEffect(() => {
    if (!menu) return;
    const escape = (e) => {
      if (e.key === "Escape") toggle(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [menu]);
  const refresh = () => tick((v) => v + 1);
  const inventory = {
    "/endpoints": "endpoints",
    "/pages": "pages",
    "/incidents": "incidents",
  }[pathname];
  const r = useData(
    inventory
      ? "/dashboard/inventory?view=" + inventory
      : "/dashboard/overview?days=" + days,
    rev,
  );
  useEffect(() => {
    const socket = io(new URL(api.defaults.baseURL, location.href).origin, {
      withCredentials: true,
    });
    let timer;
    socket.on("connect", () => {
      status(true);
      refresh();
    });
    socket.on("disconnect", () => status(false));
    socket.on("refresh", () => {
      timer ??= setTimeout(() => {
        timer = null;
        refresh();
      }, 600);
    });
    const poll = setInterval(() => {
      if (!socket.connected) refresh();
    }, 30000);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      socket.disconnect();
    };
  }, []);
  const data = r.data,
    items = data?.items || [],
    selected = items.find((e) => e._id === modal?.id);
  const names = Object.fromEntries(items.map((e) => [e._id, e.name]));
  const open = (id) => show({ id });
  const dash = title === "Dashboard",
    analysis = title === "Analytics";
  return (
    <div
      className={
        "shell " + (menu ? "expanded" : "") + (collapsed ? " collapsed" : "")
      }
    >
      {menu && (
        <button
          className="scrim"
          aria-label="Dismiss navigation"
          onClick={() => toggle(false)}
        />
      )}
      <aside id="navigation">
        <Brand />
        <small>Monitoring</small>
        <nav>
          {nav.map(([path, label, Icon]) => (
            <NavLink
              key={path}
              to={path}
              title={label}
              aria-label={label}
              onClick={() => toggle(false)}
            >
              <Icon />
              <span>{label}</span>
              {label === "Incidents" && !!data?.active && (
                <em>{data.active}</em>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="account">
          <b>{user.email.slice(0, 2).toUpperCase()}</b>
          <div title={user.email}>
            <span>{user.email}</span>
            <small>{user.demo ? "Demo account" : "Personal workspace"}</small>
          </div>
          <button
            className="plain"
            aria-label="Sign out"
            onClick={async () => {
              try {
                await api.post("/auth/logout");
                exit(null);
              } catch (e) {
                warn(message(e));
              }
            }}
          >
            <LogOut />
          </button>
        </div>
      </aside>
      <div className="content">
        <div className="top">
          <button
            className="mobile"
            aria-label="Navigation"
            aria-controls="navigation"
            aria-expanded={menu}
            onClick={() => toggle(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
          <button
            className="desktop plain"
            aria-label="Toggle sidebar"
            aria-expanded={!collapsed}
            aria-controls="navigation"
            onClick={() => collapse(!collapsed)}
          >
            <PanelLeft />
          </button>
          <span>Workspace</span>
          <ChevronRight /> <b>{title}</b>
          <div className="grow" />
          {user.demo && (
            <small title="Register a new account to monitor live endpoints">
              Read-only demo
            </small>
          )}
          <span
            className={live ? "live" : "polling"}
            title={
              live ? "Connected to live updates" : "Refreshing every 30 seconds"
            }
          >
            <i />
            {live ? "Live" : "Polling"}
          </span>
          <button
            className="plain refresh"
            aria-label="Refresh data"
            title="Refresh data"
            onClick={refresh}
          >
            <RefreshCw key={rev} />
          </button>
        </div>
        <main>
          <header>
            <h1>{dash ? "Monitoring overview" : title}</h1>
            <div className="actions">
              {(dash || analysis) && (
                <label className="period">
                  <CalendarDays />
                  <select
                    aria-label="Period"
                    value={days}
                    onChange={(e) => range(e.target.value)}
                  >
                    <option value="1">Last 24 hours</option>
                    <option value="7">Last 7 days</option>
                    <option value="30">Last 30 days</option>
                  </select>
                </label>
              )}
              {((dash && !!items.length) || title === "Endpoints") && (
                <button
                  className="primary"
                  onClick={() => show({ form: true })}
                >
                  <Plus />
                  Add endpoint
                </button>
              )}
            </div>
          </header>
          {error && <p role="alert">{error}</p>}
          {!data ? (
            <Wait {...r} onRetry={refresh} />
          ) : dash && !items.length ? (
            <section className="onboarding">
              <Empty title="Monitor your first endpoint" icon={Server}>
                <p>
                  Add a public health URL to track availability and response
                  time. Three consecutive failures will open an incident.
                </p>
                <button
                  className="primary"
                  onClick={() => show({ form: true })}
                >
                  <Plus />
                  Add endpoint
                </button>
              </Empty>
            </section>
          ) : dash ? (
            <>
              <Metrics data={data} />
              <div className="charts">
                <Performance data={data} days={days} />
                <Distribution items={items} />
              </div>
              <section>
                <header>
                  <h2>Monitored endpoints</h2>
                  <Link to="/endpoints">
                    View all <ArrowRight />
                  </Link>
                </header>
                <Services items={items.slice(0, 5)} open={open} />
              </section>
              <div className="charts activity-grid">
                <ActivityLog {...{ rev, names, refresh }} />
                <Trend
                  rows={data.events}
                  days={days}
                  label="Incidents started"
                  field="count"
                  color="#ff7082"
                />
              </div>
            </>
          ) : analysis ? (
            <Analytics {...{ data, days, names }} />
          ) : title === "Endpoints" ? (
            <EndpointList {...{ items, open }} />
          ) : title === "Incidents" ? (
            <Incidents {...{ rev, refresh }} />
          ) : (
            <Pages {...{ items, rev, refresh }} />
          )}
          {modal && (modal.form || selected) && (
            <Modal
              title={
                modal.form
                  ? selected
                    ? "Edit endpoint"
                    : "Add endpoint"
                  : selected.name
              }
              close={() => show()}
            >
              {user.demo && (
                <div className="demo-note">
                  Read-only demo. Sign out and register to make changes.
                </div>
              )}
              {modal.form ? (
                <EndpointForm
                  item={selected}
                  done={() => {
                    show();
                    refresh();
                  }}
                />
              ) : (
                <Detail
                  item={selected}
                  rev={rev}
                  edit={() => show({ ...modal, form: true })}
                  done={(deleted) => {
                    if (deleted) show();
                    refresh();
                  }}
                />
              )}
            </Modal>
          )}
        </main>
      </div>
    </div>
  );
}
function Private() {
  const [user, set] = useState(),
    [retry, retryAuth] = useState(0),
    [error, warn] = useState("");
  useEffect(() => {
    const interceptor = api.interceptors.response.use(
      (r) => r,
      (e) => {
        if (e.response?.status === 401) set(null);
        return Promise.reject(e);
      },
    );
    api
      .get("/auth/me")
      .then((r) => set(r.data))
      .catch((e) => {
        if (e.response?.status !== 401) warn(message(e));
      });
    return () => api.interceptors.response.eject(interceptor);
  }, [retry]);
  return user === undefined ? (
    <Wait
      error={error}
      onRetry={() => {
        warn("");
        retryAuth((value) => value + 1);
      }}
    />
  ) : user ? (
    <Workspace user={user} exit={set} />
  ) : (
    <Auth signed={set} />
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <Routes>
      <Route path="/status/:slug" element={<Public />} />
      <Route path="*" element={<Private />} />
    </Routes>
  </BrowserRouter>,
);
