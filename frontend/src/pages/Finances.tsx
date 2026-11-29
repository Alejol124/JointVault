import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { figuresApi } from "../api/figures";
import { financesApi } from "../api/finances";
import { isPending } from "../api/source";
import { HBars, MonthlyBars, MonthlyLegend } from "../components/charts";
import { ExpenseModal, SavingsModal } from "../components/forms";
import { AsyncView, EmptyState, EnumSelect, Field, Modal, MoneyInput, NotBuiltState, PageHeader, Panel, Progress, Stat, toIntOrNull } from "../components/ui";
import { useAsync } from "../hooks/useAsync";
import { useToast } from "../hooks/useToast";
import { EXPENSE_KIND, labelOf, type ExpenseKind } from "../lib/enums";
import { cop, dateLabel } from "../lib/format";
import type { FigureSummary, FundingSource } from "../types/domain";

const SOURCE_COLORS = ["var(--green)", "var(--cyan)", "var(--violet)", "var(--yellow)"];
const KIND_COLORS: Record<ExpenseKind, string> = {
  purchase: "var(--yellow)",
  shipping: "var(--cyan)",
  fees: "var(--red)",
  accessory: "var(--violet)",
  other: "var(--muted)",
};

export function Finances() {
  const toast = useToast();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [sourceFilter, setSourceFilter] = useState("");
  const [kindFilter, setKindFilter] = useState<ExpenseKind | "">("");
  const [showExpense, setShowExpense] = useState(false);
  const [showBudget, setShowBudget] = useState(false);
  const [jar, setJar] = useState<FigureSummary | null>(null);
  const [renaming, setRenaming] = useState<FundingSource | null>(null);

  const state = useAsync(
    () => Promise.all([financesApi.expenses(), financesApi.sources(), financesApi.settings(), figuresApi.list({ sort: "priority" })]),
    [],
  );

  async function removeExpense(id: number) {
    try {
      await financesApi.removeExpense(id);
      toast.success("Payment removed");
      state.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  }

  if (isPending("finances")) {
    return (
      <>
        <PageHeader
          kicker="お金"
          title="Finances"
          subtitle="What your figures really cost, where the money came from, and what you're saving for."
        />
        <NotBuiltState module="Finances">
          Money sources, payments, savings jars and the monthly budget have no tables yet. Design them first; the endpoints
          this page expects are in the Backend Map.
        </NotBuiltState>
      </>
    );
  }

  return (
    <>
      <PageHeader
        kicker="お金"
        title="Finances"
        subtitle="What your figures really cost, where the money came from, and what you're saving for."
        actions={<button type="button" className="btn btn-primary" onClick={() => setShowExpense(true)}>Log payment</button>}
      />
      <div className="notice">
        <span>
          <strong>Proposed module.</strong> Money sources, payments, savings and budget have no tables yet. This page shows the
          design the UI expects; see <Link to="/backend">Backend Map</Link> for the endpoints.
        </span>
      </div>

      <AsyncView state={state} label="Counting money">
        {([allExpenses, sources, settings, figures]) => {
          const years = [...new Set([now.getFullYear(), ...allExpenses.map((e) => Number(e.date.slice(0, 4)))])].sort((a, b) => b - a);
          const expenses = allExpenses.filter((e) => e.date.startsWith(String(year)));
          const monthly = Array.from({ length: 12 }, (_, i) =>
            expenses.filter((e) => Number(e.date.slice(5, 7)) === i + 1).reduce((s, e) => s + e.amount, 0),
          );
          const total = monthly.reduce((a, b) => a + b, 0);
          const isCurrentYear = year === now.getFullYear();
          const monthsElapsed = isCurrentYear ? now.getMonth() + 1 : 12;
          const thisMonth = isCurrentYear ? monthly[now.getMonth()] ?? 0 : 0;
          const average = Math.round(total / monthsElapsed);

          const bySource = sources.map((s, i) => ({
            label: s.name,
            value: expenses.filter((e) => e.source_id === s.id).reduce((sum, e) => sum + e.amount, 0),
            color: SOURCE_COLORS[i % SOURCE_COLORS.length]!,
          }));
          const byKind = EXPENSE_KIND.map((k) => ({
            label: k.label,
            value: expenses.filter((e) => e.kind === k.value).reduce((sum, e) => sum + e.amount, 0),
            color: KIND_COLORS[k.value],
          })).filter((r) => r.value > 0);

          const ledger = expenses
            .filter((e) => !sourceFilter || String(e.source_id) === sourceFilter)
            .filter((e) => !kindFilter || e.kind === kindFilter);

          const jars = figures.filter((f) => f.acquisition_status === "Deseada" || f.acquisition_status === "Reservada" || f.total_saved > 0);
          const savedTotal = jars.reduce((s, f) => s + f.total_saved, 0);

          return (
            <>
              <div className="row-between">
                <div className="segmented" role="group" aria-label="Year">
                  {years.map((y) => (
                    <button type="button" key={y} aria-pressed={y === year} onClick={() => setYear(y)}>{y}</button>
                  ))}
                </div>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setShowBudget(true)}>
                  Monthly budget: {cop(settings.monthly_budget)}
                </button>
              </div>

              <div className="stats">
                <Stat label={`Spent in ${year}`} value={cop(total)} tone="red" />
                {isCurrentYear && (
                  <Stat
                    label="This month"
                    value={cop(thisMonth)}
                    tone={settings.monthly_budget > 0 && thisMonth > settings.monthly_budget ? "red" : "cyan"}
                    note={settings.monthly_budget > 0 ? `${cop(Math.max(0, settings.monthly_budget - thisMonth))} left in budget` : undefined}
                  />
                )}
                <Stat label="Monthly average" value={cop(average)} tone="yellow" note={`Over ${monthsElapsed} months`} />
                <Stat label="Saved" value={cop(savedTotal)} tone="green" note="Across all savings jars" />
              </div>

              <Panel title={`Month by month · ${year}`} jp="月別">
                <MonthlyBars totals={monthly} budget={settings.monthly_budget} currentMonth={isCurrentYear ? now.getMonth() + 1 : null} />
                <div style={{ marginTop: 10 }}>
                  <MonthlyLegend budget={settings.monthly_budget} showCurrent={isCurrentYear} />
                </div>
              </Panel>

              <div className="grid grid-2">
                <Panel title="Paid from" jp="財布" tone="cyan">
                  {total === 0 ? <EmptyState>No payments in {year}.</EmptyState> : <HBars rows={bySource} />}
                  <details style={{ marginTop: 14 }}>
                    <summary>Rename money sources</summary>
                    <div className="list" style={{ marginTop: 6 }}>
                      {sources.map((s) => (
                        <div className="row-between list-item" key={s.id}>
                          <span>{s.name} <span className="dim">· {s.kind === "cash" ? "Cash" : "Bank"}</span></span>
                          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setRenaming(s)}>Rename</button>
                        </div>
                      ))}
                    </div>
                  </details>
                </Panel>
                <Panel title="Paid for" jp="内訳" tone="red">
                  {byKind.length === 0 ? <EmptyState>No payments in {year}.</EmptyState> : <HBars rows={byKind} />}
                </Panel>
              </div>

              <Panel
                title="Savings jars"
                jp="貯金"
                tone="cyan"
              >
                {jars.length === 0 ? (
                  <EmptyState>No figures on your wishlist. Savings jars appear for Wanted and Pre-ordered figures.</EmptyState>
                ) : (
                  <div className="card-grid" style={{ gap: 16 }}>
                    {jars.map((f) => (
                      <div className="stat" key={f.id} style={{ gap: 8, borderLeftColor: "var(--cyan)" }}>
                        <Link to={`/figures/${f.id}`} className="list-title">{f.name}</Link>
                        <span className="price">{cop(f.total_saved)} <span className="dim">/ {f.estimated_price !== null ? cop(f.estimated_price) : "no price"}</span></span>
                        {f.estimated_price !== null && <Progress value={f.total_saved} max={f.estimated_price} label={`Savings for ${f.name}`} />}
                        <button type="button" className="btn btn-sm" onClick={() => setJar(f)}>Add or withdraw</button>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>

              <Panel
                title="Ledger"
                jp="台帳"
                tools={
                  <div className="row" style={{ alignItems: "flex-end" }}>
                    <Field label="Paid from" htmlFor="led-source">
                      <select id="led-source" className="select" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
                        <option value="">All sources</option>
                        {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </Field>
                    <Field label="Paid for" htmlFor="led-kind">
                      <EnumSelect id="led-kind" options={EXPENSE_KIND} value={kindFilter} placeholder="Everything" onChange={setKindFilter} />
                    </Field>
                  </div>
                }
              >
                {ledger.length === 0 ? (
                  <EmptyState face="$">No payments match. Log one with the button at the top of the page.</EmptyState>
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr><th>Date</th><th>Figure</th><th>For</th><th>Paid from</th><th>Note</th><th className="right">Amount</th><th /></tr>
                      </thead>
                      <tbody>
                        {ledger.map((e) => (
                          <tr key={e.id}>
                            <td className="num" style={{ whiteSpace: "nowrap" }}>{dateLabel(e.date)}</td>
                            <td><Link to={`/figures/${e.figure_id}`}>{e.figure_name}</Link></td>
                            <td>{e.accessory_name ? `Accessory: ${e.accessory_name}` : labelOf(EXPENSE_KIND, e.kind)}</td>
                            <td style={{ whiteSpace: "nowrap" }}>{e.source_name}</td>
                            <td className="dim">{e.note ?? ""}</td>
                            <td className="right price">{cop(e.amount)}</td>
                            <td className="actions">
                              <button type="button" className="btn-icon danger" aria-label="Remove payment" onClick={() => removeExpense(e.id)}>×</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan={5}>Total shown</td>
                          <td className="right price">{cop(ledger.reduce((s, e) => s + e.amount, 0))}</td>
                          <td />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </Panel>

              <BudgetModal open={showBudget} current={settings.monthly_budget} onClose={() => setShowBudget(false)} onSaved={state.reload} />
              <RenameSourceModal source={renaming} onClose={() => setRenaming(null)} onSaved={state.reload} />
            </>
          );
        }}
      </AsyncView>

      <ExpenseModal open={showExpense} onClose={() => setShowExpense(false)} onSaved={state.reload} />
      {jar && (
        <SavingsModal
          open
          figureId={jar.id}
          figureName={jar.name}
          balance={jar.total_saved}
          onClose={() => setJar(null)}
          onSaved={state.reload}
        />
      )}
    </>
  );
}

function BudgetModal(props: { open: boolean; current: number; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [value, setValue] = useState(String(props.current));
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = toIntOrNull(value);
    if (n === null || !Number.isInteger(n) || n < 0) {
      setError("Use whole pesos, 0 or more. 0 hides the budget line.");
      return;
    }
    try {
      await financesApi.updateSettings({ monthly_budget: n });
      toast.success("Budget updated");
      props.onSaved();
      props.onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <Modal open={props.open} onClose={props.onClose} title="Monthly budget" jp="予算">
      <form className="form" onSubmit={submit} noValidate>
        <Field label="How much can you spend on figures each month? (COP)" htmlFor="budget" error={error ?? undefined}>
          <MoneyInput id="budget" value={value} onChange={setValue} invalid={Boolean(error)} />
        </Field>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={props.onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Save budget</button>
        </div>
      </form>
    </Modal>
  );
}

function RenameSourceModal(props: { source: FundingSource | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [lastId, setLastId] = useState<number | null>(null);

  if (props.source && props.source.id !== lastId) {
    setLastId(props.source.id);
    setName(props.source.name);
    setError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!props.source) return;
    if (!name.trim()) {
      setError("Give it a name.");
      return;
    }
    try {
      await financesApi.renameSource(props.source.id, name);
      toast.success("Money source renamed");
      props.onSaved();
      setLastId(null);
      props.onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <Modal open={props.source !== null} onClose={() => { setLastId(null); props.onClose(); }} title="Rename money source">
      <form className="form" onSubmit={submit} noValidate>
        <Field label="Name" htmlFor="src-name" error={error ?? undefined} hint="e.g. Bancolombia savings, Nequi">
          <input id="src-name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => { setLastId(null); props.onClose(); }}>Cancel</button>
          <button type="submit" className="btn btn-primary">Rename</button>
        </div>
      </form>
    </Modal>
  );
}
