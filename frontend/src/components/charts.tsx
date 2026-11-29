import { useId } from "react";
import { cop, copShort, monthShort } from "../lib/format";

/**
 * Twelve monthly bars with a dashed budget line.
 * Bars within budget get a screentone (dot) fill; over budget is crimson; the current month is cyan.
 */
export function MonthlyBars(props: { totals: number[]; budget: number; currentMonth: number | null }) {
  const W = 640;
  const H = 230;
  const pad = { top: 22, right: 12, bottom: 26, left: 48 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;

  const peak = Math.max(props.budget, ...props.totals, 1);
  const step = niceStep(peak / 4);
  const max = Math.ceil(peak / step) * step;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const y = (v: number) => pad.top + innerH - (v / max) * innerH;
  const slot = innerW / 12;
  const barW = slot * 0.58;
  const toneId = `tone-${useId().replace(/:/g, "")}`;

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Spending per month compared with the monthly budget">
      <defs>
        <pattern id={toneId} width="5" height="5" patternUnits="userSpaceOnUse">
          <rect width="5" height="5" style={{ fill: "var(--panel-raised)" }} />
          <circle cx="2.5" cy="2.5" r="1.35" style={{ fill: "var(--paper)" }} />
        </pattern>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line className="grid-line" x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} />
          <text x={pad.left - 8} y={y(t) + 4} textAnchor="end">{copShort(t)}</text>
        </g>
      ))}
      {props.totals.map((total, i) => {
        const x = pad.left + i * slot + (slot - barW) / 2;
        const cls = i + 1 === props.currentMonth ? "current" : props.budget > 0 && total > props.budget ? "over" : "";
        return (
          <g key={i}>
            {total > 0 && (
              <>
                <rect
                  className={`bar ${cls}`}
                  x={x}
                  y={y(total)}
                  width={barW}
                  height={Math.max(2, y(0) - y(total))}
                  style={cls ? undefined : { fill: `url(#${toneId})` }}
                >
                  <title>{`${monthShort(i + 1)}: ${cop(total)}`}</title>
                </rect>
                <text className="value-label" x={x + barW / 2} y={y(total) - 6} textAnchor="middle">
                  {copShort(total)}
                </text>
              </>
            )}
            <text x={x + barW / 2} y={H - 8} textAnchor="middle">{monthShort(i + 1)}</text>
          </g>
        );
      })}
      {props.budget > 0 && (
        <line className="budget-line" x1={pad.left} x2={W - pad.right} y1={y(props.budget)} y2={y(props.budget)} />
      )}
    </svg>
  );
}

export function MonthlyLegend({ budget, showCurrent }: { budget: number; showCurrent: boolean }) {
  return (
    <div className="legend">
      <span><i className="swatch-tone" />Within budget</span>
      {budget > 0 && <span><i style={{ background: "var(--accent)" }} />Over budget</span>}
      {showCurrent && <span><i style={{ background: "var(--cyan)" }} />This month</span>}
      {budget > 0 && (
        <span>
          <i style={{ background: "none", border: 0, borderTop: "2px dashed var(--paper)", height: 0, width: 18, verticalAlign: 4 }} />
          Budget {copShort(budget)}/month
        </span>
      )}
    </div>
  );
}

function niceStep(raw: number): number {
  const pow = 10 ** Math.floor(Math.log10(Math.max(raw, 1)));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
}

/** Horizontal bars for "share of total" breakdowns. */
export function HBars(props: { rows: { label: string; value: number; color: string }[]; format?: (n: number) => string }) {
  const max = Math.max(...props.rows.map((r) => r.value), 1);
  return (
    <div>
      {props.rows.map((r) => (
        <div className="hbar" key={r.label}>
          <span className="hbar-label" title={r.label}>{r.label}</span>
          <div className="hbar-track">
            <div className="hbar-fill" style={{ width: `${(r.value / max) * 100}%`, ["--hbar" as string]: r.color }} />
          </div>
          <span className="hbar-value">{(props.format ?? cop)(r.value)}</span>
        </div>
      ))}
    </div>
  );
}
