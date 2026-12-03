import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { revenueReport, shiftDate, type Reservation } from "./model";
import { Field, Panel, control, money } from "./ui";

export function Metrics({ items }: { items: { label: string; value: string; detail?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map(({ label, value, detail }) => (
        <div
          key={label}
          className="min-w-0 rounded-xl border border-white/10 bg-neutral-900 p-3 sm:p-5"
        >
          <dt className="text-xs font-medium text-neutral-300 sm:text-sm">{label}</dt>
          <dd className="mt-2 break-words text-xl font-semibold tabular-nums text-gold-light sm:text-3xl">
            {value}
          </dd>
          {detail && <dd className="mt-1 text-xs text-neutral-400">{detail}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function RevenueReports({
  reservations,
  today,
}: {
  reservations: Reservation[];
  today: string;
}) {
  const [from, setFrom] = useState(shiftDate(today, -6));
  const [to, setTo] = useState(shiftDate(today, 7));
  const validRange = from && to && from <= to;
  const report = revenueReport(reservations, from, to);

  return (
    <div className="space-y-4">
      <Panel title="Reporting period">
        <div className="grid max-w-md grid-cols-2 gap-3">
          <Field label="From">
            <input
              className={control}
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </Field>
          <Field label="Through">
            <input
              className={control}
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </Field>
        </div>
        <p className="mt-3 text-xs text-neutral-400">
          Grouped by arrival date. Cancelled reservations are excluded.
        </p>
        {!validRange && (
          <p role="alert" className="mt-2 text-sm text-red-300">
            Choose a start date on or before the end date.
          </p>
        )}
      </Panel>
      {validRange && (
        <>
          <Metrics
            items={[
              { label: "Booked value", value: money(report.booked) },
              { label: "Collected", value: money(report.collected) },
              { label: "Outstanding", value: money(report.outstanding) },
            ]}
          />
          <Panel title="Revenue by arrival date">
            {report.days.length ? (
              <>
                <div className="h-72 min-w-0" aria-hidden="true">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart data={report.days} margin={{ top: 12, right: 5, bottom: 0, left: 0 }}>
                      <CartesianGrid vertical={false} stroke="#383838" />
                      <XAxis
                        dataKey="date"
                        tickFormatter={(date: string) => date.slice(5)}
                        tick={{ fill: "#aaa", fontSize: 11 }}
                      />
                      <YAxis
                        width={62}
                        tickFormatter={money}
                        tick={{ fill: "#aaa", fontSize: 11 }}
                      />
                      <Tooltip
                        formatter={(value: number) => money(value)}
                        contentStyle={{ background: "#171717", borderColor: "#555" }}
                        cursor={{ fill: "#ffffff0d" }}
                      />
                      <Legend />
                      <Bar
                        dataKey="booked"
                        name="Booked value"
                        fill="#d9b859"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="collected"
                        name="Collected"
                        fill="#8eb69e"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <details className="mt-3 rounded-md border border-white/10 p-3 text-sm">
                  <summary className="cursor-pointer font-medium">Daily totals</summary>
                  <table className="mt-2 w-full text-left text-xs tabular-nums sm:text-sm">
                    <thead>
                      <tr>
                        <th scope="col" className="py-2">
                          Arrival
                        </th>
                        <th scope="col">Booked</th>
                        <th scope="col">Collected</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.days.map((day) => (
                        <tr key={day.date} className="border-t border-white/10">
                          <td className="py-2">{day.date}</td>
                          <td>{money(day.booked)}</td>
                          <td>{money(day.collected)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              </>
            ) : (
              <p className="text-sm text-neutral-400">
                There are no reservations in this reporting period.
              </p>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
