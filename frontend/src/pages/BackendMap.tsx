import { useEffect, useState } from "react";
import { CONTRACT } from "../api/contract";
import { resetMockDb } from "../api/mock/db";
import { getSource, MODULES, setSource, type DataSource, type ModuleKey } from "../api/source";
import { Badge, ConfirmDialog, PageHeader, Panel } from "../components/ui";
import { useToast } from "../hooks/useToast";

type Health = { state: "checking" } | { state: "ok"; ms: number } | { state: "down"; reason: string };

export function BackendMap() {
  const toast = useToast();
  const [, setVersion] = useState(0);
  const [health, setHealth] = useState<Health>({ state: "checking" });
  const [confirmReset, setConfirmReset] = useState(false);

  async function checkHealth() {
    setHealth({ state: "checking" });
    const started = performance.now();
    try {
      const res = await fetch("/health");
      const body = (await res.json()) as { status?: string };
      if (res.ok && body.status === "ok") setHealth({ state: "ok", ms: Math.round(performance.now() - started) });
      else setHealth({ state: "down", reason: `GET /health answered ${res.status}` });
    } catch {
      setHealth({ state: "down", reason: "No answer from http://localhost:3000" });
    }
  }

  useEffect(() => {
    void checkHealth();
  }, []);

  function choose(module: ModuleKey, source: DataSource) {
    setSource(module, source);
    setVersion((v) => v + 1);
  }

  function chooseAll(source: DataSource) {
    for (const m of MODULES) setSource(m.key, source);
    setVersion((v) => v + 1);
    toast.info(source === "live" ? "Every module now uses your backend" : "Every module now uses simulated data");
  }

  return (
    <>
      <PageHeader
        kicker="設計図"
        title="Backend Map"
        subtitle="Every endpoint this frontend calls, which ones your backend already has, and where each page gets its data."
      />

      <div className="grid grid-2">
        <Panel title="Backend status" jp="接続" tone={health.state === "down" ? "red" : "yellow"}>
          <div className="stack">
            <div className="row">
              <span className={`status-dot ${health.state === "ok" ? "ok" : health.state === "down" ? "down" : ""}`} />
              <strong>
                {health.state === "checking" && "Checking…"}
                {health.state === "ok" && `Online · answered in ${health.ms} ms`}
                {health.state === "down" && "Offline"}
              </strong>
            </div>
            {health.state === "down" && <p className="dim">{health.reason}</p>}
            <p className="dim">
              In development, Vite forwards <code className="mono">/api</code> and <code className="mono">/health</code> to{" "}
              <code className="mono">http://localhost:3000</code>, so the backend needs no CORS setup.
            </p>
            <code className="code">cd backend{"\n"}pnpm dev</code>
            <div className="row">
              <button type="button" className="btn btn-sm" onClick={checkHealth}>Check again</button>
            </div>
          </div>
        </Panel>

        <Panel title="Data sources" jp="データ" tone="cyan">
          <div className="stack">
            <p className="dim">
              <strong style={{ color: "var(--text)" }}>Live</strong> uses your backend. A module that isn't built yet answers empty
              there, and the pages show it as coming soon. <strong style={{ color: "var(--text)" }}>Simulated</strong> data lives in
              this browser and follows the same rules as your SQL schema, so you can try a page before building it.
            </p>
            <div className="list">
              {MODULES.map((m) => {
                const contract = CONTRACT.find((c) => c.module === m.key);
                const built = contract?.endpoints.filter((e) => e.built).length ?? 0;
                const total = contract?.endpoints.length ?? 0;
                const source = getSource(m.key);
                return (
                  <div className="list-item" key={m.key}>
                    <div className="list-main">
                      <span className="list-title">{m.label}</span>
                      <span className="list-sub">
                        {built} of {total} endpoints built
                        {source === "live" && !m.built && " · answers empty until built"}
                      </span>
                    </div>
                    <div className="segmented" role="group" aria-label={`Data source for ${m.label}`}>
                      <button type="button" aria-pressed={source === "mock"} onClick={() => choose(m.key, "mock")}>Simulated</button>
                      <button type="button" aria-pressed={source === "live"} onClick={() => choose(m.key, "live")}>Live</button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="notice warn">
              Mixing sources can break links between records: a simulated figure may point to franchise #3, which doesn't exist in
              your real database. Keep modules that point to figures (photos, accessories, finances) on the same source as figures.
            </div>
            <div className="row">
              <button type="button" className="btn btn-sm btn-primary" onClick={() => chooseAll("live")}>Use my backend</button>
              <button type="button" className="btn btn-sm" onClick={() => chooseAll("mock")}>Simulate everything</button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirmReset(true)}>Reset simulated data</button>
            </div>
          </div>
        </Panel>
      </div>

      {CONTRACT.map((c) => {
        const built = c.endpoints.filter((e) => e.built).length;
        return (
          <Panel key={c.module} title={c.title} jp={c.table} tone={built === c.endpoints.length ? "cyan" : built > 0 ? "yellow" : "red"}>
            <div className="stack">
              <div className="row-between">
                <span className="dim">Used by: {c.usedBy}</span>
                <Badge tone={built === c.endpoints.length ? "green" : built > 0 ? "yellow" : "muted"}>
                  {built === 0 ? "Not started" : built === c.endpoints.length ? "Complete" : `${built}/${c.endpoints.length} built`}
                </Badge>
              </div>
              <div>
                {c.endpoints.map((e) => (
                  <div className="endpoint" key={`${e.method} ${e.path}`}>
                    <span className={`method method-${e.method}`}>{e.method}</span>
                    <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                      <span className="endpoint-path">{e.path}</span>
                      <span className="endpoint-purpose">{e.purpose}</span>
                    </div>
                    {e.built ? <Badge tone="green">Built</Badge> : <Badge tone="muted">To do</Badge>}
                    <details className="endpoint-detail">
                      <summary>Request & response</summary>
                      {e.body && (
                        <>
                          <span className="dim">Body</span>
                          <code>{e.body}</code>
                        </>
                      )}
                      <span className="dim">Returns</span>
                      <code>{e.returns}</code>
                      {e.errors && (
                        <>
                          <span className="dim">Errors</span>
                          <code>{e.errors}</code>
                        </>
                      )}
                    </details>
                  </div>
                ))}
              </div>
              {c.rules.length > 0 && (
                <>
                  <span className="form-section-title">Rules to enforce</span>
                  <ul className="rules">
                    {c.rules.map((r) => <li key={r}>{r}</li>)}
                  </ul>
                </>
              )}
            </div>
          </Panel>
        );
      })}

      <ConfirmDialog
        open={confirmReset}
        title="Reset simulated data?"
        confirmLabel="Reset"
        message={<p>Everything you created in simulated mode, including uploaded photos, goes back to the example data, with the pictures in <code className="mono">src/assets/sample-photos</code>. Your real database is not touched.</p>}
        onClose={() => setConfirmReset(false)}
        onConfirm={async () => {
          resetMockDb();
          toast.success("Simulated data restored to the examples");
        }}
      />
    </>
  );
}
