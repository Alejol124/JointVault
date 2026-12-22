import { useState } from "react";
import { Link } from "react-router";
import { figuresApi } from "../api/figures";
import { isPending } from "../api/source";
import { FigureArt, artName } from "../components/figures";
import { AsyncView, EmptyState, EnumBadge, PageHeader, Panel, Progress } from "../components/ui";
import { useAsync } from "../hooks/useAsync";
import { useToast } from "../hooks/useToast";
import { ACQUISITION_STATUS, COMMERCIAL_STATUS, PRIORITY, UPCOMING_STATES } from "../lib/enums";
import { characterNames, cop, monthShort } from "../lib/format";
import type { FigureSummary } from "../types/domain";

export function Releases() {
  const state = useAsync(() => figuresApi.list({ sort: "release" }), []);

  return (
    <>
      <PageHeader
        kicker="予定"
        title="Releases & wishlist"
        subtitle="What's coming to stores, and the order you plan to buy it in."
        actions={<Link to="/figures/new" className="btn btn-primary">Add figure</Link>}
      />
      <AsyncView state={state} label="Loading releases">
        {(figures) => (
          <>
            <Calendar figures={figures} />
            <BuyingQueue figures={figures} reload={state.reload} />
          </>
        )}
      </AsyncView>
    </>
  );
}

function Calendar({ figures }: { figures: FigureSummary[] }) {
  // Month 13 = "year known, month unknown", so it sorts after that year's months; no year goes last
  const sortKey = (f: FigureSummary) => (f.release_year ? f.release_year * 100 + (f.release_month ?? 13) : 999999);
  const upcoming = figures
    .filter((f) => UPCOMING_STATES.includes(f.commercial_status))
    .sort((a, b) => sortKey(a) - sortKey(b) || a.name.localeCompare(b.name));

  return (
    <Panel title="Release calendar" jp="発売カレンダー" tone="cyan">
      {upcoming.length === 0 ? (
        <EmptyState
          face="予"
          actions={<Link to="/figures/new" className="btn btn-sm btn-primary">Add figure</Link>}
        >
          No releases on your radar. Figures marked Announced, Pre-order open or Releasing soon show up here with a countdown.
        </EmptyState>
      ) : (
        <div className="release-grid">
          {upcoming.map((f) => (
            <ReleaseCard key={f.id} figure={f} />
          ))}
        </div>
      )}
    </Panel>
  );
}

/** Paper stamp with the release month, like the date box on a manga volume. */
function DateStamp({ year, month }: { year: number | null; month: number | null }) {
  return (
    <span className={`release-date ${year ? "" : "tba"}`}>
      {!year ? (
        <b>TBA</b>
      ) : !month ? (
        <>
          <b>{year}</b>
          <span>Month TBA</span>
        </>
      ) : (
        <>
          <b>{monthShort(month)}</b>
          <span>{year}</span>
        </>
      )}
    </span>
  );
}

/** "This month", "Next month", "In 4 months"... or null when the month is unknown or already passed. */
function countdown(year: number | null, month: number | null): string | null {
  if (!year || !month) return null;
  const now = new Date();
  const diff = (year - now.getFullYear()) * 12 + (month - (now.getMonth() + 1));
  if (diff < 0) return null;
  if (diff === 0) return "This month";
  if (diff === 1) return "Next month";
  return `In ${diff} months`;
}

