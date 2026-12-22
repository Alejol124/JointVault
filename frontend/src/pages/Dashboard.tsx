import { Link } from "react-router";
import { figuresApi } from "../api/figures";
import { charactersApi } from "../api/characters";
import { financesApi } from "../api/finances";
import { franchisesApi } from "../api/franchises";
import { isPending } from "../api/source";
import { HBars, MonthlyBars, MonthlyLegend } from "../components/charts";
import { FigureRow } from "../components/figures";
import { AsyncView, EmptyState, EnumBadge, NotBuiltState, Panel, Progress, Stat } from "../components/ui";
import { useAsync } from "../hooks/useAsync";
import { COMMERCIAL_STATUS, EXPENSE_KIND, PRIORITY, UPCOMING_STATES, labelOf } from "../lib/enums";
import { characterNames, cop, dateLabel, plural, releaseLabel } from "../lib/format";

const TONE_COLORS = ["var(--accent)", "var(--cyan)", "var(--yellow)", "var(--green)", "var(--violet)", "var(--paper)"];

export function Dashboard() {
  const year = new Date().getFullYear();
  const month = new Date().getMonth() + 1;

  const state = useAsync(
    () =>
      Promise.all([
        figuresApi.list({ sort: "release" }),
        financesApi.expenses({ year }),
        financesApi.settings(),
        franchisesApi.list(),
        charactersApi.list(),
      ]),
    [year],
  );
  const financesPending = isPending("finances");

  return (
    <AsyncView state={state} label="Opening the vault">
      {([figures, expenses, settings, franchises, characters]) => {
        if (figures.length === 0) {
          return <FirstRun franchiseCount={franchises.length} characterCount={characters.length} />;
        }

        const inCollection = figures.filter((f) => f.acquisition_status === "En colección");
        const wanted = figures.filter((f) => f.acquisition_status === "Deseada");
        const preordered = figures.filter((f) => f.acquisition_status === "Reservada");
        const onTheWay = figures.filter((f) => f.acquisition_status === "Comprada" || f.acquisition_status === "En tránsito");
        const upcoming = figures.filter((f) => UPCOMING_STATES.includes(f.commercial_status) && f.acquisition_status !== "En colección");
        const queue = [...wanted, ...preordered]
          .sort((a, b) => (a.purchase_order ?? 999) - (b.purchase_order ?? 999))
          .slice(0, 5);

        const monthly = Array.from({ length: 12 }, (_, i) =>
          expenses.filter((e) => Number(e.date.slice(5, 7)) === i + 1).reduce((s, e) => s + e.amount, 0),
        );
        const spentYear = monthly.reduce((a, b) => a + b, 0);
        const savedTotal = figures.reduce((s, f) => s + (f.acquisition_status === "En colección" ? 0 : f.total_saved), 0);

        const byFranchise = Object.entries(
          inCollection.reduce<Record<string, number>>((acc, f) => {
            acc[f.franchise_name] = (acc[f.franchise_name] ?? 0) + 1;
            return acc;
          }, {}),
        )
          .sort((a, b) => b[1] - a[1])
          .map(([label, value], i) => ({ label, value, color: TONE_COLORS[i % TONE_COLORS.length]! }));

        const next = upcoming[0];

        return (
          <>
            <section className="hero" aria-label="Collection summary">
              <span className="sfx sfx-a" aria-hidden="true">ゴゴゴ</span>
              <span className="sfx sfx-b" aria-hidden="true">ゴゴ</span>
              <div className="hero-text">
                <span className="page-eyebrow">Collection status</span>
                <div className="page-title-row">
                  <h1 className="hero-title">Your Vault</h1>
                  <span className="page-jp" aria-hidden="true">コレクション</span>
                </div>
                <p className="speech">
                  {onTheWay.length > 0 && <>{plural(onTheWay.length, "figure")} on the way. </>}
                  {preordered.length > 0 && <>{plural(preordered.length, "pre-order")} waiting. </>}
                  {next ? (
                    <>
                      Next release: <Link to={`/figures/${next.id}`}>{characterNames(next.characters)}</Link> ({releaseLabel(next.release_year, next.release_month)}).
                    </>
                  ) : (
                    "No announced releases on your radar."
                  )}
                </p>
                <div className="row">
                  <Link to="/figures/new" className="btn btn-primary">Add figure</Link>
                  <Link to="/figures" className="btn">Open catalog</Link>
                </div>
              </div>
              <div className="hero-count">
                {inCollection.length}
                <small>ON THE SHELF</small>
              </div>
            </section>

            <div className="stats">
              <Stat label="Wanted" value={wanted.length} tone="violet" note="On your wishlist" />
              <Stat label="Pre-ordered" value={preordered.length} tone="cyan" note="Reserved, not paid in full" />
              <Stat label="On the way" value={onTheWay.length} tone="yellow" note="Paid or shipping" />
              <Stat label={`Spent in ${year}`} value={financesPending ? "—" : cop(spentYear)} tone={financesPending ? "muted" : "red"} note={financesPending ? "Finances not built yet" : "Figures, shipping and extras"} />
              <Stat label="Saved" value={financesPending ? "—" : cop(savedTotal)} tone={financesPending ? "muted" : "green"} note={financesPending ? "Finances not built yet" : "Set aside for future figures"} />
            </div>

            <div className="grid grid-wide-left">
              <Panel title="Coming up" jp="発売予定">
                {upcoming.length === 0 ? (
                  <EmptyState>Nothing announced yet. Add a figure with status "Announced" to track it here.</EmptyState>
                ) : (
                  <div className="list">
                    {upcoming.slice(0, 6).map((f) => (
                      <FigureRow
                        key={f.id}
                        figure={f}
                        aside={
                          <div className="stack" style={{ gap: 4, alignItems: "flex-end" }}>
                            <strong className="num">{releaseLabel(f.release_year, f.release_month)}</strong>
                            <EnumBadge options={COMMERCIAL_STATUS} value={f.commercial_status} />
                          </div>
                        }
                      />
                    ))}
                  </div>
                )}
                <div className="row" style={{ marginTop: 12 }}>
                  <Link to="/releases" className="btn btn-sm btn-ghost">Full release calendar</Link>
                </div>
              </Panel>

              <Panel title="Buy next" jp="次はこれ" tone="red">
                {queue.length === 0 ? (
                  <EmptyState>Your wishlist is empty. Mark a figure as "Wanted" to plan it.</EmptyState>
                ) : (
                  <div className="list">
                    {queue.map((f, i) => (
                      <div className="list-item" key={f.id} style={{ alignItems: "flex-start" }}>
                        <span className="result-count" style={{ minWidth: 26 }}>#{i + 1}</span>
                        <div className="list-main" style={{ gap: 6 }}>
                          <Link to={`/figures/${f.id}`} className="list-title">{f.name}</Link>
                          <span className="list-sub">
                            {labelOf(PRIORITY, f.purchase_priority)} priority ·{" "}
                            {f.estimated_price === null
                              ? "No price yet"
                              : financesPending
                                ? `Estimated ${cop(f.estimated_price)}`
                                : `${cop(f.total_saved)} of ${cop(f.estimated_price)} saved`}
                          </span>
                          {f.estimated_price !== null && !financesPending && (
                            <Progress value={f.total_saved} max={f.estimated_price} label={`Savings for ${f.name}`} />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            </div>

            <div className="grid grid-wide-right">
              <Panel title="On the shelf" jp="作品別" tone="cyan">
                {byFranchise.length === 0 ? (
                  <EmptyState face="棚">Your shelf is still empty. Figures you mark "In collection" are counted here by franchise.</EmptyState>
                ) : (
                  <HBars rows={byFranchise} format={(n) => plural(n, "figure")} />
                )}
              </Panel>
              <Panel title={`Spending in ${year}`} jp="支出">
                {financesPending ? (
                  <NotBuiltState module="Finances" compact>Your month-by-month spending and budget will chart here.</NotBuiltState>
                ) : (
                  <>
                    <MonthlyBars totals={monthly} budget={settings.monthly_budget} currentMonth={month} />
                    <div className="row-between" style={{ marginTop: 10 }}>
                      <MonthlyLegend budget={settings.monthly_budget} showCurrent />
                      <Link to="/finances" className="btn btn-sm btn-ghost">Finances</Link>
                    </div>
                  </>
                )}
              </Panel>
            </div>

            <Panel title="Latest payments" jp="最近">
              {financesPending ? (
                <NotBuiltState module="Finances" compact>Your latest payments will be listed here.</NotBuiltState>
              ) : expenses.length === 0 ? (
                <EmptyState face="$">No payments logged this year.</EmptyState>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Figure</th>
                        <th>For</th>
                        <th>Paid from</th>
                        <th className="right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expenses.slice(0, 6).map((e) => (
                        <tr key={e.id}>
                          <td className="num">{dateLabel(e.date)}</td>
                          <td><Link to={`/figures/${e.figure_id}`}>{e.figure_name}</Link></td>
                          <td>{e.accessory_name ?? labelOf(EXPENSE_KIND, e.kind)}</td>
                          <td>{e.source_name}</td>
                          <td className="right price">{cop(e.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </>
        );
      }}
    </AsyncView>
  );
}

/** Shown when the vault has no figures yet: the three things to create, in order. */
function FirstRun({ franchiseCount, characterCount }: { franchiseCount: number; characterCount: number }) {
  const steps = [
    {
      done: franchiseCount > 0,
      title: "Add a franchise",
      text: franchiseCount > 0 ? `${plural(franchiseCount, "franchise")} ready.` : "The series your figures come from, like One Piece.",
      to: "/franchises",
      cta: franchiseCount > 0 ? "Manage franchises" : "Add franchise",
    },
    {
      done: characterCount > 0,
      title: "Add a character",
      text: characterCount > 0 ? `${plural(characterCount, "character")} ready.` : "Each figure is of one character from a franchise.",
      to: "/characters",
      cta: characterCount > 0 ? "Manage characters" : "Add character",
    },
    {
      done: false,
      title: "Add your first figure",
      text: "Owned, pre-ordered or just wanted. Product lines and arcs are optional.",
      to: "/figures/new",
      cta: "Add figure",
    },
  ];
  const next = steps.findIndex((s) => !s.done);

  return (
    <>
      <section className="hero" aria-label="Empty vault">
        <span className="sfx sfx-a" aria-hidden="true">シン</span>
        <div className="hero-text">
          <span className="page-eyebrow">Collection status</span>
          <div className="page-title-row">
            <h1 className="hero-title">Your Vault</h1>
            <span className="page-jp" aria-hidden="true">はじまり</span>
          </div>
          <p className="speech">The shelves are empty… for now. Three steps and your first figure is in.</p>
        </div>
        <div className="hero-count">
          0
          <small>ON THE SHELF</small>
        </div>
      </section>

      <Panel title="Get started" jp="はじめに">
        <ol className="first-steps">
          {steps.map((step, i) => (
            <li key={step.title} className={`first-step ${step.done ? "done" : ""} ${i === next ? "next" : ""}`}>
              <strong>{step.title}</strong>
              <span className="dim">{step.text}</span>
              <Link to={step.to} className={`btn btn-sm ${i === next ? "btn-primary" : "btn-ghost"}`}>{step.cta}</Link>
            </li>
          ))}
        </ol>
      </Panel>
    </>
  );
}
