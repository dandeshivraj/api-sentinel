import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ReferenceLine,
  AreaChart,
  Area,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  PieChart,
  Pie,
  BarChart,
  Bar,
} from "recharts";
import {
  Activity,
  ArrowUpRight,
  ShieldCheck,
  Timer,
  Server,
  TriangleAlert,
  CheckCircle,
  XCircle,
  ArrowDown,
  ArrowUp,
} from "lucide-react";
import { Badge, pct, ms, date, Empty, Results, Wait, useData } from "./ui";
const colors = {
  healthy: "#35d6aa",
  degraded: "#ffbc54",
  down: "#ff657c",
  pending: "#77869a",
  paused: "#515f77",
};
const tip = {
  contentStyle: {
    background: "#152337",
    border: "1px solid #304055",
    borderRadius: 8,
  },

  cursor: { stroke: "#43536a", fill: "#1a2738" },
};
export function Performance({ data, days }) {
  const [metric, select] = useState("avg");
  return (
    <Trend
      rows={data.trend}
      days={days}
      field={metric}
      label="Performance"
      color={metric === "avg" ? "#55ddc4" : "#a59afc"}
      controls={
        <div className="tabs" role="group" aria-label="Chart metric">
          {Object.entries({ avg: "Response time", uptime: "Uptime" }).map(
            ([field, name]) => (
              <button
                key={field}
                aria-pressed={metric === field}
                onClick={() => select(field)}
              >
                {name}
              </button>
            ),
          )}
        </div>
      }
    />
  );
}
export function Trend({
  controls,
  rows,
  field = "avg",
  days = 1,
  color = "#36dfb2",
  label = "Response time",
}) {
  const format = (t) =>
    new Date(t).toLocaleString(
      undefined,
      +days === 1
        ? { hour: "2-digit", minute: "2-digit", hour12: false }
        : { month: "short", day: "numeric" },
    );
  const unit = field === "avg" ? " ms" : field === "uptime" ? "%" : "";
  const count = field === "count";
  const hours = +days === 1 ? 1 : +days === 7 ? 6 : 24;
  const series = [];
  const byTime = new Map(rows.map((r) => [Date.parse(r._id), r]));
  const hasMeasurements =
    count || rows.some((row) => Number.isFinite(row[field]));
  if (rows.length) {
    const step = hours * 3600000;
    const last = Math.max(Date.now(), Date.parse(rows.at(-1)._id));
    const start = Math.floor((last - days * 86400000) / step) * step;
    for (let t = start; t <= last; t += step) {
      series.push(
        byTime.get(t) || {
          _id: new Date(t).toISOString(),
          [field]: count ? 0 : null,
        },
      );
    }
  }
  const max = Math.max(0, ...rows.map((row) => row[field]));
  const min = Math.min(100, ...rows.map((row) => row[field]));
  const Chart = field === "count" ? BarChart : AreaChart;
  return (
    <section className="trend">
      <header>
        <h2>{label}</h2>
        {controls || (
          <small>
            {hours === 1 ? "Hourly" : hours === 6 ? "Every 6 hours" : "Daily"}
          </small>
        )}
      </header>
      {!rows.length || !hasMeasurements ? (
        count ? (
          <Empty icon={ShieldCheck} title="No new incidents">
            No incidents started in this period.
          </Empty>
        ) : (
          <Empty title="No measurements yet">
            Check an endpoint or choose a wider time range.
          </Empty>
        )
      ) : (
        <ResponsiveContainer width="100%" height={210} minWidth={0}>
          <Chart
            data={series}
            margin={{ left: -5, right: 12, top: 10 }}
            accessibilityLayer
          >
            <defs>
              <linearGradient id={field} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity=".32" />
                <stop offset="100%" stopColor={color} stopOpacity="0" />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="#273245"
              strokeDasharray="4 4"
            />
            <XAxis
              tick={{ fill: "#9cadc4", fontSize: 11 }}
              dataKey="_id"
              tickFormatter={format}
              minTickGap={36}
              interval="preserveStartEnd"
              tickMargin={10}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: "#9cadc4", fontSize: 11 }}
              allowDecimals={false}
              width={count ? 32 : 66}
              tickCount={count ? Math.min(max + 1, 5) : 5}
              axisLine={false}
              tickLine={false}
              unit={unit}
              domain={
                field === "uptime"
                  ? [Math.max(0, Math.floor(min / 5) * 5 - 5), 100]
                  : count
                    ? [0, max]
                    : [0, "auto"]
              }
            />
            {!count && field === "uptime" && (
              <ReferenceLine y={100} stroke="#43435b" strokeDasharray="4 4" />
            )}
            <Tooltip
              {...tip}
              labelFormatter={(t) => date(t) + " · " + hours + "h"}
              formatter={(n) => {
                const value = Number(n);
                return [
                  count
                    ? value.toLocaleString() + " incidents"
                    : value.toFixed(2) + unit,
                  count ? label : field === "avg" ? "Avg. response" : "Uptime",
                ];
              }}
            />
            {field === "count" ? (
              <Bar
                isAnimationActive={false}
                dataKey={field}
                fill={color}
                maxBarSize={22}
                radius={[4, 4, 0, 0]}
              />
            ) : (
              <Area
                type="monotone"
                dataKey={field}
                stroke={color}
                strokeWidth={2.4}
                dot={({ cx, cy, index }) =>
                  cy != null &&
                  (index === series.length - 1 ||
                    (series[index + 1]?.[field] == null &&
                      series[index - 1]?.[field] == null)) ? (
                    <circle
                      key={index}
                      cx={cx}
                      cy={cy}
                      r={4}
                      fill={color}
                      stroke="#111926"
                      strokeWidth={2}
                    />
                  ) : (
                    <g key={index} />
                  )
                }
                fill={"url(#" + field + ")"}
                isAnimationActive={false}
              />
            )}
          </Chart>
        </ResponsiveContainer>
      )}
    </section>
  );
}
export function Distribution({ items }) {
  const data = Object.entries(colors)
    .map(([name, fill]) => ({
      name,
      fill,
      value: items.filter((e) => (e.active ? e.status : "paused") === name)
        .length,
    }))
    .filter((d, i) => i < 3 || d.value);
  return (
    <section>
      <header>
        <h2>Endpoint health</h2>
      </header>
      <div className="distribution">
        <div className="donut">
          <PieChart width={164} height={164}>
            <Pie
              data={items.length ? data : [{ value: 1, fill: "#253246" }]}
              dataKey="value"
              innerRadius={61}
              cornerRadius={3}
              outerRadius={79}
              stroke="none"
              paddingAngle={2}
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
            />
          </PieChart>
          <div>
            <strong>{items.length}</strong>Endpoints
          </div>
        </div>
        <div className="grow">
          {data.map((d) => (
            <Link
              className="row"
              key={d.name}
              to={"/endpoints?status=" + d.name}
              title={"View " + d.name + " endpoints"}
            >
              <Badge value={d.name} />
              <b>{d.value}</b>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
function Sparkline({ values }) {
  const low = Math.min(...values),
    spread = Math.max(...values) - low;
  const points = values
    .map((v, i) =>
      [
        (i * 100) / (values.length - 1),
        spread ? 30 - (26 * (v - low)) / spread : 17,
      ].join(","),
    )
    .join(" ");
  return (
    <svg viewBox="0 0 100 34" className="spark" aria-hidden="true">
      <polyline
        fill="none"
        points={points}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export function Metrics({ data, analytics = false }) {
  const { summary: s, items, active } = data;
  const monitoring = items.filter((e) => e.active).length;
  const list = analytics
    ? [
        [Timer, "Average", ms(s.avg)],
        [ArrowDown, "Minimum", ms(s.min)],
        [ArrowUp, "Maximum", ms(s.max)],
        [Activity, "Uptime", pct(s.uptime)],
        [CheckCircle, "Successful", (s.passed || 0).toLocaleString()],
        [XCircle, "Failed", (s.failed || 0).toLocaleString()],
      ]
    : [
        [
          Server,
          "Total endpoints",
          items.length,
          monitoring + " active · " + (items.length - monitoring) + " paused",
        ],
        [
          Activity,
          "Overall uptime",
          pct(s.uptime),
          (s.total || 0).toLocaleString() + " checks",
          "uptime",
        ],
        [
          Timer,
          "Avg. response",
          ms(s.avg),
          s.max == null ? "Awaiting checks" : "Peak " + ms(s.max),
          "avg",
        ],
        [
          TriangleAlert,
          "Active incidents",
          active,
          active ? "Review incidents" : "No active incidents",
        ],
      ];
  return (
    <div className={"metrics " + (analytics ? "six" : "")}>
      {list.map(([Icon, title, value, detail, field]) => (
        <section
          key={title}
          className={title === "Active incidents" && active ? "attention" : ""}
        >
          <span>
            <Icon />
            {title}
          </span>
          <strong>{value}</strong>
          {detail &&
            (title === "Active incidents" && active ? (
              <Link to="/incidents">
                {detail}
                <ArrowUpRight />
              </Link>
            ) : (
              <small>{detail}</small>
            ))}
          {field && data.trend?.length > 1 && (
            <Sparkline values={data.trend.map((t) => t[field])} />
          )}
        </section>
      ))}
    </div>
  );
}
export function Analytics({ data, days, names }) {
  return (
    <>
      <Metrics data={data} analytics />
      <p className="explanation">
        Uptime uses {(data.summary.total || 0).toLocaleString()} recorded
        checks. Unmeasured periods are excluded.
      </p>
      <div className="pair">
        <Trend rows={data.trend} days={days} />
        <Trend
          rows={data.trend}
          field="uptime"
          label="Uptime"
          color="#839cff"
          days={days}
        />
      </div>
      <section>
        <header>
          <h2>Endpoint comparison</h2>
        </header>
        {data.comparison.length ? (
          <div className="scroll comparison">
            <table>
              <thead>
                <tr>
                  {[
                    "Endpoint",
                    "Uptime",
                    "Average",
                    "Min",
                    "Max",
                    "Passed",
                    "Failed",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.comparison.map((c) => (
                  <tr key={c._id}>
                    <td className="service-name">{names[c._id]}</td>
                    <td>{pct(c.uptime)}</td>
                    <td>{ms(c.avg)}</td>
                    <td>{ms(c.min)}</td>
                    <td>{ms(c.max)}</td>
                    <td>{c.passed}</td>
                    <td>{c.failed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>Waiting for the first check.</Empty>
        )}
      </section>
    </>
  );
}
export function ActivityLog({ rev, names, refresh }) {
  const r = useData("/dashboard/activity?limit=8", rev);
  return (
    <section className="activity">
      <header>
        <h2>Recent activity</h2>
      </header>
      {r.data ? (
        <Results rows={r.data} names={names} />
      ) : (
        <Wait {...r} onRetry={refresh} />
      )}
    </section>
  );
}