/** Big picture of an upcoming figure, so the next buys stay in sight. */
function ReleaseCard({ figure: f }: { figure: FigureSummary }) {
  const when = countdown(f.release_year, f.release_month);
  const wanted = f.acquisition_status === "Deseada" || f.acquisition_status === "Reservada";
  const trackSavings = !isPending("finances");
  return (
    <Link to={`/figures/${f.id}`} className="release-card">
      <div className="release-art">
        <FigureArt url={f.primary_photo_url} name={f.name} characterName={artName(f)} franchiseId={f.franchise_id} seed={f.id} />
        <span className="release-flag">
          <EnumBadge options={COMMERCIAL_STATUS} value={f.commercial_status} />
        </span>
        <DateStamp year={f.release_year} month={f.release_month} />
        {when && <span className="release-when">{when}</span>}
      </div>
      <div className="release-body">
        <span className="figure-name">{f.name}</span>
        <span className="figure-meta">{characterNames(f.characters)} · {f.franchise_name}</span>
        <div className="row-between" style={{ gap: 6 }}>
          <span className="price">{f.estimated_price !== null ? cop(f.estimated_price) : "No price yet"}</span>
          <EnumBadge options={ACQUISITION_STATUS} value={f.acquisition_status} />
        </div>
        {wanted && trackSavings && f.estimated_price !== null && (
          <>
            <Progress value={f.total_saved} max={f.estimated_price} label={`Savings for ${f.name}`} />
            <span className="figure-meta">{cop(f.total_saved)} saved</span>
          </>
        )}
      </div>
    </Link>
  );
}

function BuyingQueue({ figures, reload }: { figures: FigureSummary[]; reload: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const queue = figures
    .filter((f) => f.acquisition_status === "Deseada" || f.acquisition_status === "Reservada")
    .sort((a, b) => (a.purchase_order ?? 999) - (b.purchase_order ?? 999) || a.name.localeCompare(b.name));

  const total = queue.reduce((s, f) => s + Math.max(0, (f.estimated_price ?? 0) - f.total_saved), 0);
  const trackSavings = !isPending("finances");

  /** Moves one figure and renumbers the queue 1..n, saving only the rows that changed. */
  async function move(index: number, delta: -1 | 1) {
    const next = [...queue];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item!);
    setBusy(true);
    try {
      await Promise.all(
        next.map((f, i) => (f.purchase_order === i + 1 ? null : figuresApi.update(f.id, { purchase_order: i + 1 }))),
      );
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Buying queue" jp="買う順番" tone="red">
      {queue.length === 0 ? (
        <EmptyState face="買">Nothing on your wishlist. Mark figures as Wanted or Pre-ordered and line them up in the order you'll buy them.</EmptyState>
      ) : (
        <div className="stack">
          <div className="list queue-grid">
            {queue.map((f, i) => (
              <div className="list-item" key={f.id} style={{ alignItems: "flex-start" }}>
                <span className="result-count" style={{ minWidth: 28, color: "var(--accent)" }}>#{i + 1}</span>
                <div className="list-main" style={{ gap: 6 }}>
                  <Link to={`/figures/${f.id}`} className="list-title">{f.name}</Link>
                  <div className="badges">
                    <EnumBadge options={ACQUISITION_STATUS} value={f.acquisition_status} />
                    <EnumBadge options={PRIORITY} value={f.purchase_priority} />
                  </div>
                  {f.estimated_price !== null && !trackSavings ? (
                    <span className="list-sub">Estimated {cop(f.estimated_price)}</span>
                  ) : f.estimated_price !== null ? (
                    <>
                      <span className="list-sub">{cop(f.total_saved)} saved of {cop(f.estimated_price)}</span>
                      <Progress value={f.total_saved} max={f.estimated_price} label={`Savings for ${f.name}`} />
                    </>
                  ) : (
                    <span className="list-sub">No price yet</span>
                  )}
                </div>
                <div className="stack" style={{ gap: 4 }}>
                  <button type="button" className="btn-icon" aria-label={`Move ${f.name} up`} disabled={busy || i === 0} onClick={() => move(i, -1)}>↑</button>
                  <button type="button" className="btn-icon" aria-label={`Move ${f.name} down`} disabled={busy || i === queue.length - 1} onClick={() => move(i, 1)}>↓</button>
                </div>
              </div>
            ))}
          </div>
          <div className="cost-total">
            <span className="form-section-title">Still needed</span>
            <span className="price">{cop(total)}</span>
          </div>
          <p className="field-hint">
            {trackSavings
              ? "Estimated prices minus what you've saved. Figures without a price aren't counted."
              : "Sum of estimated prices. Savings are subtracted once the finances module exists. Figures without a price aren't counted."}
          </p>
        </div>
      )}
    </Panel>
  );
}
